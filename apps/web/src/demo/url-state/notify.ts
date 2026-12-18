/**
 * The seam between demo state that has no Solid signal (the boot snapshot of
 * the brand, `DemoMeta`'s language) and the address sync (`sync.ts`): their
 * writers call `notifyUrlState`, and code about to reload calls
 * `flushUrlState` so the address carries the new state into the next load.
 *
 * Import-free: modules the installer and product builds load early import it.
 */

type Listener = () => void;

const listeners = new Set<Listener>();
let flusher: (() => void) | undefined;
let stopper: (() => void) | undefined;

/** Something the address carries changed outside a signal. */
export function notifyUrlState(): void {
  for (const listener of [...listeners]) listener();
}

/** Calls `listener` on every `notifyUrlState`; returns the unsubscribe. */
export function onUrlStateChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The running sync's synchronous write; `undefined` when it stops. */
export function setUrlStateFlusher(flush: (() => void) | undefined): void {
  flusher = flush;
}

/** The running sync's stop; `undefined` when it stops. */
export function setUrlStateStopper(stop: (() => void) | undefined): void {
  stopper = stop;
}

/**
 * Stops the sync for the rest of this page, before a reload that must not
 * carry the live state (a reset). False when no sync runs on this page.
 */
export function stopUrlState(): boolean {
  if (!stopper) return false;
  stopper();
  return true;
}

/**
 * Writes the address now, before a reload. False when no sync runs on this
 * page (a frame, the onboarding preview, a test): the caller then keeps the
 * address as it is.
 */
export function flushUrlState(): boolean {
  if (!flusher) return false;
  flusher();
  return true;
}
