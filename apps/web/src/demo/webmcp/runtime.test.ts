import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolInputError } from './input';
import {
  findModelContext,
  type ModelContext,
  type ModelContextTool,
} from './model-context';
import { createWebMcp } from './runtime';
import type { DemoTool, ToolOutcome } from './types';

/** A model context that behaves as Chrome 158 was measured to. */
function fakeContext() {
  const tools = new Map<string, ModelContextTool>();
  const context: ModelContext = {
    registerTool: (tool, options) => {
      if (tools.has(tool.name)) {
        return Promise.reject(
          new DOMException('Duplicate tool name', 'InvalidStateError')
        );
      }
      tools.set(tool.name, tool);
      options?.signal?.addEventListener('abort', () => {
        if (tools.get(tool.name) === tool) tools.delete(tool.name);
      });
      return Promise.resolve();
    },
  };
  return { context, tools };
}

function tool(
  name: string,
  overrides: Partial<DemoTool> = {},
  run: DemoTool['run'] = async () => ({ ok: true, text: `${name} ran` })
): DemoTool {
  return {
    name,
    title: name,
    description: `Does ${name} for the test.`,
    kind: 'read',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
      additionalProperties: false,
    },
    consequential: false,
    untrustedContent: false,
    run,
    ...overrides,
  };
}

describe('the WebMCP runtime without the browser API', () => {
  it('builds its tools, registers nothing and still runs a call', async () => {
    const runtime = createWebMcp({
      buildTools: () => [tool('list_things')],
      modelContext: () => undefined,
    });
    await runtime.refresh();

    expect(runtime.state.apiAvailable).toBe(false);
    expect(runtime.state.registered).toEqual([]);
    expect(runtime.tools().map((entry) => entry.name)).toEqual(['list_things']);

    const outcome = await runtime.call('list_things', {}, 'inspector');
    expect(outcome).toEqual({ ok: true, text: 'list_things ran' });
    expect(runtime.state.calls[0]).toMatchObject({
      tool: 'list_things',
      from: 'inspector',
      status: 'done',
    });
  });
});

describe('the WebMCP runtime with a model context', () => {
  it('registers every tool with the annotations agents read', async () => {
    const { context, tools } = fakeContext();
    const runtime = createWebMcp({
      buildTools: () => [
        tool('get_mail', { untrustedContent: true }),
        tool('send_mail', { kind: 'action', consequential: true }),
      ],
      modelContext: () => context,
    });
    await runtime.refresh();

    expect(runtime.state.apiAvailable).toBe(true);
    expect(runtime.state.registered).toEqual(['get_mail', 'send_mail']);
    expect(tools.get('get_mail')?.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: true,
      consequentialHint: false,
    });
    expect(tools.get('send_mail')?.annotations).toEqual({
      readOnlyHint: false,
      untrustedContentHint: false,
      consequentialHint: true,
    });
  });

  it("answers the browser's call in MCP's result shape and lists it", async () => {
    const { context, tools } = fakeContext();
    const run = vi.fn(
      async (): Promise<ToolOutcome> => ({ ok: false, text: 'Declined.' })
    );
    const runtime = createWebMcp({
      buildTools: () => [tool('send_mail', { kind: 'action' }, run)],
      modelContext: () => context,
    });
    await runtime.refresh();

    const signal = new AbortController().signal;
    const result = await tools
      .get('send_mail')
      ?.execute({ to: 'Sophie' }, { signal });

    expect(result).toEqual({
      content: [{ type: 'text', text: 'Declined.' }],
      isError: true,
    });
    expect(run).toHaveBeenCalledWith({ to: 'Sophie' }, signal);
    expect(runtime.state.calls[0]).toMatchObject({
      tool: 'send_mail',
      from: 'webmcp',
      status: 'failed',
      input: { to: 'Sophie' },
    });
  });

  it('keeps the tools the browser took when it refuses one', async () => {
    const { context } = fakeContext();
    const runtime = createWebMcp({
      buildTools: () => [tool('list_things'), tool('list_things')],
      modelContext: () => context,
    });
    await runtime.refresh();

    expect(runtime.state.registered).toEqual(['list_things']);
    expect(runtime.state.failed).toHaveLength(1);
    expect(runtime.state.failed[0]?.error).toContain('Duplicate tool name');
  });

  it('registers again only when what agents read has changed', async () => {
    const { context, tools } = fakeContext();
    const register = vi.spyOn(context, 'registerTool');
    let list = [tool('list_things')];
    const runtime = createWebMcp({
      buildTools: () => list,
      modelContext: () => context,
    });

    await runtime.refresh();
    await runtime.refresh();
    expect(register).toHaveBeenCalledTimes(1);

    list = [tool('list_things'), tool('show_area', { kind: 'action' })];
    await runtime.refresh();
    expect(register).toHaveBeenCalledTimes(3);
    expect([...tools.keys()]).toEqual(['list_things', 'show_area']);
    expect(runtime.state.registered).toEqual(['list_things', 'show_area']);

    list = [tool('list_things')];
    await runtime.refresh();
    expect([...tools.keys()]).toEqual(['list_things']);
  });

  it('unregisters everything when it is disposed', async () => {
    const { context, tools } = fakeContext();
    const runtime = createWebMcp({
      buildTools: () => [tool('list_things'), tool('get_thing')],
      modelContext: () => context,
    });
    await runtime.refresh();
    expect(tools.size).toBe(2);

    runtime.dispose();
    expect(tools.size).toBe(0);
    expect(runtime.state.registered).toEqual([]);

    // A refresh that arrives late registers nothing.
    await runtime.refresh();
    expect(tools.size).toBe(0);
  });
});

