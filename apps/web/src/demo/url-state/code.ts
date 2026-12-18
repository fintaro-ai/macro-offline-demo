/**
 * The state code (`?s=<code>`, `../README.md`, "URL parameters"): the whole
 * demo state in one query value, like a packed cookie, so a copied address
 * opens the same page in a fresh browser. A versioned JSON payload, packed
 * with `CompressionStream('deflate-raw')` and written as base64url behind a
 * one-letter format mark:
 *
 * - `z…`: deflate-raw (`encodeStateCode`, asynchronous);
 * - `j…`: the JSON as it is (`encodeStateCodeSync`), where no
 *   `CompressionStream` exists and for a write that cannot wait (a reload).
 *
 * Reading is synchronous (`decodeStateCode`, fflate's raw inflate), because
 * the installer applies the code before any app module runs. A reader takes
 * what it knows and drops the rest: unknown fields, values of the wrong type
 * and a later version's extras are left out, never thrown.
 */
import { inflateSync } from 'fflate';
import {
  formatPair,
  longKey,
  READABLE_KEYS,
  STATE_CODE_KEY,
  shortKey,
  type UrlPair,
} from './params';

export { STATE_CODE_KEY };

export const STATE_CODE_VERSION = 1;

/**
 * The longest code a reader decodes: far above any real state (a custom kit
 * with its logos packs to a few kilobytes), low enough that a crafted code
 * cannot inflate into a frozen tab.
 */
export const MAX_STATE_CODE_LENGTH = 32 * 1024;

/** Most desktop tabs, and panes per tab, a code carries or applies. */
export const MAX_CARRIED_TABS = 20;
export const MAX_CARRIED_PANES = 8;

const DEFLATED = 'z';
const PLAIN = 'j';

/** One desktop tab as the code carries it: its address and pane count. */
export type CarriedTab = { url: string; panes: number; title?: string };

/**
 * Everything a code carries. `p` holds the readable parameters' values by
 * their short name (`brand` for `demo-brand`, `workspace-shell` as it is),
 * `null` for a bare key; the rest is what no readable parameter can name.
 */
export type StatePayload = {
  v: number;
  p?: Record<string, string | null>;
  /** An applied kit that is not a bundled preset as bundled (`carry.ts`). */
  kit?: Record<string, unknown>;
  /** Custom app themes picked per mode (`macro-user-themes` entries). */
  themes?: { light?: Record<string, unknown>; dark?: Record<string, unknown> };
  /** The single sidebar collapsed to its rail. */
  sidebarCollapsed?: boolean;
  /** Desktop tabs: the tab list and the active one. */
  tabs?: { active: number; list: CarriedTab[] };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlToBytes(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** The payload's JSON, the form both encoders pack and the cache keys on. */
export function payloadJson(payload: StatePayload): string {
  return JSON.stringify(payload);
}

/** The uncompressed form, synchronous: no `CompressionStream`, or a write before a reload. */
export function encodeStateCodeSync(payload: StatePayload): string {
  return (
    PLAIN + bytesToBase64Url(new TextEncoder().encode(payloadJson(payload)))
  );
}

export function compressionAvailable(): boolean {
  return typeof CompressionStream === 'function';
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const written = (async () => {
    await writer.write(bytes as Uint8Array<ArrayBuffer>);
    await writer.close();
  })();
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = stream.readable.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.length;
  }
  await written;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** The compressed form; the uncompressed one where it is shorter or the browser cannot compress. */
export async function encodeStateCode(payload: StatePayload): Promise<string> {
  if (!compressionAvailable()) return encodeStateCodeSync(payload);
  try {
    const packed = await deflateRaw(
      new TextEncoder().encode(payloadJson(payload))
    );
    const deflated = DEFLATED + bytesToBase64Url(packed);
    // A tiny state packs longer than it is: keep the shorter form.
    const plain = encodeStateCodeSync(payload);
    return deflated.length < plain.length ? deflated : plain;
  } catch {
    return encodeStateCodeSync(payload);
  }
}

function readParams(value: unknown): StatePayload['p'] {
  if (!isRecord(value)) return undefined;
  const params: Record<string, string | null> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!/^[a-z][a-z0-9-]{0,40}$/.test(key)) continue;
    if (entry === null || typeof entry === 'string') params[key] = entry;
  }
  return Object.keys(params).length > 0 ? params : undefined;
}

