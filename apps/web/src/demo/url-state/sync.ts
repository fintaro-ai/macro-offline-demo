/**
 * Keeps the address equal to what the page shows (`../README.md`, "URL
 * parameters"): every change to the brand, theme, language, parts, focus,
 * logo, desktop tabs or workspace theme rewrites the owned keys before the
 * hash, so a copied or reloaded address opens the same page. Defaults write
 * nothing, so the plain page keeps a plain address.
 *
 * Router safety: only `history.replaceState(history.state, …)`, never a push,
 * and never a different hash (the hash is re-read at each write and kept), so
 * the split router's history state survives. Its own writes are relative
 * (`#…`) and keep the query, so the two writers commute. Back and Forward
 * restore an older entry's query: the sync writes the live state over it.
 *
 * A frame (studio device, booking simulator, UI kit live frame) and the
 * onboarding preview never write an address.
 */
import { createEffect, createRoot, createSignal } from 'solid-js';
import { isStudioOnboardingPreview } from '../mode';
import {
  onUrlStateChange,
  setUrlStateFlusher,
  setUrlStateStopper,
} from './notify';
import { applyTo, isFramedDocument, serialize, type UrlPair } from './params';
import { type LiveUrlState, readLiveUrlState } from './snapshot';

type Running = { stop: () => void };

let running: Running | undefined;

/** The address for `live`: the current one with the owned keys rewritten. */
export function addressFor(href: string, live: LiveUrlState): string {
  const pairs: UrlPair[] = serialize(live.state, live.defaults, 'address');
  return applyTo(new URL(href), pairs).href;
}

/** Writes the address now; nothing when it already says the same. */
function write(): void {
  try {
    const next = addressFor(location.href, readLiveUrlState());
    if (next === location.href) return;
    history.replaceState(history.state, '', next);
  } catch (error) {
    console.warn('[demo] could not keep the address in sync', error);
  }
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
      if (running) write();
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
  window.addEventListener('popstate', schedule);
  window.addEventListener('hashchange', schedule);
  window.addEventListener('storage', bump);
  setUrlStateFlusher(() => write());

  running = {
    stop: () => {
      running = undefined;
      disposeRoot();
      offChange();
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
