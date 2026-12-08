/**
 * Runs a step once a module's window is on a kit's window desktop: a page
 * that asks the floating frame to open a window only learns its pane id
 * from the frame's next report (`VARIANT_WINDOWS`), so a follow-up op (snap
 * it right, snap its neighbour left) waits for that report. Used by the
 * introduction and the process play-through. A wait whose window does not
 * come within `WINDOW_WAIT_MS` is dropped; `clear` drops every wait (the
 * introduction or the play-through ended).
 */
import type { VariantWindowInfo } from '../frame-messages';
import { windowId } from './desk-layout';

/** A window the frame has not reported by now is not waited for any more. */
export const WINDOW_WAIT_MS = 5000;

export type WindowWaiter = {
  /**
   * Runs `run` with the front-most window of module or kit view `id`: now
   * when the desk has one, else on the first report that does.
   */
  wait: (id: string, run: (win: VariantWindowInfo) => void) => void;
  /** The frame's windows (back to front): runs the waits they answer. */
  report: (windows: readonly VariantWindowInfo[]) => void;
  /** Drops every wait still open. */
  clear: () => void;
};

/** The front-most window of `id`, if the desk has one. */
export function windowOf(
  windows: readonly VariantWindowInfo[],
  id: string
): VariantWindowInfo | undefined {
  return [...windows].reverse().find((win) => windowId(win) === id);
}

export function createWindowWaiter(
  windows: () => readonly VariantWindowInfo[],
  limitMs = WINDOW_WAIT_MS
): WindowWaiter {
  type Wait = {
    id: string;
    run: (win: VariantWindowInfo) => void;
    timer: ReturnType<typeof setTimeout>;
  };
  let waits: Wait[] = [];
  const drop = (wait: Wait) => {
    clearTimeout(wait.timer);
    waits = waits.filter((each) => each !== wait);
  };
  return {
    wait: (id, run) => {
      const now = windowOf(windows(), id);
      if (now) {
        run(now);
        return;
      }
      const wait: Wait = {
        id,
        run,
        timer: setTimeout(() => drop(wait), limitMs),
      };
      waits = [...waits, wait];
    },
    report: (list) => {
      for (const wait of waits) {
        const win = windowOf(list, wait.id);
        if (!win) continue;
        drop(wait);
        wait.run(win);
      }
    },
    clear: () => {
      for (const wait of waits) clearTimeout(wait.timer);
      waits = [];
    },
  };
}