function readTabs(value: unknown): StatePayload['tabs'] {
  if (!isRecord(value) || !Array.isArray(value.list)) return undefined;
  const list: CarriedTab[] = value.list.flatMap((tab: unknown) => {
    if (!isRecord(tab) || typeof tab.url !== 'string' || tab.url === '') {
      return [];
    }
    const panes =
      typeof tab.panes === 'number' && Number.isInteger(tab.panes)
        ? Math.min(Math.max(1, tab.panes), MAX_CARRIED_PANES)
        : 1;
    return [
      {
        url: tab.url,
        panes,
        ...(typeof tab.title === 'string' && { title: tab.title }),
      },
    ];
  });
  list.splice(MAX_CARRIED_TABS);
  if (list.length === 0) return undefined;
  const active =
    typeof value.active === 'number' && Number.isInteger(value.active)
      ? Math.min(Math.max(0, value.active), list.length - 1)
      : 0;
  return { active, list };
}

/** What a parsed JSON value says, as far as this version understands it. */
export function readPayload(value: unknown): StatePayload | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.v !== 'number' || !Number.isInteger(value.v)) {
    return undefined;
  }
  // A later version's code is read for what version 1 also knew; a field it
  // renamed or reshaped simply does not apply.
  const payload: StatePayload = { v: value.v };
  const params = readParams(value.p);
  if (params) payload.p = params;
  if (isRecord(value.kit)) payload.kit = value.kit;
  if (isRecord(value.themes)) {
    const themes: NonNullable<StatePayload['themes']> = {};
    if (isRecord(value.themes.light)) themes.light = value.themes.light;
    if (isRecord(value.themes.dark)) themes.dark = value.themes.dark;
    if (themes.light || themes.dark) payload.themes = themes;
  }
  if (typeof value.sidebarCollapsed === 'boolean') {
    payload.sidebarCollapsed = value.sidebarCollapsed;
  }
  const tabs = readTabs(value.tabs);
  if (tabs) payload.tabs = tabs;
  return payload;
}

/**
 * The payload a code carries, or undefined for a code this page cannot read
 * (cut off, edited, from an unknown format). Synchronous and never throws.
 */
export function decodeStateCode(
  code: string | null | undefined
): StatePayload | undefined {
  if (!code || code.length < 2 || code.length > MAX_STATE_CODE_LENGTH) {
    return undefined;
  }
  try {
    const bytes = base64UrlToBytes(code.slice(1));
    const format = code[0];
    const raw =
      format === DEFLATED
        ? inflateSync(bytes)
        : format === PLAIN
          ? bytes
          : undefined;
    if (!raw) return undefined;
    const text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    return readPayload(JSON.parse(text));
  } catch {
    return undefined;
  }
}

let cachedCode: string | undefined;
let cachedPayload: StatePayload | undefined;

/** The payload of the address's own code, decoded once per code. */
export function addressPayload(): StatePayload | undefined {
  let code: string | null = null;
  try {
    code = new URLSearchParams(location.search).get(STATE_CODE_KEY);
  } catch {
    return undefined;
  }
  if (!code) return undefined;
  if (code !== cachedCode) {
    cachedCode = code;
    cachedPayload = decodeStateCode(code);
  }
  return cachedPayload;
}

/** What the code carries beside the readable parameters (`carry.ts`). */
export type CarriedExtras = Omit<StatePayload, 'v' | 'p'>;

/**
 * The payload for `pairs` (the address's state pairs) and `extras`, or
 * undefined when there is nothing to carry: the plain page writes no code.
 * The keys that stay readable (`READABLE_KEYS`) are left to the caller.
 */
export function buildPayload(
  pairs: readonly UrlPair[],
  extras: CarriedExtras = {}
): StatePayload | undefined {
  const params: Record<string, string | null> = {};
  for (const [key, value] of pairs) {
    if (READABLE_KEYS.includes(key) || key === STATE_CODE_KEY) continue;
    if (longKey(shortKey(key)) !== key) continue;
    params[shortKey(key)] = value;
  }
  const payload: StatePayload = { v: STATE_CODE_VERSION };
  if (Object.keys(params).length > 0) payload.p = params;
  if (extras.kit) payload.kit = extras.kit;
  if (extras.themes && (extras.themes.light || extras.themes.dark)) {
    payload.themes = extras.themes;
  }
  if (extras.sidebarCollapsed) payload.sidebarCollapsed = true;
  if (extras.tabs && extras.tabs.list.length > 0) payload.tabs = extras.tabs;
  return Object.keys(payload).length > 1 ? payload : undefined;
}

/** The readable pairs a payload stands for, in the order of `OWNED_KEYS`. */
export function payloadPairs(payload: StatePayload): UrlPair[] {
  const pairs: UrlPair[] = [];
  for (const [short, value] of Object.entries(payload.p ?? {})) {
    const key = longKey(short);
    if (key) pairs.push([key, value]);
  }
  return pairs;
}

/** The value a state key has in the address: readable, else inside the code. */
export function addressParam(key: string): string | null {
  try {
    const params = new URLSearchParams(location.search);
    if (params.has(key)) return params.get(key) ?? '';
  } catch {
    return null;
  }
  const value = addressPayload()?.p?.[shortKey(key)];
  if (value === undefined) return null;
  return value ?? '';
}

