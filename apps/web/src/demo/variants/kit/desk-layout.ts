/**
 * A window desktop's saved arrangement, kit-agnostic: which windows a
 * floating frame (`?demo-layout=float`) shows, where, in which state and
 * stacking, as a kit saves it and puts it back on the next load.
 *
 * - **Saved by index and route.** Macro's pane ids are new on every load,
 *   so a window is saved by its place in pane order, its module or kit view
 *   (`id`) and its route (`href`). Boxes are shares of the desk (0…1), so
 *   they survive another window size.
 * - **Put back in two steps.** The frame starts at every window's route at
 *   once (`deskRoute`: `#/mail/~/tasks/~/wt-native/board`, Macro's own pane
 *   address), and once its bridge is alive the page sends `restore-layout`
 *   (`restoreOp`) with each window's box, state, snap and the stacking. A
 *   window without a box is placed as a new one would be.
 * - **Soft cap.** At most `WINDOW_SOFT_CAP` windows are saved or started
 *   (about 15 MB of heap each); opening one more asks to close the least
 *   recently used minimized window (`capChoice`).
 * - **Link layouts.** `wt-windows=mail,calendar,board` and
 *   `wt-layout=free|halves|quarters|max` lay windows out from a link
 *   (`linkDesk`); `withFront` and `withBeside` serve `wt-tab` and
 *   `wt-split`.
 */
import type {
  VariantRect,
  VariantSavedWindow,
  VariantWindowInfo,
  VariantWindowOp,
  VariantWindowState,
} from '../frame-messages';
import { SNAP_ZONES, type SnapZone } from './float/geometry';

/** The most windows a desk saves, starts or opens without asking. */
export const WINDOW_SOFT_CAP = 8;

/** One saved window, in pane order. */
export type SavedWindow = {
  /** The Macro module or kit view it belongs to, if any. */
  id?: string;
  /** Its route (`/mail`, `/wt-native/board`); the module's home when empty. */
  href?: string;
  /** Its box as shares of the desk; placed as a new window when missing. */
  rect?: VariantRect;
  /** Its free box while maximized or snapped. */
  restore?: VariantRect;
  state: VariantWindowState;
  snap: SnapZone | 'none';
};

export type DeskLayout = {
  /** The windows in pane order. */
  windows: SavedWindow[];
  /** Window indexes, back to front. */
  order: number[];
  /** The index of the active window. */
  focused: number;
};

export const EMPTY_DESK: DeskLayout = { windows: [], order: [], focused: 0 };

/** How a link lays its windows out. */
export type DeskLinkLayout = 'free' | 'halves' | 'quarters' | 'max';