describe('a call that goes wrong', () => {
  const failing = (error: Error) =>
    createWebMcp({
      buildTools: () => [
        tool('list_things', {}, async () => {
          throw error;
        }),
      ],
      modelContext: () => undefined,
    });

  it('names the tool that does not exist', async () => {
    const runtime = failing(new Error('unused'));
    await runtime.refresh();

    const outcome = await runtime.call('fly_to_moon', {}, 'webmcp');
    expect(outcome.ok).toBe(false);
    expect(outcome.text).toContain('no tool "fly_to_moon"');
    expect(runtime.state.calls).toEqual([]);
  });

  it('hands a wrong argument back to the agent as a message', async () => {
    const runtime = failing(new ToolInputError('"limit" must be a number.'));
    await runtime.refresh();

    const outcome = await runtime.call('list_things', {}, 'webmcp');
    expect(outcome).toEqual({
      ok: false,
      text: 'Invalid arguments: "limit" must be a number.',
    });
  });

  it('reports an error inside the page without throwing', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const runtime = failing(new Error('the store is gone'));
    await runtime.refresh();

    const outcome = await runtime.call('list_things', {}, 'webmcp');
    expect(outcome.ok).toBe(false);
    expect(outcome.text).toContain('the store is gone');
    expect(runtime.state.calls[0]?.status).toBe('failed');
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });

  it('keeps the twenty newest calls', async () => {
    const runtime = createWebMcp({
      buildTools: () => [tool('list_things')],
      modelContext: () => undefined,
    });
    await runtime.refresh();
    for (let index = 0; index < 25; index++) {
      await runtime.call('list_things', { index }, 'inspector');
    }

    expect(runtime.state.calls).toHaveLength(20);
    expect(runtime.state.calls[0]?.input).toEqual({ index: 24 });
  });
});

describe('finding the model context', () => {
  const define = (holder: object, value: unknown) =>
    Object.defineProperty(holder, 'modelContext', {
      configurable: true,
      value,
    });

  afterEach(() => {
    Reflect.deleteProperty(document, 'modelContext');
    Reflect.deleteProperty(navigator, 'modelContext');
  });

  it('finds none in a browser without WebMCP', () => {
    expect(findModelContext()).toBeUndefined();
  });

  it('prefers the document, where the API lives since Chrome 150', () => {
    const onDocument = fakeContext().context;
    define(document, onDocument);
    define(navigator, fakeContext().context);
    expect(findModelContext()).toBe(onDocument);
  });

  it('falls back to the navigator of Chrome 146 to 151', () => {
    const onNavigator = fakeContext().context;
    define(navigator, onNavigator);
    expect(findModelContext()).toBe(onNavigator);
  });

  it('ignores something that cannot register tools', () => {
    define(document, { getTools: () => Promise.resolve([]) });
    expect(findModelContext()).toBeUndefined();
  });
});
