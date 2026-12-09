/**
 * The messages between a variant's page and its live frame. Free of app
 * modules, so both sides can import it. Every message is an object with a
 * `type` from below; each side takes messages only from the other's window
 * and its own origin.
 *
 * A frame loads chromeless (`?demo-chrome=none`, `mode.ts`): the page draws
 * the navigation and drives the app's own through these messages. The
 * frame's `FrameNavBridge` (`frame-nav.tsx`) answers them; its first
 * `VARIANT_NAV` says it is alive. `FRAME_READY` (`booking/frame-ready.ts`)
 * stays the "settled" signal and follows `VARIANT_PAINTED`.
 *
 * A frame loaded with `?demo-layout=float` lays Macro's split panes out as
 * floating windows (`kit/float/`); the page drives them with
 * `VARIANT_WINDOW` and learns the arrangement from `VARIANT_WINDOWS`.
 */

import { SNAP_ZONES, type SnapZone } from './kit/float/geometry';

/** Page → frame: `{ type, path }`, open this route in place. */
export const VARIANT_ROUTE = 'macro:demo-variant-route';

/** Frame → page: `{ type, path }`, the route the frame shows now. */
export const VARIANT_LOCATION = 'macro:demo-variant-location';

/** Frame → page: `{ type }`, the first view has drawn its content. */
export const VARIANT_PAINTED = 'macro:demo-variant-painted';

/**
 * Frame → page: the app's modules as its sidebar would list them, in order;
 * the one shown now; and what each holds unread. Posted when any of it
 * changes.
 */
export const VARIANT_NAV = 'macro:demo-variant-nav';

/**
 * Page → frame: `{ type, viewId, split?, preload? }`, press this module as
 * its sidebar row would (Shift with `split`), or only load its code
 * (`preload`). Pressing the module already shown opens its home route.
 */
export const VARIANT_VIEW = 'macro:demo-variant-view';

/** Page → frame: `{ type, command }`, open the app's search or its New menu. */
export const VARIANT_COMMAND = 'macro:demo-variant-command';

/**
 * Frame → page: `{ type, key: 'tab', n }` (Alt+1…9), `{ type, key: 'focus' }`
 * (Alt+F) or `{ type, key: 'escape' }`, pressed while the frame had focus.
 * A floating frame also passes on the window keys: `cycle` (Alt+` and
 * Alt+Shift+`), `snap` (Alt+arrows), `minimize` (Alt+M), `close` (Alt+W),
 * `overview` (Alt+O) and `desktop` (Alt+D), and `cycle-end` when Alt is let
 * go, which commits a running cycle. Alt+Shift+D (`{ key: 'demo' }`, a
 * `VariantDemoKey`) is passed on in every frame, also while a field has
 * focus: the page opens the demo gallery, never the frame itself.
 */
export const VARIANT_KEY = 'macro:demo-variant-key';

/** One module the frame's navigation lists: its view id and home route. */
export type VariantNavItem = { id: string; href: string };

/**
 * What a module's sidebar row shows beside its name: unread as a dot, and
 * the number if shown; on Chat an ongoing call (`activeCall`), on Calendar
 * the next meeting's time (`badge`, e.g. `Now`, `12m`). Macro's row shows
 * the call first, then the badge, then the number, then the dot.
 */
export type VariantNavUnread = {
  has: boolean;
  count?: number;
  activeCall?: boolean;
  badge?: string;
};

export type VariantNavMessage = {
  type: typeof VARIANT_NAV;
  items: VariantNavItem[];
  /** The module shown now; the last one shown while none matches. */
  active?: string;
  unread: Record<string, VariantNavUnread>;
};

export type VariantViewMessage = {
  type: typeof VARIANT_VIEW;
  viewId: string;
  split?: boolean;
  preload?: boolean;
};

export type VariantCommand = 'search' | 'create';

export type VariantCommandMessage = {
  type: typeof VARIANT_COMMAND;
  command: VariantCommand;
};