export const DESK_LINK_LAYOUTS: readonly DeskLinkLayout[] = [
  'free',
  'halves',
  'quarters',
  'max',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** A saved box made safe: shares of the desk, at least a sliver wide. */
function readRect(value: unknown): VariantRect | undefined {
  if (!isRecord(value)) return undefined;
  const { left, top, width, height } = value;
  if (![left, top, width, height].every(isNumber)) return undefined;
  return {
    left: clamp(left as number, -0.5, 0.98),
    top: clamp(top as number, 0, 0.95),
    width: clamp(width as number, 0.05, 1),
    height: clamp(height as number, 0.05, 1),
  };
}

/** A route as a pane path: one leading slash, no scheme, no hash. */
function readHref(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (!/^\/[^\s#]{0,511}$/.test(value) || value.startsWith('//'))
    return undefined;
  return value;
}

const STATES: readonly VariantWindowState[] = ['normal', 'min', 'max'];

/** One saved window made safe, or undefined when it names nothing. */
export function readSavedWindow(
  value: unknown,
  readId: (value: unknown) => string | undefined
): SavedWindow | undefined {
  if (!isRecord(value)) return undefined;
  const id = readId(value.id);
  const href = readHref(value.href);
  if (!id && !href) return undefined;
  const win: SavedWindow = {
    state: STATES.find((each) => each === value.state) ?? 'normal',
    snap:
      value.snap === 'none'
        ? 'none'
        : (SNAP_ZONES.find((zone) => zone === value.snap) ?? 'none'),
  };
  if (id) win.id = id;
  if (href) win.href = href;
  const rect = readRect(value.rect);
  if (rect) win.rect = rect;
  const restore = readRect(value.restore);
  if (restore) win.restore = restore;
  return win;
}

/**
 * `order` made safe for `count` windows: each index once, unknown ones
 * dropped, missing ones joining at the back in pane order.
 */
export function readOrder(value: unknown, count: number): number[] {
  const seen = new Set<number>();
  const listed = Array.isArray(value) ? value : [];
  for (const index of listed)
    if (Number.isInteger(index) && index >= 0 && index < count)
      seen.add(index as number);
  const missing = Array.from({ length: count }, (_, index) => index).filter(
    (index) => !seen.has(index)
  );
  return [...missing, ...seen];
}

/** A saved desk made safe, capped at `WINDOW_SOFT_CAP` windows. */
export function readDeskLayout(
  value: unknown,
  readId: (value: unknown) => string | undefined
): DeskLayout {
  if (!isRecord(value) || !Array.isArray(value.windows)) return EMPTY_DESK;
  const kept: { win: SavedWindow; from: number }[] = [];
  value.windows.forEach((raw, from) => {
    const win = readSavedWindow(raw, readId);
    if (win && kept.length < WINDOW_SOFT_CAP) kept.push({ win, from });
  });
  // Indexes refer to the saved list: renumber them for the windows kept.
  const renumber = new Map(kept.map((each, index) => [each.from, index]));
  const order = Array.isArray(value.order)
    ? value.order.map((index) =>
        typeof index === 'number' ? renumber.get(index) : undefined
      )
    : undefined;
  const focusedFrom = isNumber(value.focused) ? value.focused : 0;
  const focused = renumber.get(focusedFrom) ?? Math.max(0, kept.length - 1);
  return {
    windows: kept.map((each) => each.win),
    order: readOrder(order, kept.length),
    focused: kept.length === 0 ? 0 : focused,
  };
}

/** What a window belongs to: its kit view, else its Macro module. */
export function windowId(win: VariantWindowInfo): string | undefined {
  return win.native ?? win.viewId;
}

/**
 * The desk as the frame reports it (`VARIANT_WINDOWS`, in pane order),
 * ready to save: at most `WINDOW_SOFT_CAP` windows.
 */
export function deskFromReport(
  windows: readonly VariantWindowInfo[]
): DeskLayout {
  const kept = windows.slice(0, WINDOW_SOFT_CAP);
  const saved = kept.map((win): SavedWindow => {
    // A window a tablet fitted is saved as it was before the fit.
    const place = win.unfit ?? win;
    const out: SavedWindow = {
      rect: place.rect,
      state: place.state,
      snap: place.snap,
    };
    if (place.restore) out.restore = place.restore;
    const id = windowId(win);
    if (id) out.id = id;
    if (win.href) out.href = win.href;
    return out;
  });
  const order = kept
    .map((win, index) => ({ z: win.z, index }))
    .sort((a, b) => a.z - b.z)
    .map((each) => each.index);
  const active = kept.findIndex((win) => win.active);
  return {
    windows: saved,
    order,
    focused: active >= 0 ? active : (order.at(-1) ?? 0),
  };
}

/** A saved window's route: its own, else its module's home. */
export function savedHref(
  win: SavedWindow,
  hrefOf: (id: string) => string | undefined
): string | undefined {
  if (win.href) return win.href;
  return win.id ? hrefOf(win.id) : undefined;
}

/**
 * The windows that can be put back, each with its route: those whose route
 * is known, at most `WINDOW_SOFT_CAP`.
 */
function routable(
  layout: DeskLayout,
  hrefOf: (id: string) => string | undefined
): { win: SavedWindow; href: string; from: number }[] {
  const out: { win: SavedWindow; href: string; from: number }[] = [];
  layout.windows.forEach((win, from) => {
    const href = savedHref(win, hrefOf);
    if (href && out.length < WINDOW_SOFT_CAP) out.push({ win, href, from });
  });
  return out;
}

/**
 * The frame's first address for a saved desk: every window's route in pane
 * order (`/mail/~/tasks`), or undefined when there is nothing to put back.
 */
export function deskRoute(
  layout: DeskLayout,
  hrefOf: (id: string) => string | undefined
): string | undefined {
  const windows = routable(layout, hrefOf);
  if (windows.length === 0) return undefined;
  return windows.map((each) => each.href).join('/~');
}

/** The `restore-layout` op that puts a saved desk's boxes back. */
export function restoreOp(
  layout: DeskLayout,
  hrefOf: (id: string) => string | undefined
): Extract<VariantWindowOp, { op: 'restore-layout' }> | undefined {
  const windows = routable(layout, hrefOf);
  if (windows.length === 0) return undefined;
  const renumber = new Map(windows.map((each, index) => [each.from, index]));
  const saved = windows.map(({ win, href }): VariantSavedWindow => {
    const out: VariantSavedWindow = { href, state: win.state, snap: win.snap };
    if (win.rect) out.rect = win.rect;
    if (win.restore) out.restore = win.restore;
    return out;
  });
  const order = layout.order
    .map((index) => renumber.get(index))
    .filter((index): index is number => index !== undefined);
  return {
    op: 'restore-layout',
    windows: saved,
    order: readOrder(order, saved.length),
    focused: renumber.get(layout.focused) ?? saved.length - 1,
  };
}

/** How close two shares must be to count as one box. */
const RECT_TOLERANCE = 0.01;

const nearRect = (a: VariantRect, b: VariantRect) =>
  Math.abs(a.left - b.left) <= RECT_TOLERANCE &&
  Math.abs(a.top - b.top) <= RECT_TOLERANCE &&
  Math.abs(a.width - b.width) <= RECT_TOLERANCE &&
  Math.abs(a.height - b.height) <= RECT_TOLERANCE;

/**
 * Whether the frame's windows show the saved desk put back: as many
 * windows, each in its saved state and snap, and each free window with a
 * saved box at that box. Until then the page does not save over it.
 */
export function deskMatches(
  layout: DeskLayout,
  windows: readonly VariantWindowInfo[],
  hrefOf: (id: string) => string | undefined
): boolean {
  const saved = routable(layout, hrefOf);
  if (saved.length !== windows.length) return false;
  return saved.every(({ win }, index) => {
    const shown = windows[index];
    if (!shown || shown.state !== win.state || shown.snap !== win.snap)
      return false;
    const free = win.state === 'normal' && win.snap === 'none';
    return !free || !win.rect || nearRect(win.rect, shown.rect);
  });
}

/** The snap zones a link layout gives its first windows, in order. */
const LINK_ZONES: Record<DeskLinkLayout, readonly SnapZone[]> = {
  free: [],
  halves: ['left', 'right'],
  quarters: ['tl', 'tr', 'bl', 'br'],
  max: [],
};

/**
 * `layout` applied to the windows: halves snap the first two left and
 * right, quarters the first four into corners, max maximizes every window,
 * free gives every window its free box back (or lets the frame place it).
 * The rest stay as they were.
 */
export function applyLinkLayout(
  desk: DeskLayout,
  layout: DeskLinkLayout
): DeskLayout {
  const zones = LINK_ZONES[layout];
  const windows = desk.windows.map((win, index): SavedWindow => {
    const zone = zones[index];
    if (layout === 'max') return { ...win, state: 'max', snap: 'none' };
    if (zone) return { ...win, state: 'normal', snap: zone };
    if (layout === 'free')
      return {
        ...win,
        state: win.state === 'min' ? 'min' : 'normal',
        snap: 'none',
        rect: win.restore ?? (win.snap === 'none' ? win.rect : undefined),
        restore: undefined,
      };
    return win;
  });
  return { ...desk, windows };
}

/**
 * The desk a link names (`wt-windows`): its windows in the order given,
 * the first in front, laid out by `layout` (free when left out).
 */
export function linkDesk(
  ids: readonly string[],
  layout: DeskLinkLayout = 'free'
): DeskLayout {
  const unique = [...new Set(ids)].slice(0, WINDOW_SOFT_CAP);
  const desk: DeskLayout = {
    windows: unique.map((id) => ({ id, state: 'normal', snap: 'none' })),
    // The first window named is the one in front.
    order: unique.map((_, index) => unique.length - 1 - index),
    focused: 0,
  };
  return applyLinkLayout(desk, layout);
}

/** Brings the window of `id` to the front, adding it when it has none. */
export function withFront(desk: DeskLayout, id: string): DeskLayout {
  const found = desk.windows.findIndex((win) => win.id === id);
  if (found >= 0)
    return {
      ...desk,
      order: [...desk.order.filter((index) => index !== found), found],
      focused: found,
    };
  const windows = [
    ...desk.windows,
    { id, state: 'normal', snap: 'none' } satisfies SavedWindow,
  ].slice(-WINDOW_SOFT_CAP);
  const dropped = desk.windows.length + 1 - windows.length;
  const order = desk.order
    .map((index) => index - dropped)
    .filter((index) => index >= 0);
  const index = windows.length - 1;
  return { windows, order: [...order, index], focused: index };
}

/**
 * Puts `id`'s window snapped right of the one in front, which snaps left
 * (`wt-split`); it stays in front. Nothing changes for the front window's
 * own id.
 */
export function withBeside(desk: DeskLayout, id: string): DeskLayout {
  const frontId = desk.windows[desk.focused]?.id;
  if (frontId === id) return desk;
  const front = desk.focused;
  // The window beside is added (or raised), then the front one comes back.
  const added = withFront(desk, id);
  const besideIndex = added.focused;
  const frontIndex =
    added.windows.length === desk.windows.length
      ? front
      : front - (desk.windows.length + 1 - added.windows.length);
  if (frontIndex < 0 || !added.windows[frontIndex]) return added;
  const windows = added.windows.map((win, index): SavedWindow => {
    if (index === frontIndex) return { ...win, state: 'normal', snap: 'left' };
    if (index === besideIndex)
      return { ...win, state: 'normal', snap: 'right' };
    return win;
  });
  return {
    windows,
    order: [...added.order.filter((index) => index !== frontIndex), frontIndex],
    focused: frontIndex,
  };
}

/**
 * What opening one more window does at the soft cap: `open` below it;
 * `ask` to close the least recently used minimized window (`pane`) first;
 * `over` when every window shows (it opens anyway, the cap is soft).
 */
export type CapChoice =
  | { kind: 'open' }
  | { kind: 'ask'; pane: string }
  | { kind: 'over' };

/**
 * The cap check before a new window: `recent` is the panes most recently
 * used first (`recentWindows`).
 */
export function capChoice(
  windows: readonly VariantWindowInfo[],
  recent: readonly string[],
  cap = WINDOW_SOFT_CAP
): CapChoice {
  if (windows.length < cap) return { kind: 'open' };
  const minimized = new Set(
    windows.filter((win) => win.state === 'min').map((win) => win.pane)
  );
  if (minimized.size === 0) return { kind: 'over' };
  const byUse = [
    ...recent,
    ...windows.map((win) => win.pane).filter((pane) => !recent.includes(pane)),
  ];
  const pane = [...byUse].reverse().find((each) => minimized.has(each));
  return pane ? { kind: 'ask', pane } : { kind: 'over' };
}
