/**
 * The model the live agent asks right now, as the presenter chose it
 * (`choice.ts`): one `choose` call per request, which returns the model's
 * JSON answer or undefined. `agent/runtime/agent.ts` checks the answer
 * against the catalogue (`core/model.ts`) and plays the command with the
 * same driver as the scripted tour, so no model ever drives the page itself.
 *
 * A live model (Chrome's or Claude) answers first and the matcher stands in
 * when it fails; the local WebGPU model of the scripted default keeps its
 * old place behind the matcher. Each failure is recorded for the settings
 * section (`lastPlannerIssue`), by code only.
 */
import { createSignal } from 'solid-js';
import { match } from 'ts-pattern';
import { localAiEngine } from '../../ai/local-model';
import { fetchModelProvider } from '../../runtime/network';
import { askClaude, type ClaudeError } from './anthropic';
import {
  backendChoice,
  claudeApiModel,
  type LiveAgentBackendId,
} from './choice';
import { askChrome, chromeLanguageModel } from './chrome';
import { readLiveAgentKey } from './key';

export type PlannerMessage = { role: 'system' | 'user'; content: string };

export type LiveAgentPlanner = {
  backend: LiveAgentBackendId;
  /** Asked before the matcher (a live model), or only when it fails. */
  first: boolean;
  choose: (
    messages: PlannerMessage[],
    schema: object
  ) => Promise<string | undefined>;
};

export type PlannerIssue = {
  backend: LiveAgentBackendId;
  error: ClaudeError | 'unavailable' | 'timeout';
};

/** How long each model may think before the matcher's answer stands. */
const TIMEOUT_MS: Record<LiveAgentBackendId, number> = {
  scripted: 8000,
  chrome: 15_000,
  anthropic: 20_000,
};
const LOCAL_MAX_TOKENS = 160;

const [issue, setIssue] = createSignal<PlannerIssue | undefined>();

/** The last failure of a live model, cleared by its next answer; reactive. */
export function lastPlannerIssue(): PlannerIssue | undefined {
  return issue();
}

export function clearPlannerIssue(): void {
  setIssue(undefined);
}

function split(messages: PlannerMessage[]): { system: string; user: string } {
  return {
    system: messages
      .filter((message) => message.role === 'system')
      .map((message) => message.content)
      .join('\n\n'),
    user: messages
      .filter((message) => message.role === 'user')
      .map((message) => message.content)
      .join('\n\n'),
  };
}

/** Runs `work` with an abort signal that fires after the backend's timeout. */
async function withTimeout<T>(
  backend: LiveAgentBackendId,
  work: (signal: AbortSignal) => Promise<T>
): Promise<{ value: T; timedOut: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS[backend]);
  try {
    const value = await work(controller.signal);
    return { value, timedOut: controller.signal.aborted };
  } finally {
    clearTimeout(timer);
  }
}

function localPlanner(): LiveAgentPlanner | undefined {
  const engine = localAiEngine();
  if (!engine) return undefined;
  return {
    backend: 'scripted',
    first: false,
    choose: async (messages) => {
      const { value } = await withTimeout('scripted', async (signal) => {
        let text = '';
        try {
          const chunks = engine.generate(messages, signal, {
            temperature: 0,
            maxTokens: LOCAL_MAX_TOKENS,
          });
          for await (const chunk of chunks) {
            if (chunk.type === 'text') text += chunk.text;
          }
          return text;
        } catch {
          console.warn('[demo] the local model did not choose a command');
          return undefined;
        }
      });
      return value;
    },
  };
}

function chromePlanner(): LiveAgentPlanner | undefined {
  if (!chromeLanguageModel()) return undefined;
  return {
    backend: 'chrome',
    first: true,
    choose: async (messages, schema) => {
      const { value, timedOut } = await withTimeout('chrome', (signal) =>
        askChrome({ ...split(messages), schema, signal })
      );
      setIssue(
        value === undefined
          ? { backend: 'chrome', error: timedOut ? 'timeout' : 'unavailable' }
          : undefined
      );
      return value;
    },
  };
}

function claudePlanner(): LiveAgentPlanner | undefined {
  if (!readLiveAgentKey()) return undefined;
  return {
    backend: 'anthropic',
    first: true,
    choose: async (messages, schema) => {
      // Read at the call, so a removed key is never sent.
      const key = readLiveAgentKey();
      if (!key) return undefined;
      const { value } = await withTimeout('anthropic', (signal) =>
        askClaude({
          fetch: fetchModelProvider,
          key,
          model: claudeApiModel(backendChoice().claudeModel),
          ...split(messages),
          schema,
          signal,
        })
      );
      if (!value.ok) {
        const error = value.error === 'aborted' ? 'timeout' : value.error;
        setIssue({ backend: 'anthropic', error });
        console.warn(`[demo] Claude did not choose a command (${error})`);
        return undefined;
      }
      setIssue(undefined);
      return value.text;
    },
  };
}

/** The model to ask for the chosen backend, or undefined for none. */
export function activePlanner(): LiveAgentPlanner | undefined {
  return match(backendChoice().backend)
    .with('chrome', () => chromePlanner())
    .with('anthropic', () => claudePlanner())
    .with('scripted', () => localPlanner())
    .exhaustive();
}