/** Page → frame: a window operation (`VariantWindowOp`) in a floating frame. */
export const VARIANT_WINDOW = 'macro:demo-variant-window';

/**
 * Frame → page: `{ type, windows, overview, seq }`, the floating frame's
 * windows (`VariantWindowInfo`) whenever they change, at most once a frame.
 */
export const VARIANT_WINDOWS = 'macro:demo-variant-windows';

/** The direction of a snap key. */
export type VariantSnapKey = 'left' | 'right' | 'up' | 'down';

/** The window keys of a window desktop (page and floating frame alike). */
export type VariantWindowKey =
  | { key: 'cycle'; back: boolean }
  | { key: 'snap'; dir: VariantSnapKey }
  | { key: 'minimize' }
  | { key: 'close' }
  | { key: 'overview' }
  | { key: 'desktop' };

export type VariantKey =
  | { key: 'tab'; n: number }
  | { key: 'focus' }
  | { key: 'escape' }
  /** Alt was let go in a floating frame: a running window cycle commits. */
  | { key: 'cycle-end' }
  | VariantWindowKey;

/**
 * Alt+Shift+D pressed in a frame. Kept apart from `VariantKey`: the kits'
 * key handlers never see it, `LiveFrame` answers it for every kit.
 */
export type VariantDemoKey = { key: 'demo' };

/** A box as shares of the frame's desk (0…1). */
export type VariantRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type VariantWindowState = 'normal' | 'min' | 'max';

/** How `arrange` lays the windows out. */
export type VariantArrange = 'cascade' | 'tile' | 'halves' | 'max';

/** A kit's own view, drawn as a window inside the frame. */
export type VariantNativeView = 'board' | 'notes' | 'agenda';

/**
 * One window to put back with `restore-layout`, in pane order. Without a
 * `rect` it is placed as a new window would be (a snapped or maximized one
 * takes its zone's box anyway).
 */
export type VariantSavedWindow = {
  href: string;
  rect?: VariantRect;
  restore?: VariantRect;
  state: VariantWindowState;
  snap: SnapZone | 'none';
};

/**
 * What the page asks of a floating frame. `from` is the launcher item's box
 * in the frame's pixels: a new or restored window flies out of it, a
 * minimized one into it. `pane` names a window by Macro's
 * pane id, as `VARIANT_WINDOWS` reports it.
 */
export type VariantWindowOp =
  | { op: 'open'; viewId: string; newWindow?: boolean; from?: VariantRect }
  | { op: 'route'; path: string; newWindow?: boolean; from?: VariantRect }
  | { op: 'native'; view: VariantNativeView; from?: VariantRect }
  | {
      op: 'focus' | 'minimize' | 'restore' | 'maximize' | 'close';
      pane: string;
      /** For focus, restore and minimize: the window's launcher entry. */
      from?: VariantRect;
    }
  | { op: 'snap'; pane: string; zone: SnapZone }
  | { op: 'overview'; on: boolean }
  | { op: 'desktop'; on: boolean }
  | { op: 'arrange'; mode: VariantArrange }
  | { op: 'undo' | 'redo' }
  | {
      op: 'restore-layout';
      windows: VariantSavedWindow[];
      /** Window indexes, back to front; pane order when left out. */
      order?: number[];
      /** The index of the window to make active. */
      focused: number;
    };

/**
 * The trace a window op continues: the page's `<prefix>.window_open` span
 * as W3C `traceparent`. It rides in the `VARIANT_WINDOW` envelope beside
 * the op (`trace`), never inside the op, and the frame starts
 * `<prefix>.window_paint` under it.
 */
export type VariantWindowTrace = { traceparent: string; prefix: string };

export type VariantWindowMessage = {
  type: typeof VARIANT_WINDOW;
  trace?: VariantWindowTrace;
} & VariantWindowOp;