/**
 * `search` with its state code's readable state in place of the same keys
 * (the code wins) and the code itself kept; an unreadable code is removed.
 * Pure: a module that reads its parameter before the installer expands the
 * address (a boot choice cached by a feature flag) reads it through this.
 */
export function expandSearch(search: string): {
  search: string;
  payload: StatePayload | undefined;
  unreadable: boolean;
} {
  const segments = search
    .replace(/^\?/, '')
    .split('&')
    .filter((segment) => segment !== '');
  const code = new URLSearchParams(search).get(STATE_CODE_KEY);
  if (code === null) return { search, payload: undefined, unreadable: false };
  const payload = decodeStateCode(code);
  const join = (parts: string[]) =>
    parts.length > 0 ? `?${parts.join('&')}` : '';
  if (!payload) {
    const kept = segments.filter(
      (segment) => segmentKey(segment) !== STATE_CODE_KEY
    );
    return { search: join(kept), payload: undefined, unreadable: true };
  }
  const pairs = payloadPairs(payload);
  const carried = new Set(pairs.map(([key]) => key));
  const kept = segments.filter((segment) => !carried.has(segmentKey(segment)));
  return {
    search: join([...kept, ...pairs.map(formatPair)]),
    payload,
    unreadable: false,
  };
}

function segmentKey(segment: string): string {
  const raw = segment.split('=', 1)[0] ?? '';
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return raw;
  }
}

function segmentValue(segment: string): string | null {
  const at = segment.indexOf('=');
  if (at < 0) return null;
  try {
    return decodeURIComponent(segment.slice(at + 1).replace(/\+/g, ' '));
  } catch {
    return segment.slice(at + 1);
  }
}

/**
 * The payload `url` stands for: its code, and over it the state keys it
 * still writes readably (a link built from readable pairs), then `extras`.
 * Returns the payload (undefined when there is nothing) and the segments
 * that stay as they are (actions, foreign keys, `READABLE_KEYS`).
 */
function splitUrl(
  url: URL,
  extras: CarriedExtras
): { payload: StatePayload | undefined; kept: string[] } {
  const segments = url.search
    .replace(/^\?/, '')
    .split('&')
    .filter((segment) => segment !== '');
  const existing = decodeStateCode(url.searchParams.get(STATE_CODE_KEY));
  const pairs: UrlPair[] = existing ? payloadPairs(existing) : [];
  const kept: string[] = [];
  for (const segment of segments) {
    const key = segmentKey(segment);
    if (key === STATE_CODE_KEY) continue;
    if (longKey(shortKey(key)) === key) {
      // The code wins over a readable copy of the same key.
      if (!pairs.some(([known]) => known === key)) {
        pairs.push([key, segmentValue(segment)]);
      }
      continue;
    }
    kept.push(segment);
  }
  const merged: CarriedExtras = {
    ...(existing && {
      kit: existing.kit,
      themes: existing.themes,
      sidebarCollapsed: existing.sidebarCollapsed,
      tabs: existing.tabs,
    }),
    ...Object.fromEntries(
      Object.entries(extras).filter(([, value]) => value !== undefined)
    ),
  };
  return { payload: buildPayload(pairs, merged), kept };
}

function withCode(url: URL, kept: string[], code: string | undefined): URL {
  const query = [...(code ? [`${STATE_CODE_KEY}=${code}`] : []), ...kept].join(
    '&'
  );
  url.search = query ? `?${query}` : '';
  return url;
}

/** `url` with its state packed into one uncompressed code. Returns the same `url`. */
export function packUrlSync(url: URL, extras: CarriedExtras = {}): URL {
  const { payload, kept } = splitUrl(url, extras);
  const current = url.searchParams.get(STATE_CODE_KEY);
  const decoded = decodeStateCode(current);
  const code =
    payload &&
    current &&
    decoded &&
    payloadJson(decoded) === payloadJson(payload)
      ? current
      : payload && encodeStateCodeSync(payload);
  return withCode(url, kept, code || undefined);
}

/** `url` with its state packed into one compressed code (a copied link). */
export async function packUrl(
  url: URL,
  extras: CarriedExtras = {}
): Promise<URL> {
  const { payload, kept } = splitUrl(url, extras);
  const current = url.searchParams.get(STATE_CODE_KEY);
  const decoded = decodeStateCode(current);
  const code = !payload
    ? undefined
    : current?.startsWith(DEFLATED) &&
        decoded &&
        payloadJson(decoded) === payloadJson(payload)
      ? current
      : await encodeStateCode(payload);
  return withCode(url, kept, code);
}
