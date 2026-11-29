/**
 * Where an agent turn's content comes from. The scripted provider (prepared,
 * context-aware answers in German and English) is the default and the
 * fallback; another provider (the optional local WebGPU model) can take
 * free-form prompts by registering here, without touching the session
 * runtime: the runtime turns any provider's beats into the same ACP frames.
 *
 * Plug-in contract (also on `globalThis.__MACRO_DEMO_AI__`):
 *
 *   registerAiProvider({
 *     id: 'local-webgpu',
 *     priority: 10,                      // higher asks first
 *     answer(turn) {                     // undefined = not mine, ask the next
 *       if (!ready || turn.intent !== 'free-form') return undefined;
 *       return (async function* () {
 *         yield { kind: 'tool', tool: 'ContentSearch', input, output };
 *         for await (const delta of llm(turn)) yield { kind: 'text', text: delta, raw: true };
 *       })();
 *     },
 *   });
 *
 * A provider that throws before its first beat, or yields nothing, falls
 * back to the scripted answer.
 */
import type { DemoStore } from '../../../store/store';
import type { DemoLocale } from '../../../store/types';
import type { SearchHit } from '../search/engine';

export type ToolBeat = {
  kind: 'tool';
  tool: string;
  input: unknown;
  /** The tool's result (`rawOutput`); omitted when `error` is set. */
  output?: unknown;
  error?: string;
  /** The live one-line activity while it runs ("Durchsuche E-Mails …"). */
  activity?: string;
  /** How long the tool "runs". */
  ms?: number;
};

export type Beat =
  | { kind: 'thought'; text: string }
  /** Markdown; `raw` deltas are appended as they come (a model's tokens). */
  | { kind: 'text'; text: string; raw?: boolean }
  | ToolBeat
  | { kind: 'pause'; ms: number }
  /** Opens an item beside the agent in the prompting tab (`ui_command`). */
  | { kind: 'open'; path: string }
  /** A later outcome of a user-executed tool, e.g. a saved draft. */
  | { kind: 'toolOutcome'; toolIndex: number; output: unknown };

export type TurnMention = {
  kind: 'document' | 'user' | 'contact' | 'agent' | 'other';
  id: string;
  name: string;
  blockName?: string;
};

export type AiTurn = {
  sessionId: string;
  /** The prompt as sent (may hold mention tags). */
  prompt: string;
  /** The prompt with mention tags replaced by names. */
  text: string;
  mentions: TurnMention[];
  /** The scripted router's guess; `free-form` when no prepared answer fits. */
  intent: string;
  locale: DemoLocale;
  model: string;
  /** Earlier turns, oldest first. */
  history: { role: 'user' | 'assistant'; text: string }[];
  store: DemoStore;
  viewerId: string;
  now: Date;
  signal: AbortSignal;
  /** Search over the workspace (documents, emails, tasks, CRM, …). */
  retrieve(query: string, limit?: number): SearchHit[];
};

export type AiProvider = {
  id: string;
  /** Higher asks first; the scripted provider is the floor. */
  priority?: number;
  answer(
    turn: AiTurn
  ):
    | AsyncIterable<Beat>
    | Iterable<Beat>
    | undefined
    | Promise<AsyncIterable<Beat> | Iterable<Beat> | undefined>;
};

const PROVIDERS: AiProvider[] = [];

export function registerAiProvider(provider: AiProvider): () => void {
  const index = PROVIDERS.findIndex((entry) => entry.id === provider.id);
  if (index !== -1) PROVIDERS.splice(index, 1);
  PROVIDERS.push(provider);
  PROVIDERS.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  return () => {
    const at = PROVIDERS.indexOf(provider);
    if (at !== -1) PROVIDERS.splice(at, 1);
  };
}

export function aiProviders(): readonly AiProvider[] {
  return PROVIDERS;
}
