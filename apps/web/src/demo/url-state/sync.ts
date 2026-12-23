/**
 * Keeps the address equal to what the page shows (`../README.md`, "URL
 * parameters"): every change to the brand, theme, language, parts, focus,
 * logo, desktop tabs or workspace theme rewrites the owned keys before the
 * hash, so a copied or reloaded address opens the same page. The state goes
 * into one state code (`?s=`, `code.ts`), with what only the code carries
 * (`carry.ts`); the tools and the workspace shell stay readable
 * (`READABLE_KEYS`). Defaults write nothing, so the plain page keeps a plain
 * address.
 *
 * The code is compressed asynchronously; until that is done, and for a
 * write that cannot wait (`flushUrlState` before a reload), the
 * uncompressed form is written.
 *
 * Router safety: only `history.replaceState(history.state, …)`, never a push,
 * and never a different hash (the hash is re-read at each write and kept), so
 * the split router's history state survives. Its own writes are relative
 * (`#…`) and keep the query, so the two writers commute. Back and Forward
 * restore an older entry's query: the sync writes the live state over it, and
 * reports the hash change the browser leaves out between two addresses whose
 * queries differ (`reportHashChange`), which the hash router waits for.
 *
 * A frame (studio device, booking simulator, UI kit live frame) and the
 * onboarding preview never write an address.
 */
import { createEffect, createRoot, createSignal } from 'solid-js';
import { isStudioOnboardingPreview } from '../mode';
import { detach } from '../runtime/timing';
import {
  buildPayload,
  compressionAvailable,
  decodeStateCode,
  encodeStateCode,
  encodeStateCodeSync,
  payloadJson,
  STATE_CODE_KEY,
  type StatePayload,
} from './code';
import {
  onUrlStateChange,
  setUrlStateFlusher,
  setUrlStateStopper,
} from './notify';
import {
  applyTo,
  isFramedDocument,
  READABLE_KEYS,
  serialize,
  type UrlPair,
} from './params';
import { type LiveUrlState, readLiveUrlState } from './snapshot';

type Running = { stop: () => void };

let running: Running | undefined;

/** The state `live` puts into the address: the code's payload and the readable pairs. */
export function addressParts(live: LiveUrlState): {
  payload: StatePayload | undefined;
  readable: UrlPair[];
} {
  const pairs: UrlPair[] = serialize(live.state, live.defaults, 'address');
  return {
    payload: buildPayload(pairs, live.extras),
    readable: pairs.filter(([key]) => READABLE_KEYS.includes(key)),
  };
}

/**
 * The address for `live`: the current one with the owned keys rewritten, the
 * state packed by `code` (uncompressed unless told otherwise).
 */
export function addressFor(
  href: string,
  live: LiveUrlState,
  code: (payload: StatePayload) => string = encodeStateCodeSync
): string {
  const { payload, readable } = addressParts(live);
  const pairs: UrlPair[] = payload
    ? [[STATE_CODE_KEY, code(payload)], ...readable]
    : readable;
  return applyTo(new URL(href), pairs).href;
}

/** Compressed codes by payload JSON, the last few. */
const codes = new Map<string, string>();
const MAX_CODES = 8;

function remember(json: string, code: string): void {
  codes.delete(json);
  codes.set(json, code);
  while (codes.size > MAX_CODES) {
    const oldest = codes.keys().next().value;
    if (oldest === undefined) break;
    codes.delete(oldest);
  }
}

/** The address's own code, when it already packs `json` (a link, a reload). */
function adoptAddressCode(json: string): void {
  if (codes.has(json)) return;
  const current = new URLSearchParams(location.search).get(STATE_CODE_KEY);
  const decoded = current ? decodeStateCode(current) : undefined;
  if (current && decoded && payloadJson(decoded) === json) {
    remember(json, current);
  }
}

function knownCode(payload: StatePayload): string {
  return codes.get(payloadJson(payload)) ?? encodeStateCodeSync(payload);
}

/** The query the address had last; a step in history may land on an older one. */
let shownQuery = '';

/** Writes the address now, compressed where the code is known; nothing when it already says the same. */
function writeNow(): void {
  try {
    const next = addressFor(location.href, readLiveUrlState(), knownCode);
    if (next !== location.href) history.replaceState(history.state, '', next);
    shownQuery = location.search;
  } catch (error) {
    console.warn('[demo] could not keep the address in sync', error);
  }
}

let generation = 0;

/** Compresses the live state's code first, when it is new, then writes. */
async function write(): Promise<void> {
  const mine = ++generation;
  try {
    const { payload } = addressParts(readLiveUrlState());
    if (payload) {
      const json = payloadJson(payload);
      adoptAddressCode(json);
      if (!codes.has(json) && compressionAvailable()) {
        remember(json, await encodeStateCode(payload));
        // A newer write has started meanwhile, or the sync stopped.
        if (mine !== generation || !running) return;
      }
    }
  } catch (error) {
    console.warn('[demo] could not pack the address state', error);
  }
  writeNow();
}

/**
 * A step in history to an entry with another query changes the hash without a
 * `hashchange` event in Chromium. The hash router steps back itself to take a
 * link over and ignores the event that follows; without one it ignores the
 * next real change instead, and Back alone moves only the address. So the
 * missing event is sent, unless the browser sends its own first.
 */
function reportHashChange(): void {
  if (location.search === shownQuery) return;
  shownQuery = location.search;
  const report = setTimeout(() => {
    window.removeEventListener('hashchange', reported);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  const reported = () => clearTimeout(report);
  window.addEventListener('hashchange', reported, { once: true });
}

/**
 * Starts the sync for this page, once. Returns a stop function (tests).
 * A frame and the onboarding preview return at once.
 */
export function startUrlStateSync(): () => void {
  if (running) return running.stop;
  if (isFramedDocument() || isStudioOnboardingPreview()) return () => undefined;

  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (running) detach(write(), 'address sync');
    });
  };

  const [version, setVersion] = createSignal(0);
  const bump = () => setVersion((value) => value + 1);
  const offChange = onUrlStateChange(bump);

  const disposeRoot = createRoot((dispose) => {
    createEffect(() => {
      version();
      // Read for tracking only; the write re-reads at its own time.
      readLiveUrlState();
      schedule();
    });
    return dispose;
  });

  // Back, Forward and another tab's storage change: write the live state again.
  shownQuery = location.search;
  window.addEventListener('popstate', reportHashChange);
  window.addEventListener('popstate', schedule);
  window.addEventListener('hashchange', schedule);
  window.addEventListener('storage', bump);
  setUrlStateFlusher(() => writeNow());

  running = {
    stop: () => {
      running = undefined;
      disposeRoot();
      offChange();
      window.removeEventListener('popstate', reportHashChange);
      window.removeEventListener('popstate', schedule);
      window.removeEventListener('hashchange', schedule);
      window.removeEventListener('storage', bump);
      setUrlStateFlusher(undefined);
      setUrlStateStopper(undefined);
    },
  };
  setUrlStateStopper(running.stop);
  return running.stop;
}
