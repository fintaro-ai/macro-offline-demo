/**
 * The local model as an AI provider of the AI domain's turn runner
 * (`handlers/ai-agents-routines-search/ai/provider.ts`): it takes free-form
 * prompts (no prepared answer fits) and every turn of a session on its
 * model, once the visitor has loaded it. Otherwise it declines and the
 * prepared answer runs; a provider that fails before its first beat falls
 * back to it too.
 *
 * A turn: retrieval over the workspace (the same search the app's search
 * uses) → the excerpts as a collapsed thought → the model's answer streamed
 * token by token, its `[n]` citations as chips → a sources line.
 */

import { cite } from '../../handlers/ai-agents-routines-search/ai/mentions';
import type {
  AiProvider,
  AiTurn,
  Beat,
} from '../../handlers/ai-agents-routines-search/ai/provider';
import type { SearchHit } from '../../handlers/ai-agents-routines-search/search/engine';
import { DEMO_TEAM, DEMO_VIEWER, findDemoPerson } from '../../seed/world';
import {
  localAiEngine,
  localAiState,
  recordLocalAnswer,
  reportLocalAiFailure,
} from '../local-model';
import type { LocalEngine } from './engine';
import { localAiText } from './messages';
import {
  buildMessages,
  CitationStream,
  gatherSources,
  MAX_SOURCES,
  type RagSource,
  sourcesLine,
} from './rag';

export const LOCAL_PROVIDER_ID = 'local-webgpu';

/** A session on the local model asks for it; so does a prompt no script fits. */
export function acceptsTurn(turn: Pick<AiTurn, 'intent' | 'model'>): boolean {
  return turn.model.startsWith('local/') || turn.intent === 'free-form';
}

function toSource(hit: SearchHit): RagSource {
  return {
    id: hit.entry.id,
    kind: hit.entry.kind,
    name: hit.entry.name,
    text: hit.entry.text,
    snippets: hit.snippets,
    updatedAt: hit.entry.updatedAt,
    chip: cite(hit.entry),
  };
}

function viewerOf(turn: AiTurn): { name: string; role: string } {
  const person = findDemoPerson(turn.viewerId) ?? DEMO_VIEWER;
  return { name: person.name, role: person.role[turn.locale] };
}

/** How long the model may take to its first word before the prepared answer runs. */
export const FIRST_TEXT_TIMEOUT_MS = 25_000;

/**
 * One local turn. Nothing is yielded before the model's first words: the AI
 * runner falls back to the prepared answer when a provider fails before its
 * first beat, so a load error or a stalled prefill (`firstTextTimeoutMs`)
 * still gets the visitor an answer.
 */
export async function* answerLocally(
  turn: AiTurn,
  engine: LocalEngine,
  modelName: string,
  firstTextTimeoutMs = FIRST_TEXT_TIMEOUT_MS
): AsyncGenerator<Beat> {
  // Sources carry the entry's id, which is what merges one entry found by
  // several queries; a search hit itself has none.
  const sources = gatherSources(turn.text, (query, limit) =>
    turn.retrieve(query, limit).map(toSource)
  );
  const messages = buildMessages({
    locale: turn.locale,
    now: turn.now,
    viewer: viewerOf(turn),
    company: DEMO_TEAM.name,
    question: turn.text,
    history: turn.history,
    sources: sources.slice(0, MAX_SOURCES),
  });

  const stop = new AbortController();
  const forward = () => stop.abort();
  turn.signal.addEventListener('abort', forward);
  const citations = new CitationStream(sources);
  const started = Date.now();
  let outputTokens = 0;
  try {
    const chunks = engine
      .generate(messages, stop.signal)
      [Symbol.asyncIterator]();
    const nextText = async (): Promise<string | undefined> => {
      while (true) {
        const step = await chunks.next();
        if (step.done) return undefined;
        if (step.value.type === 'usage') {
          outputTokens = step.value.outputTokens;
          continue;
        }
        const text = citations.push(step.value.text);
        if (text) return text;
      }
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        stop.abort();
        reject(new Error(`no answer within ${firstTextTimeoutMs} ms`));
      }, firstTextTimeoutMs);
    });
    let first: string | undefined;
    try {
      first = await Promise.race([nextText(), timeout]);
    } finally {
      clearTimeout(timer);
    }
    first ??= citations.flush() || undefined;
    if (!first) {
      if (turn.signal.aborted) return;
      throw new Error('the local model returned no text');
    }

    yield {
      kind: 'thought',
      text: sources.length
        ? localAiText(turn.locale, 'thoughtSources', {
            model: modelName,
            sources: sources.map((source) => `„${source.name}“`).join(', '),
          })
        : localAiText(turn.locale, 'thoughtNoSources', { model: modelName }),
    };
    yield { kind: 'text', text: first, raw: true };
    for (
      let text = await nextText();
      text !== undefined;
      text = await nextText()
    ) {
      yield { kind: 'text', text, raw: true };
    }
    const rest = citations.flush();
    if (rest) yield { kind: 'text', text: rest, raw: true };
  } finally {
    turn.signal.removeEventListener('abort', forward);
  }
  if (turn.signal.aborted) return;
  recordLocalAnswer(outputTokens, Date.now() - started);
  yield {
    kind: 'text',
    text: `${sourcesLine(turn.locale, sources, citations.cited)}\n\n${localAiText(turn.locale, 'footer', { model: modelName })}`,
    raw: true,
  };
}

function isFatal(error: unknown): boolean {
  const message =
    error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /device.*lost|lost.*device|out of memory|OOM|GPUOutOfMemory|DeviceLost/i.test(
    message
  );
}

export const LOCAL_AI_PROVIDER: AiProvider = {
  id: LOCAL_PROVIDER_ID,
  priority: 10,
  answer(turn) {
    const engine = localAiEngine();
    if (!engine || !acceptsTurn(turn)) return undefined;
    const name = localAiState().model?.name ?? engine.modelId;
    return (async function* () {
      try {
        yield* answerLocally(turn, engine, name);
      } catch (error) {
        // A lost device or exhausted memory ends the local model; any other
        // failure only hands this turn to the prepared answer.
        if (!turn.signal.aborted && isFatal(error)) reportLocalAiFailure(error);
        throw error;
      }
    })();
  },
};
