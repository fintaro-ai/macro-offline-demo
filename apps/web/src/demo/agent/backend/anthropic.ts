/**
 * The live agent's Claude client: one Messages API request per request the
 * matcher should not answer alone, constrained to the catalogue's answer
 * schema, and a key check against the models list. Raw `fetch` through
 * `fetchModelProvider` (`runtime/network.ts`), because apps/web has no
 * Anthropic SDK dependency and the demo adds none.
 *
 * The key goes in the `x-api-key` header and nowhere else: not in the URL,
 * the body, an error, a log line or the returned value. Errors carry a code
 * only; the provider's error text is never read.
 */
import { Model } from '@core/component/AI/constant/model';
import { ANTHROPIC_API_ORIGIN } from './provider-host';

export type ProviderFetch = (
  url: string,
  init: RequestInit
) => Promise<Response>;

export type ClaudeError =
  /** The key was refused (401/403). */
  | 'unauthorized'
  /** Too many requests or no credit left (429). */
  | 'rate-limited'
  /** The provider is busy (5xx, 529). */
  | 'overloaded'
  /** The model declined (`stop_reason: refusal`). */
  | 'refused'
  /** No usable text came back (cut off, malformed, empty). */
  | 'bad-answer'
  /** The request could not be sent or was cut off. */
  | 'network'
  | 'aborted';

export type ClaudeResult =
  | { ok: true; text: string }
  | { ok: false; error: ClaudeError };

/** The API version the requests are written for. */
const ANTHROPIC_VERSION = '2026-10-21';
/** Opts into routing a declined request to a fallback model. */
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
/** Models that take `fallbacks: "default"`; Haiku has none. */
const MODELS_WITH_FALLBACK = new Set(
  [Model.opus55, Model.sonnet55].map((id) => id.replace(/^anthropic\//, ''))
);
/**
 * Thinking stays on (it cannot be turned off on these models) and counts
 * toward this cap; the answer itself is one short JSON object.
 */
const MAX_TOKENS = 4096;

function headers(key: string, model?: string): Record<string, string> {
  const result: Record<string, string> = {
    'content-type': 'application/json',
    'x-api-key': key,
    'anthropic-version': ANTHROPIC_VERSION,
    // The API answers a browser only when it says so; the key is the
    // presenter's own, entered in this page.
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  if (model && MODELS_WITH_FALLBACK.has(model)) {
    result['anthropic-beta'] = FALLBACK_BETA;
  }
  return result;
}

function errorForStatus(status: number): ClaudeError {
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 429) return 'rate-limited';
  if (status >= 500) return 'overloaded';
  return 'bad-answer';
}

function errorForThrown(error: unknown): ClaudeError {
  return error instanceof DOMException && error.name === 'AbortError'
    ? 'aborted'
    : 'network';
}

function textOf(body: unknown): ClaudeResult {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, error: 'bad-answer' };
  }
  const stop = 'stop_reason' in body ? body.stop_reason : undefined;
  if (stop === 'refusal') return { ok: false, error: 'refused' };
  if (stop === 'max_tokens') return { ok: false, error: 'bad-answer' };

  const content = 'content' in body ? body.content : undefined;
  if (!Array.isArray(content)) return { ok: false, error: 'bad-answer' };
  const text = content
    .flatMap((block: unknown) =>
      typeof block === 'object' &&
      block !== null &&
      'type' in block &&
      block.type === 'text' &&
      'text' in block &&
      typeof block.text === 'string'
        ? [block.text]
        : []
    )
    .join('');
  return text.trim() ? { ok: true, text } : { ok: false, error: 'bad-answer' };
}

/**
 * Asks `model` (an API id such as `claude-sonnet-5-5`) for one answer that
 * fits `schema`, at low effort: choosing a command is a small routing task.
 */
export async function askClaude(options: {
  fetch: ProviderFetch;
  key: string;
  model: string;
  system: string;
  user: string;
  schema: object;
  signal: AbortSignal;
}): Promise<ClaudeResult> {
  const body: Record<string, unknown> = {
    model: options.model,
    max_tokens: MAX_TOKENS,
    system: options.system,
    messages: [{ role: 'user', content: options.user }],
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: options.schema },
    },
  };
  if (MODELS_WITH_FALLBACK.has(options.model)) body.fallbacks = 'default';

  let response: Response;
  try {
    response = await options.fetch(`${ANTHROPIC_API_ORIGIN}/v1/messages`, {
      method: 'POST',
      headers: headers(options.key, options.model),
      body: JSON.stringify(body),
      signal: options.signal,
    });
  } catch (error) {
    return { ok: false, error: errorForThrown(error) };
  }
  if (!response.ok)
    return { ok: false, error: errorForStatus(response.status) };

  try {
    return textOf(await response.json());
  } catch (error) {
    return { ok: false, error: errorForThrown(error) };
  }
}

/** Checks the key with the models list, which costs no tokens. */
export async function checkClaudeKey(options: {
  fetch: ProviderFetch;
  key: string;
  signal: AbortSignal;
}): Promise<{ ok: true } | { ok: false; error: ClaudeError }> {
  try {
    const response = await options.fetch(
      `${ANTHROPIC_API_ORIGIN}/v1/models?limit=1`,
      { method: 'GET', headers: headers(options.key), signal: options.signal }
    );
    return response.ok
      ? { ok: true }
      : { ok: false, error: errorForStatus(response.status) };
  } catch (error) {
    return { ok: false, error: errorForThrown(error) };
  }
}
