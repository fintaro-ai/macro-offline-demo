/**
 * The span `<spanPrefix>.window_open` of a kit's window desktop: from a
 * launcher press (or a key) until the floating frame reports the module's
 * window in front (`VARIANT_WINDOWS`), or 5 s (`timeout`). A kit's own view,
 * drawn by the page, records at once.
 *
 * Attributes: `window.view` (the module or kit view id), `window.kind`
 * (`macro` | `native`), `window.from` (`launcher` | `key` | `process` | `intro`),
 * `window.outcome` (`opened` | `focused` | `restored` | `timeout` |
 * `replaced` | `gone`) and `window.count` (windows on the desk when it
 * ends). Module ids and counts only: no titles, routes or content.
 *
 * A press on the module whose window is in front already ends at once
 * (`focused`): the frame reports nothing when nothing changes. Otherwise
 * `start` hands back the span's trace context (`VariantWindowTrace`), which
 * the page carries in the `VARIANT_WINDOW` envelope (never in the op), and
 * the frame continues it as the child `<spanPrefix>.window_paint`
 * (`float/float-bridge.ts`), so a slow open splits into page and frame time.
 */
import { Telemetry } from '@macro-inc/observability';
import type { VariantWindowInfo, VariantWindowTrace } from '../frame-messages';
import type { WindowMark } from './launcher';

/** An open the frame has not reported by now ends as timed out. */
export const WINDOW_OPEN_LIMIT_MS = 5000;

export type WindowOpenFrom = 'launcher' | 'key' | 'process' | 'intro';

export type WindowOpenTracker = {
  /**
   * A press asked the frame to open or raise module `view`; `mark` is what
   * its launcher entry showed before (none: a new window comes). Returns the
   * trace to send with the window op, or undefined when the open is done
   * already (its window was in front) or nothing is traced.
   */
  start: (
    view: string,
    options: {
      mark?: WindowMark;
      newWindow: boolean;
      from: WindowOpenFrom;
      /** A kit view's window (`native` op) rather than a Macro module's. */
      kind?: 'macro' | 'native';
    }
  ) => VariantWindowTrace | undefined;
  /** A kit view the page shows itself: recorded at once. */
  native: (view: string, from: WindowOpenFrom, count: number) => void;
  /** The frame's windows (back to front): ends the open they show done. */
  report: (windows: readonly VariantWindowInfo[]) => void;
  /** Ends what is running; the kit unmounts. */
  dispose: () => void;
};

type Pending = {
  span: ReturnType<typeof Telemetry.span>;
  view: string;
  /** The panes of the module before the press; a new one ends `opened`. */
  before: readonly string[];
  outcome: 'opened' | 'focused' | 'restored';
  timer: ReturnType<typeof setTimeout>;
};

export function createWindowOpenTracker(
  spanPrefix: string,
  limitMs = WINDOW_OPEN_LIMIT_MS
): WindowOpenTracker {
  let pending: Pending | undefined;
  let count = 0;

  const end = (outcome: string) => {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.span.setAttr('window.outcome', outcome);
    pending.span.setAttr('window.count', count);
    pending.span.end();
    pending = undefined;
  };

  const open = (view: string, kind: 'macro' | 'native', from: string) => {
    const span = Telemetry.span(`${spanPrefix}.window_open`);
    span.setAttr('window.view', view);
    span.setAttr('window.kind', kind);
    span.setAttr('window.from', from);
    return span;
  };

  return {
    start: (view, options) => {
      end('replaced');
      const mark = options.newWindow ? undefined : options.mark;
      let outcome: Pending['outcome'] = 'opened';
      if (mark) outcome = mark.state === 'min' ? 'restored' : 'focused';
      const span = open(view, options.kind ?? 'macro', options.from);
      if (mark?.state === 'front') {
        // In front already: the frame has nothing to change or report.
        span.setAttr('window.outcome', 'focused');
        span.setAttr('window.count', count);
        span.end();
        return undefined;
      }
      const traceparent = span.traceparent();
      pending = {
        span,
        view,
        before: options.mark?.panes ?? [],
        outcome,
        timer: setTimeout(() => {
          pending?.span.setAttr('timeout', true);
          end('timeout');
        }, limitMs),
      };
      return traceparent ? { traceparent, prefix: spanPrefix } : undefined;
    },
    native: (view, from, windows) => {
      end('replaced');
      const span = open(view, 'native', from);
      span.setAttr('window.outcome', 'opened');
      span.setAttr('window.count', windows);
      span.end();
    },
    report: (windows) => {
      count = windows.length;
      const waiting = pending;
      if (!waiting) return;
      const shown = windows.find(
        (win) =>
          (win.native ?? win.viewId) === waiting.view &&
          win.active &&
          win.state !== 'min'
      );
      if (!shown) return;
      // A new window counts only once its own pane is in front.
      if (waiting.outcome === 'opened' && waiting.before.includes(shown.pane))
        return;
      end(waiting.outcome);
    },
    dispose: () => end('gone'),
  };
}
