/**
 * The floating frame's side of the window messages (`frame-messages.ts`):
 * it answers the page's `VARIANT_WINDOW` ops through the window manager's
 * actions (`floating-splits.tsx`) and reports the windows with
 * `VARIANT_WINDOWS`, at most once an animation frame and only when they
 * changed. Messages count only from the page around the frame, same origin.
 *
 * An op that carries a trace in its envelope (`asWindowTrace`, the page's
 * `<prefix>.window_open`) runs inside the child span `<prefix>.window_paint`
 * (`window.op`), which ends once the frame has painted the change: two
 * animation frames after the window manager applied it, or 5 s
 * (`paint.timeout`) in a tab that does not paint.
 */

import { parseAgentsRoute } from '@app/features/agents-view/core/route';
import { sidebarContent } from '@components/app/app-sidebar/sidebar';
import {
  SIDEBAR_NEXT_NAV_ITEMS,
  type SidebarNextNavItem,
} from '@components/app/sidebar-next/nav-items';
import { Telemetry } from '@macro-inc/observability';
import { match } from 'ts-pattern';
import { ownOrigin } from '../../../booking/frame-ready';
import { demoDriveNavActive } from '../../../drive-types';
import {
  asWindowOp,
  asWindowTrace,
  VARIANT_WINDOWS,
  type VariantArrange,
  type VariantNativeView,
  type VariantRect,
  type VariantSavedWindow,
  type VariantWindowInfo,
  type VariantWindowOp,
  type VariantWindowsMessage,
  type VariantWindowTrace,
} from '../../frame-messages';
import { sameOrigin } from '../../frame-runtime';
import type { SnapZone } from './geometry';

/**
 * What the window manager does for the page. `from` is the launcher entry's
 * box in the frame's pixels, when the page sent one: a new or restored
 * window flies out of it, a minimized one into it.
 */
export type FloatActions = {
  open: (viewId: string, newWindow: boolean, from?: VariantRect) => void;
  route: (path: string, newWindow: boolean, from?: VariantRect) => void;
  focus: (pane: string, from?: VariantRect) => void;
  minimize: (pane: string, from?: VariantRect) => void;
  restore: (pane: string, from?: VariantRect) => void;
  maximize: (pane: string) => void;
  close: (pane: string) => void;
  snap: (pane: string, zone: SnapZone) => void;
  overview: (on: boolean) => void;
  arrange: (mode: VariantArrange) => void;
  desktop: (on: boolean) => void;
  undo: () => void;
  redo: () => void;
  /** Shows the kit view's window, opening it when there is none. */
  native: (view: VariantNativeView, from?: VariantRect) => void;
  /** Puts a saved arrangement back over the panes the frame started with. */
  restoreLayout: (
    windows: VariantSavedWindow[],
    order: number[] | undefined,
    focused: number
  ) => void;
};

/** Runs `op`; false when the window manager has no action for it yet. */
export function answerWindowOp(
  op: VariantWindowOp,
  actions: FloatActions
): boolean {
  const run = (action: (() => void) | undefined) => {
    if (!action) return false;
    action();
    return true;
  };
  return match(op)
    .with({ op: 'open' }, (each) =>
      run(() => actions.open(each.viewId, each.newWindow === true, each.from))
    )
    .with({ op: 'route' }, (each) =>
      run(() => actions.route(each.path, each.newWindow === true, each.from))
    )
    .with({ op: 'native' }, (each) =>
      run(() => actions.native(each.view, each.from))
    )
    .with({ op: 'focus' }, (each) =>
      run(() => actions.focus(each.pane, each.from))
    )
    .with({ op: 'minimize' }, (each) =>
      run(() => actions.minimize(each.pane, each.from))
    )
    .with({ op: 'restore' }, (each) =>
      run(() => actions.restore(each.pane, each.from))
    )
    .with({ op: 'maximize' }, (each) => run(() => actions.maximize(each.pane)))
    .with({ op: 'close' }, (each) => run(() => actions.close(each.pane)))
    .with({ op: 'snap' }, (each) =>
      run(() => actions.snap(each.pane, each.zone))
    )
    .with({ op: 'overview' }, (each) => run(() => actions.overview(each.on)))
    .with({ op: 'desktop' }, (each) => run(() => actions.desktop(each.on)))
    .with({ op: 'arrange' }, (each) => run(() => actions.arrange(each.mode)))
    .with({ op: 'undo' }, () => run(actions.undo))
    .with({ op: 'redo' }, () => run(actions.redo))
    .with({ op: 'restore-layout' }, (each) =>
      run(() => actions.restoreLayout(each.windows, each.order, each.focused))
    )
    .exhaustive();
}

type ContentLike = { type: string; id: string; entryMetadata?: unknown };

/** Macro's module launchers, widened so each one's `params` reads. */
const NAV_ITEMS: readonly SidebarNextNavItem[] = SIDEBAR_NEXT_NAV_ITEMS;

/** The launcher of a Macro module, by its view id. */
export function navItemOf(viewId: string): SidebarNextNavItem | undefined {
  return NAV_ITEMS.find((item) => item.id === viewId);
}

