/**
 * The demo's WebMCP tools at run time: the one list of tools, their
 * registration with the browser, and every call, whether the browser's
 * agent made it or the visitor ran it from the inspector.
 */
import { createStore, produce } from 'solid-js/store';
import { ToolInputError } from './input';
import {
  findModelContext,
  type ModelContext,
  type ModelContextTool,
  type Registration,
  registerTools,
  type ToolResult,
} from './model-context';
import type { DemoTool, ToolCall, ToolInput, ToolOutcome } from './types';

/** Calls the inspector keeps, newest first. */
const CALL_HISTORY = 20;

export type WebMcpState = {
  /** The browser has `document.modelContext`. */
  apiAvailable: boolean;
  /** Tool names the browser took. */
  registered: string[];
  /** Tools the browser refused, with its reason. */
  failed: { name: string; error: string }[];
  /** Bumped whenever the tool list was rebuilt. */
  revision: number;
  calls: ToolCall[];
};

export type WebMcp = {
  state: WebMcpState;
  /** The tools of this moment (read `state.revision` to follow changes). */
  tools: () => readonly DemoTool[];
  /**
   * Rebuilds the tool list and registers it with the browser again when a
   * name, description or schema changed (agents read those once).
   */
  refresh: () => Promise<void>;
  /** Runs a tool by name; never throws. */
  call: (
    name: string,
    input: ToolInput,
    from: ToolCall['from'],
    signal?: AbortSignal
  ) => Promise<ToolOutcome>;
  /** Unregisters everything. */
  dispose: () => void;
};

function toResult(outcome: ToolOutcome): ToolResult {
  return {
    content: [{ type: 'text', text: outcome.text }],
    ...(outcome.ok ? {} : { isError: true }),
  };
}

/** What an agent sees of a tool: when this changes, it is registered anew. */
function signature(tools: readonly DemoTool[]): string {
  return JSON.stringify(
    tools.map((tool) => [tool.name, tool.description, tool.inputSchema])
  );
}

export function createWebMcp(options: {
  /** Builds the full tool list for the page as it is now. */
  buildTools: () => DemoTool[];
  /** The browser's model context; found on the page when left out. */
  modelContext?: () => ModelContext | undefined;
}): WebMcp {
  const modelContext = options.modelContext ?? findModelContext;
  const [state, setState] = createStore<WebMcpState>({
    apiAvailable: false,
    registered: [],
    failed: [],
    revision: 0,
    calls: [],
  });

  let tools: DemoTool[] = [];
  let registration: Registration | undefined;
  let registeredSignature: string | undefined;
  let nextCallId = 1;
  let disposed = false;

  const call: WebMcp['call'] = async (name, input, from, signal) => {
    const tool = tools.find((candidate) => candidate.name === name);
    if (!tool) {
      return { ok: false, text: `There is no tool "${name}" on this page.` };
    }

    const id = nextCallId++;
    setState(
      'calls',
      produce((calls) => {
        calls.unshift({
          id,
          tool: name,
          from,
          input,
          startedAt: new Date().toISOString(),
          status: 'running',
        });
        calls.length = Math.min(calls.length, CALL_HISTORY);
      })
    );

    let outcome: ToolOutcome;
    try {
      outcome = await tool.run(input, signal ?? new AbortController().signal);
    } catch (error) {
      // A wrong argument is the agent's to correct; anything else is ours.
      if (!(error instanceof ToolInputError)) {
        console.error(`[demo] webmcp: ${name} failed`, error);
      }
      outcome = {
        ok: false,
        text:
          error instanceof ToolInputError
            ? `Invalid arguments: ${error.message}`
            : `The tool failed inside the page: ${String(error)}`,
      };
    }

    setState(
      'calls',
      (entry) => entry.id === id,
      produce((entry) => {
        entry.status = outcome.ok ? 'done' : 'failed';
        entry.outcome = outcome;
      })
    );
    return outcome;
  };

  const browserTool = (tool: DemoTool): ModelContextTool => ({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    annotations: {
      readOnlyHint: tool.kind === 'read',
      untrustedContentHint: tool.untrustedContent,
      consequentialHint: tool.consequential,
    },
    execute: async (input, executeOptions) =>
      toResult(
        await call(tool.name, input ?? {}, 'webmcp', executeOptions?.signal)
      ),
  });

  const refresh = async () => {
    if (disposed) return;
    tools = options.buildTools();
    setState('revision', (revision) => revision + 1);

    const context = modelContext();
    setState('apiAvailable', context !== undefined);
    if (!context) return;

    const next = signature(tools);
    if (next === registeredSignature) return;

    registration?.unregister();
    registeredSignature = next;
    const current = await registerTools(context, tools.map(browserTool));
    // A newer refresh or the teardown overtook this one while it registered.
    if (disposed || registeredSignature !== next) {
      current.unregister();
      return;
    }
    registration = current;
    setState({ registered: current.registered, failed: current.failed });
  };

  return {
    state,
    tools: () => tools,
    refresh,
    call,
    dispose: () => {
      disposed = true;
      registration?.unregister();
      registration = undefined;
      registeredSignature = undefined;
      setState({ registered: [], failed: [] });
    },
  };
}