/** One window of a floating frame, as the page sees it. */
export type VariantWindowInfo = {
  pane: string;
  /** The Macro module it shows, or last showed. */
  viewId?: string;
  /** The kit view it shows, for a native window. */
  native?: string;
  title: string;
  /** Its route, e.g. `/mail`. */
  href: string;
  rect: VariantRect;
  /** Its free box while maximized or snapped, as shares of the desk. */
  restore?: VariantRect;
  state: VariantWindowState;
  snap: SnapZone | 'none';
  active: boolean;
  /** Its stacking index, 0 at the back. */
  z: number;
  /**
   * Set when the page's width changed the window (a tablet maximizes it,
   * or makes a quarter a half): the window as it was before, which the page
   * saves instead, so a tablet never overwrites a desktop's arrangement.
   */
  unfit?: VariantUnfitWindow;
};

/** A window's place before a narrow page fitted it (`VariantWindowInfo`). */
export type VariantUnfitWindow = {
  rect: VariantRect;
  restore?: VariantRect;
  state: VariantWindowState;
  snap: SnapZone | 'none';
};

export type VariantWindowsMessage = {
  type: typeof VARIANT_WINDOWS;
  windows: VariantWindowInfo[];
  overview: boolean;
  /** Set while "show desktop" has every window put away. */
  desktop?: boolean;
  /** Counts up with every report. */
  seq: number;
};

export type VariantKeyMessage = { type: typeof VARIANT_KEY } & (
  | VariantKey
  | VariantDemoKey
);

/** `data` as a `VARIANT_VIEW` message, or undefined. */
export function asViewMessage(data: unknown): VariantViewMessage | undefined {
  const value = data as Partial<VariantViewMessage> | null;
  if (value?.type !== VARIANT_VIEW || typeof value.viewId !== 'string')
    return undefined;
  return {
    type: VARIANT_VIEW,
    viewId: value.viewId,
    split: value.split === true,
    preload: value.preload === true,
  };
}

/** `data` as a `VARIANT_COMMAND` message, or undefined. */
export function asCommandMessage(
  data: unknown
): VariantCommandMessage | undefined {
  const value = data as Partial<VariantCommandMessage> | null;
  if (value?.type !== VARIANT_COMMAND) return undefined;
  if (value.command !== 'search' && value.command !== 'create')
    return undefined;
  return { type: VARIANT_COMMAND, command: value.command };
}

/** `data` as a `VARIANT_NAV` message, or undefined. */
export function asNavMessage(data: unknown): VariantNavMessage | undefined {
  const value = data as Partial<VariantNavMessage> | null;
  if (value?.type !== VARIANT_NAV || !Array.isArray(value.items))
    return undefined;
  const items = value.items.filter(
    (item): item is VariantNavItem =>
      typeof item?.id === 'string' && typeof item.href === 'string'
  );
  return {
    type: VARIANT_NAV,
    items,
    active: typeof value.active === 'string' ? value.active : undefined,
    unread:
      value.unread && typeof value.unread === 'object' ? value.unread : {},
  };
}

const PLAIN_KEYS = [
  'focus',
  'escape',
  'cycle-end',
  'minimize',
  'close',
  'overview',
  'desktop',
] as const;

const SNAP_KEYS: readonly VariantSnapKey[] = ['left', 'right', 'up', 'down'];

