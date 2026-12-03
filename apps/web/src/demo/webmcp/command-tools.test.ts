import { describe, expect, it, vi } from 'vitest';
import { AGENT_COMMANDS } from '../agent/commands';
import type {
  AgentCommand,
  CommandParams,
  CommandWorld,
} from '../agent/core/catalogue';
import {
  type AgentBridge,
  type ConfirmAction,
  commandInputSchema,
  commandParams,
  commandToolName,
  createCommandTools,
  isConsequential,
  type PerformResult,
} from './command-tools';
import { checkInput, ToolInputError } from './input';

const WORLD: CommandWorld = {
  areas: [
    { id: 'tasks', label: 'Aufgaben', names: ['aufgaben', 'tasks'] },
    { id: 'mail', label: 'E-Mail', names: ['e mail*', 'mail*', 'inbox'] },
  ],
  people: [
    {
      id: 'macro|max.gruber@alpenblick.example',
      label: 'Max',
      names: ['Maximilian Gruber', 'Max'],
    },
    {
      id: 'macro|sophie.wagner@alpenblick.example',
      label: 'Sophie',
      names: ['Sophie Wagner', 'Sophie'],
    },
  ],
  brands: [
    { id: 'kit-7f3a', label: 'Kira Aurora', names: ['Kira Aurora', 'aurora'] },
  ],
  locales: [
    { id: 'de', label: 'Deutsch', names: ['deutsch', 'german'] },
    { id: 'en', label: 'English', names: ['englisch', 'english'] },
  ],
  chapters: [{ id: 'home', label: 'Home', names: ['home'] }],
};

const NOW = new Date(2026, 11, 2, 10, 0);

function commandOf(id: string): AgentCommand {
  const command = AGENT_COMMANDS.find((entry) => entry.id === id);
  if (!command) throw new Error(`the catalogue has no ${id}`);
  return command;
}

function bridgeFor(
  perform: AgentBridge['perform'],
  reloads = false
): AgentBridge {
  return {
    commands: () => AGENT_COMMANDS,
    world: () => WORLD,
    now: () => NOW,
    perform,
    reloads: () => reloads,
    busy: () => false,
    stop: vi.fn(async () => undefined),
  };
}

/** A command as the catalogue would hold one that sends something. */
const POST_IN_CHANNEL: AgentCommand = {
  id: 'post-in-channel',
  titleKey: 'demo.agentCommandShowArea',
  exampleKeys: [],
  keywords: [],
  params: [
    {
      name: 'area',
      labelKey: 'demo.agentParamArea',
      kind: 'choice',
      source: 'areas',
      required: true,
    },
    {
      name: 'text',
      labelKey: 'demo.agentParamTitle',
      kind: 'text',
      required: true,
    },
  ],
  touch: true,
  reply: () => 'I post it.',
  build: () => [],
};

const DONE: PerformResult = { status: 'done', reply: 'It is done.' };
const NEVER_ASKED = () => Promise.resolve(true);
const signal = () => new AbortController().signal;