/**
 * The Macro module a pane's content is the home of, as its sidebar row
 * would light up for it (`list-nav.tsx`): Drive's type entries, any Agents
 * route, or the module's own view. Undefined for a document, a thread and
 * other content no module owns.
 */
export function moduleOfContent(
  content: ContentLike | undefined
): string | undefined {
  if (!content) return undefined;
  for (const item of NAV_ITEMS) {
    const drive = demoDriveNavActive(item.id, content);
    if (drive !== undefined) {
      if (drive) return item.id;
      continue;
    }
    if (
      item.id === 'agents' &&
      content.type === 'component' &&
      parseAgentsRoute(content.id)
    )
      return item.id;
    const expected = sidebarContent(item.id, item.params);
    if (content.type === expected.type && content.id === expected.id)
      return item.id;
  }
  return undefined;
}

/** What the reporter posts, less the type and sequence number. */
export type WindowsSnapshot = {
  windows: VariantWindowInfo[];
  overview: boolean;
  /** Set while "show desktop" has every window put away. */
  desktop?: boolean;
};

/**
 * The last `seq` posted in this document. Shared by every reporter, so a
 * desk that mounts again (its split layout came back after a route without
 * one) counts on from the last report the page kept, never from 1 again.
 */
let lastSeq = 0;

/** Schedules `run` for the next frame; returns a cancel. */
function nextFrame(run: () => void): () => void {
  const id = requestAnimationFrame(run);
  return () => cancelAnimationFrame(id);
}

export type WindowsReporter = {
  /** Posts `snapshot` with the next frame, unless it is the one sent last. */
  report: (snapshot: WindowsSnapshot) => void;
  /**
   * Posts a snapshot still waiting for its frame now: the answer to a page
   * op, which the page waits for (its launcher marks, the op's span), need
   * not wait for the frame, and so not for the layout the change causes.
   */
  flush: () => void;
  /**
   * Cancels a post still scheduled and forgets the last one, so the next
   * snapshot posts in full (the desk unmounts or is parked).
   */
  stop: () => void;
};

/**
 * Posts each new snapshot once per scheduled frame, unless it is the one
 * that went last; every post counts the document's `seq` up.
 */
export function createWindowsReporter(
  post: (message: VariantWindowsMessage) => void,
  schedule: (run: () => void) => () => void = nextFrame
): WindowsReporter {
  let last = '';
  let pending: WindowsSnapshot | undefined;
  let cancel: (() => void) | undefined;
  const send = () => {
    const next = pending;
    pending = undefined;
    if (!next) return;
    const text = JSON.stringify(next);
    if (text === last) return;
    last = text;
    lastSeq += 1;
    post({ type: VARIANT_WINDOWS, ...next, seq: lastSeq });
  };
  return {
    report: (snapshot) => {
      const scheduled = cancel !== undefined;
      pending = snapshot;
      if (scheduled) return;
      cancel = schedule(() => {
        cancel = undefined;
        send();
      });
    },
    flush: () => {
      cancel?.();
      cancel = undefined;
      send();
    },
    stop: () => {
      cancel?.();
      cancel = undefined;
      pending = undefined;
      last = '';
    },
  };
}

/** Posts to the page around the frame. */
export function postToPage(message: object): void {
  window.parent.postMessage(message, ownOrigin());
}

/** A window paint that has not painted by now (a hidden tab) ends anyway. */
export const WINDOW_PAINT_LIMIT_MS = 5000;

/**
 * Runs `answer` in `<prefix>.window_paint`, a child of the page's open, and
 * ends the span once the change has painted (`schedule` twice) or after
 * `limitMs`.
 */
export function traceWindowPaint(
  trace: VariantWindowTrace,
  op: VariantWindowOp,
  answer: () => boolean,
  schedule: (run: () => void) => () => void = nextFrame,
  limitMs = WINDOW_PAINT_LIMIT_MS
): void {
  const span = Telemetry.remoteContext(trace.traceparent).run(() =>
    Telemetry.span(`${trace.prefix}.window_paint`)
  );
  span.setAttr('window.op', op.op);
  if (!span.run(answer)) {
    span.setAttr('window.supported', false);
    span.end();
    return;
  }
  let cancel: (() => void) | undefined;
  const timer = setTimeout(() => {
    cancel?.();
    span.setAttr('paint.timeout', true);
    span.end();
  }, limitMs);
  cancel = schedule(() => {
    cancel = schedule(() => {
      clearTimeout(timer);
      span.end();
    });
  });
}

/**
 * Answers the page's window ops until the returned stop runs; `answered`
 * runs after each op, once the window manager has applied it.
 */
export function listenForWindowOps(
  actions: FloatActions,
  answered?: () => void
): () => void {
  const onMessage = (event: MessageEvent) => {
    if (event.source !== window.parent || !sameOrigin(event.origin)) return;
    const op = asWindowOp(event.data);
    if (!op) return;
    const answer = () => {
      const supported = answerWindowOp(op, actions);
      if (!supported)
        console.debug('[demo] window op not supported yet', op.op);
      return supported;
    };
    const trace = asWindowTrace(event.data);
    if (trace) traceWindowPaint(trace, op, answer);
    else answer();
    if (answered) queueMicrotask(answered);
  };
  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}