/** `data` as a `VARIANT_KEY` message, or undefined. */
export function asKeyMessage(
  data: unknown
): VariantKey | VariantDemoKey | undefined {
  const value = data as {
    type?: unknown;
    key?: unknown;
    n?: unknown;
    back?: unknown;
    dir?: unknown;
  } | null;
  if (value?.type !== VARIANT_KEY) return undefined;
  if (value.key === 'demo') return { key: 'demo' };
  const plain = PLAIN_KEYS.find((key) => key === value.key);
  if (plain) return { key: plain };
  if (value.key === 'cycle') return { key: 'cycle', back: value.back === true };
  if (value.key === 'snap') {
    const dir = SNAP_KEYS.find((each) => each === value.dir);
    return dir ? { key: 'snap', dir } : undefined;
  }
  if (
    value.key === 'tab' &&
    typeof value.n === 'number' &&
    Number.isInteger(value.n) &&
    value.n >= 1 &&
    value.n <= 9
  )
    return { key: 'tab', n: value.n };
  return undefined;
}

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** `value` as a box, or undefined. */
function asRect(value: unknown): VariantRect | undefined {
  const rect = value as Partial<VariantRect> | null;
  if (
    !rect ||
    typeof rect !== 'object' ||
    !isNumber(rect.left) ||
    !isNumber(rect.top) ||
    !isNumber(rect.width) ||
    !isNumber(rect.height)
  )
    return undefined;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

const WINDOW_STATES: readonly VariantWindowState[] = ['normal', 'min', 'max'];
const ARRANGE_MODES: readonly VariantArrange[] = [
  'cascade',
  'tile',
  'halves',
  'max',
];
/** The kit views a frame can draw as windows. */
export const NATIVE_VIEWS: readonly VariantNativeView[] = [
  'board',
  'notes',
  'agenda',
];
const PANE_OPS = ['focus', 'minimize', 'restore', 'maximize', 'close'] as const;

const asSnap = (value: unknown): SnapZone | 'none' | undefined =>
  value === 'none' ? 'none' : SNAP_ZONES.find((zone) => zone === value);

function asSavedWindow(value: unknown): VariantSavedWindow | undefined {
  const win = value as Partial<
    Record<keyof VariantSavedWindow, unknown>
  > | null;
  if (!win || typeof win.href !== 'string' || !win.href.startsWith('/'))
    return undefined;
  const state = WINDOW_STATES.find((each) => each === win.state);
  const snap = asSnap(win.snap);
  if (!state || !snap) return undefined;
  const saved: VariantSavedWindow = { href: win.href, state, snap };
  const rect = asRect(win.rect);
  if (rect) saved.rect = rect;
  const restore = asRect(win.restore);
  if (restore) saved.restore = restore;
  return saved;
}

/** The optional launcher box of an opening op. */
function withFrom<T extends VariantWindowOp>(op: T, from: unknown): T {
  const rect = asRect(from);
  return rect ? { ...op, from: rect } : op;
}

/** `data` as a `VARIANT_WINDOW` op, or undefined. */
export function asWindowOp(data: unknown): VariantWindowOp | undefined {
  const value = data as Record<string, unknown> | null;
  if (!value || value.type !== VARIANT_WINDOW) return undefined;
  const op = value.op;
  if (op === 'open') {
    if (typeof value.viewId !== 'string') return undefined;
    return withFrom(
      { op, viewId: value.viewId, newWindow: value.newWindow === true },
      value.from
    );
  }
  if (op === 'route') {
    if (typeof value.path !== 'string' || !value.path.startsWith('/'))
      return undefined;
    return withFrom(
      { op, path: value.path, newWindow: value.newWindow === true },
      value.from
    );
  }
  if (op === 'native') {
    const view = NATIVE_VIEWS.find((each) => each === value.view);
    return view ? withFrom({ op, view }, value.from) : undefined;
  }
  const paneOp = PANE_OPS.find((each) => each === op);
  if (paneOp)
    return typeof value.pane === 'string'
      ? withFrom({ op: paneOp, pane: value.pane }, value.from)
      : undefined;
  if (op === 'snap') {
    const zone = SNAP_ZONES.find((each) => each === value.zone);
    return typeof value.pane === 'string' && zone
      ? { op, pane: value.pane, zone }
      : undefined;
  }
  if (op === 'overview' || op === 'desktop')
    return typeof value.on === 'boolean' ? { op, on: value.on } : undefined;
  if (op === 'arrange') {
    const mode = ARRANGE_MODES.find((each) => each === value.mode);
    return mode ? { op, mode } : undefined;
  }
  if (op === 'undo' || op === 'redo') return { op };
  if (op === 'restore-layout') {
    if (!Array.isArray(value.windows)) return undefined;
    const windows = value.windows
      .map(asSavedWindow)
      .filter((win): win is VariantSavedWindow => win !== undefined);
    const focused = isNumber(value.focused) ? Math.trunc(value.focused) : 0;
    const order = Array.isArray(value.order)
      ? value.order.filter(
          (index): index is number =>
            Number.isInteger(index) && index >= 0 && index < windows.length
        )
      : undefined;
    return order ? { op, windows, order, focused } : { op, windows, focused };
  }
  return undefined;
}

const TRACEPARENT = /^[\da-f]{2}-[\da-f]{32}-[\da-f]{16}-[\da-f]{2}$/;
const SPAN_PREFIX = /^[a-z][a-z\d_-]{0,31}$/;

/** The trace in a `VARIANT_WINDOW` envelope, or undefined. */
export function asWindowTrace(data: unknown): VariantWindowTrace | undefined {
  const value = data as { type?: unknown; trace?: unknown } | null;
  if (value?.type !== VARIANT_WINDOW) return undefined;
  const trace = value.trace as Partial<VariantWindowTrace> | null | undefined;
  if (
    typeof trace?.traceparent !== 'string' ||
    typeof trace.prefix !== 'string' ||
    !TRACEPARENT.test(trace.traceparent) ||
    !SPAN_PREFIX.test(trace.prefix)
  )
    return undefined;
  return { traceparent: trace.traceparent, prefix: trace.prefix };
}

function asWindowInfo(value: unknown): VariantWindowInfo | undefined {
  const win = value as Partial<Record<keyof VariantWindowInfo, unknown>> | null;
  if (!win || typeof win.pane !== 'string' || typeof win.href !== 'string')
    return undefined;
  const rect = asRect(win.rect);
  const state = WINDOW_STATES.find((each) => each === win.state);
  const snap = asSnap(win.snap);
  if (!rect || !state || !snap || !isNumber(win.z)) return undefined;
  const info: VariantWindowInfo = {
    pane: win.pane,
    title: typeof win.title === 'string' ? win.title : '',
    href: win.href,
    rect,
    state,
    snap,
    active: win.active === true,
    z: win.z,
  };
  if (typeof win.viewId === 'string') info.viewId = win.viewId;
  if (typeof win.native === 'string') info.native = win.native;
  const restore = asRect(win.restore);
  if (restore) info.restore = restore;
  const unfit = asUnfitWindow(win.unfit);
  if (unfit) info.unfit = unfit;
  return info;
}

function asUnfitWindow(value: unknown): VariantUnfitWindow | undefined {
  const win = value as Partial<
    Record<keyof VariantUnfitWindow, unknown>
  > | null;
  if (!win) return undefined;
  const rect = asRect(win.rect);
  const state = WINDOW_STATES.find((each) => each === win.state);
  const snap = asSnap(win.snap);
  if (!rect || !state || !snap) return undefined;
  const unfit: VariantUnfitWindow = { rect, state, snap };
  const restore = asRect(win.restore);
  if (restore) unfit.restore = restore;
  return unfit;
}

/** `data` as a `VARIANT_WINDOWS` message, or undefined. */
export function asWindowsMessage(
  data: unknown
): VariantWindowsMessage | undefined {
  const value = data as Record<string, unknown> | null;
  if (!value || value.type !== VARIANT_WINDOWS || !Array.isArray(value.windows))
    return undefined;
  return {
    type: VARIANT_WINDOWS,
    windows: value.windows
      .map(asWindowInfo)
      .filter((win): win is VariantWindowInfo => win !== undefined),
    overview: value.overview === true,
    ...(value.desktop === true ? { desktop: true } : {}),
    seq: isNumber(value.seq) ? value.seq : 0,
  };
}