describe('tools generated from the live agent catalogue', () => {
  it('makes one tool per command, within what agents are given room for', () => {
    const tools = createCommandTools(
      bridgeFor(async () => DONE),
      NEVER_ASKED
    );

    expect(tools.map((tool) => tool.name)).toEqual(
      AGENT_COMMANDS.map((command) => command.id.replaceAll('-', '_'))
    );
    for (const tool of tools) {
      expect(tool.name).toMatch(/^[a-z_]{1,30}$/);
      expect(tool.kind).toBe('action');
      expect(tool.description.length).toBeLessThanOrEqual(500);
      for (const property of Object.values(tool.inputSchema.properties)) {
        expect(property.description.length).toBeLessThanOrEqual(150);
      }
    }
  });

  it('describes the tools in English whatever the interface language is', () => {
    const [tool] = createCommandTools(
      bridgeFor(async () => DONE),
      NEVER_ASKED
    );
    expect(tool?.description).toContain("The page's live agent does it");
    expect(tool?.description).not.toMatch(/[äöüß]/);
  });

  it('offers word-like ids as an enum and other choices by name', () => {
    const area = commandInputSchema(commandOf('show-area'), WORLD);
    expect(area.properties.area?.enum).toEqual(['tasks', 'mail']);
    expect(area.required).toEqual(['area']);

    const task = commandInputSchema(commandOf('create-task'), WORLD);
    expect(task.required).toEqual(['title']);
    expect(task.properties.assignee?.enum).toBeUndefined();
    expect(task.properties.assignee?.description).toContain('Max, Sophie');
    expect(task.properties.due?.description).toContain('YYYY-MM-DD');
  });

  it('reads a person by name and a day by date or by word', () => {
    const command = commandOf('create-task');
    const schema = commandInputSchema(command, WORLD);

    expect(
      commandParams(
        command,
        checkInput(schema, {
          title: 'Angebot prüfen',
          assignee: 'Sophie Wagner',
          due: '2026-12-04',
        }),
        WORLD,
        NOW
      )
    ).toEqual({
      title: 'Angebot prüfen',
      assignee: 'macro|sophie.wagner@alpenblick.example',
      due: '2026-12-04',
    });

    const tomorrow = commandParams(
      command,
      checkInput(schema, { title: 'x', due: 'tomorrow' }),
      WORLD,
      NOW
    );
    expect(tomorrow.due).toBe('2026-12-03');
  });

  it('names what exists when a choice matches nothing', () => {
    const command = commandOf('create-task');
    const schema = commandInputSchema(command, WORLD);

    expect(() =>
      commandParams(
        command,
        checkInput(schema, { title: 'x', assignee: 'Niemand' }),
        WORLD,
        NOW
      )
    ).toThrow(
      new ToolInputError(
        '"assignee" names nothing the page has. Known: Max, Sophie.'
      )
    );
    expect(() =>
      commandParams(
        command,
        checkInput(schema, { title: 'x', due: 'irgendwann' }),
        WORLD,
        NOW
      )
    ).toThrow('"due" must be a day');
  });

  it('plays the command with the checked parameters and reports how it ended', async () => {
    const played: { id: string; params: CommandParams }[] = [];
    const tools = createCommandTools(
      bridgeFor(async (command, params) => {
        played.push({ id: command.id, params });
        return DONE;
      }),
      NEVER_ASKED
    );
    const tool = tools.find((entry) => entry.name === 'create_task');

    const outcome = await tool?.run(
      { title: 'Angebot prüfen', assignee: 'max' },
      signal()
    );

    expect(played).toEqual([
      {
        id: 'create-task',
        params: {
          title: 'Angebot prüfen',
          assignee: 'macro|max.gruber@alpenblick.example',
        },
      },
    ]);
    expect(outcome).toMatchObject({ ok: true, text: 'Done. It is done.' });
  });

  it('says what to do next when the agent could not finish or was stopped', async () => {
    const failing = createCommandTools(
      bridgeFor(async () => ({
        status: 'failed',
        reply: '',
        error: 'click "Neue Aufgabe"',
      })),
      NEVER_ASKED
    ).find((tool) => tool.name === 'show_area');
    const failed = await failing?.run({ area: 'tasks' }, signal());
    expect(failed?.ok).toBe(false);
    expect(failed?.text).toContain('click "Neue Aufgabe"');
    expect(failed?.text).toContain('get_current_view');

    const stopping = createCommandTools(
      bridgeFor(async () => ({ status: 'stopped', reply: '' })),
      NEVER_ASKED
    ).find((tool) => tool.name === 'show_area');
    const stopped = await stopping?.run({ area: 'tasks' }, signal());
    expect(stopped).toMatchObject({ ok: false });
    expect(stopped?.text).toContain('the user stopped the live agent');
  });

  it('answers at once when the command reloads the page', async () => {
    const perform = vi.fn(() => new Promise<PerformResult>(() => undefined));
    const tool = createCommandTools(bridgeFor(perform, true), NEVER_ASKED).find(
      (entry) => entry.name === 'switch_language'
    );

    const outcome = await tool?.run({ locale: 'en' }, signal());

    expect(perform).toHaveBeenCalledOnce();
    expect(outcome?.ok).toBe(true);
    expect(outcome?.text).toContain('The page reloads');
  });

  it('refuses a call whose arguments the schema does not allow, before anything plays', async () => {
    const perform = vi.fn(async () => DONE);
    const tool = createCommandTools(bridgeFor(perform), NEVER_ASKED).find(
      (entry) => entry.name === 'show_area'
    );

    await expect(tool?.run({ area: 'moon' }, signal())).rejects.toThrow(
      '"area" must be one of: tasks, mail.'
    );
    await expect(tool?.run({}, signal())).rejects.toThrow(
      '"area" is required.'
    );
    expect(perform).not.toHaveBeenCalled();
  });
});

