/**
 * The model provider's API key a presenter enters for the live agent. It is
 * kept in this browser only (localStorage under the demo's prefix, so a
 * language switch keeps it; `?demo-reset` and a full reset drop it,
 * `../../lifecycle.ts`). It is read only by `anthropic.ts`, which sends it in
 * one header to the provider's API host, never in a URL, a body, a log, the
 * demo world, the demo settings, a copied link or `window.__MACRO_DEMO__`.
 * No reactivity or app imports: the lifecycle reads the storage key at boot.
 */

/** Where the key is kept; owned here, dropped by full resets. */
export const LIVE_AGENT_KEY_STORAGE_KEY = 'macro-demo:live-agent-key';

/** The public prefix of an Anthropic API key. */
export const ANTHROPIC_KEY_PREFIX = 'sk-ant-';

/** Long enough to be a key, short enough to be nothing else. */
const KEY_SHAPE = /^sk-ant-[A-Za-z0-9_-]{16,256}$/;

/** Whether `value` looks like an Anthropic API key (no request is made). */
export function isAnthropicKeyShape(value: string): boolean {
  return KEY_SHAPE.test(value.trim());
}

/** The stored key, or undefined. Only the provider client may call this. */
export function readLiveAgentKey(): string | undefined {
  try {
    const stored = localStorage.getItem(LIVE_AGENT_KEY_STORAGE_KEY);
    return stored && isAnthropicKeyShape(stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

/** Whether a key is stored; what everything but the client asks. */
export function liveAgentKeyStored(): boolean {
  return readLiveAgentKey() !== undefined;
}

/**
 * Stores `value` when it has a key's shape; returns whether it did. Without
 * storage the key cannot be kept, and the live backend stays off.
 */
export function storeLiveAgentKey(value: string): boolean {
  const key = value.trim();
  if (!isAnthropicKeyShape(key)) return false;
  try {
    localStorage.setItem(LIVE_AGENT_KEY_STORAGE_KEY, key);
    return true;
  } catch {
    return false;
  }
}

export function forgetLiveAgentKey(): void {
  try {
    localStorage.removeItem(LIVE_AGENT_KEY_STORAGE_KEY);
  } catch {
    // Unavailable storage holds no key.
  }
}

/**
 * `text` with anything that looks like an Anthropic key masked, for error
 * text that might echo a request (an exception, a provider message).
 */
export function redactKeys(text: string): string {
  return text.replace(/sk-ant-[A-Za-z0-9_-]+/g, `${ANTHROPIC_KEY_PREFIX}…`);
}
