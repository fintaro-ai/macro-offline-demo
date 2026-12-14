/**
 * A seat for the live session in front of the app's recovery from a failed
 * lazy chunk (`index.tsx`, `vite:preloadError`). Listeners on one target run
 * in the order they were added, so the demo installer adds this one before
 * the app adds its own; `host-guard.ts` takes the seat once a host session
 * exists. Without a taker the app's listener runs as always.
 *
 * Imports nothing: the demo installer evaluates it before any app module.
 */

type FailedLoadTaker = (event: Event) => void;

let taker: FailedLoadTaker | undefined;
let installed = false;

/** Called by `demo/install.ts`, before the app's own listener exists. */
export function installFailedLoadSeat(target: Window = window): void {
  if (installed) return;
  installed = true;
  target.addEventListener('vite:preloadError', (event) => {
    if (!taker) return;
    event.stopImmediatePropagation();
    taker(event);
  });
}

/** Handles every failed chunk in place of the app; returns the release. */
export function takeFailedLoads(next: FailedLoadTaker): () => void {
  taker = next;
  return () => {
    if (taker === next) taker = undefined;
  };
}