describe('a command that sends or removes something', () => {
  const sending = (
    perform: AgentBridge['perform'],
    confirm: ConfirmAction
  ) => {
    const bridge = {
      ...bridgeFor(perform),
      commands: () => [POST_IN_CHANNEL],
    };
    const [tool] = createCommandTools(bridge, confirm);
    if (!tool) throw new Error('no tool was made');
    return tool;
  };
  const INPUT = { area: 'mail', text: 'Angebot ist raus' };

  it('is told from its id, and the rest of the catalogue is not', () => {
    expect(isConsequential(POST_IN_CHANNEL)).toBe(true);
    for (const id of ['reply-to-mail', 'send-mail', 'delete-task']) {
      expect(isConsequential({ ...POST_IN_CHANNEL, id })).toBe(true);
    }
    for (const id of ['show-area', 'create-task', 'switch-brand']) {
      expect(isConsequential(commandOf(id))).toBe(false);
    }
  });

  it('tells agents so and says that the user is asked', () => {
    const tool = sending(async () => DONE, NEVER_ASKED);
    expect(tool.consequential).toBe(true);
    expect(tool.kind).toBe('action');
    expect(tool.description).toContain('asked to confirm in the page');
  });

  it('asks in the page with what would be sent, then plays it', async () => {
    const perform = vi.fn(async () => DONE);
    const confirm = vi.fn<ConfirmAction>(async () => true);
    const outcome = await sending(perform, confirm).run(INPUT, signal());

    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm.mock.calls[0]?.[0].details).toEqual([
      expect.stringContaining('E-Mail'),
      expect.stringContaining('Angebot ist raus'),
    ]);
    expect(perform).toHaveBeenCalledOnce();
    expect(outcome.ok).toBe(true);
  });

  it('plays nothing when the user declines', async () => {
    const perform = vi.fn(async () => DONE);
    const outcome = await sending(perform, async () => false).run(
      INPUT,
      signal()
    );

    expect(perform).not.toHaveBeenCalled();
    expect(outcome.ok).toBe(false);
    expect(outcome.text).toMatch(/^Declined/);
  });

  it('asks nobody when the arguments are wrong', async () => {
    const confirm = vi.fn<ConfirmAction>(async () => true);
    await expect(
      sending(async () => DONE, confirm).run({ area: 'mail' }, signal())
    ).rejects.toThrow('"text" is required.');
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('a call the agent cannot finish as asked', () => {
  it('starts nothing while the live agent shows the user something else', async () => {
    const tool = createCommandTools(
      bridgeFor(async () => ({ status: 'busy', reply: '' })),
      NEVER_ASKED
    ).find((entry) => entry.name === 'show_area');

    const outcome = await tool?.run({ area: 'tasks' }, signal());
    expect(outcome?.ok).toBe(false);
    expect(outcome?.text).toMatch(/^Not started/);
  });

  it('stops the live agent when the calling agent cancels', async () => {
    let finish: (result: PerformResult) => void = () => undefined;
    const bridge = bridgeFor(
      () =>
        new Promise<PerformResult>((resolve) => {
          finish = resolve;
        })
    );
    const tool = createCommandTools(bridge, NEVER_ASKED).find(
      (entry) => entry.name === 'show_area'
    );
    const calling = new AbortController();

    const pending = tool?.run({ area: 'tasks' }, calling.signal);
    await Promise.resolve();
    calling.abort();
    expect(bridge.stop).toHaveBeenCalledOnce();

    finish({ status: 'stopped', reply: '' });
    expect((await pending)?.ok).toBe(false);
  });
});

describe('the tool name of a command', () => {
  it('uses underscores, as agents expect', () => {
    expect(commandToolName(commandOf('switch-language'))).toBe(
      'switch_language'
    );
  });
});
