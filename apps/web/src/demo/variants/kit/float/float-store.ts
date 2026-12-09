/**
 * The arrangement of a kit's floating windows: each window's box, its state
 * and the stacking order, keyed by Macro's pane id. Pure functions from one
 * arrangement to the next, so `floating-splits.tsx` keeps them in a store
 * and the tests need no DOM. Which windows exist is Macro's (its split
 * manager); `reconcile` follows it.
 */
import {
  constrain,
  type DragPolicy,
  type Fraction,
  firstRect,
  fromFraction,
  maximizedRect,
  OPEN_MAXIMIZED_BELOW,
  overviewBox,
  overviewRects,
  type Rect,
  type Size,
  type SnapZone,
  snapRect,
} from './geometry';
import {
  cascadeRects,
  freeZoneFor,
  openRect,
  type Peer,
  tileLayout,
} from './placement';

/** A window's state: free, minimized or filling the desk. */
export type WinState = 'normal' | 'min' | 'max';

export type Win = {
  pane: string;
  /** Where it is drawn when not minimized. */
  rect: Rect;
  /** Its free box, kept while it is maximized or snapped. */
  restore?: Rect;
  state: WinState;
  /** The state it goes back to from minimized. */
  before?: Exclude<WinState, 'min'>;
  snap: SnapZone | 'none';
  /**
   * Fitted to a narrow page by `fitPolicy` (maximized, or a quarter made a
   * half): it gets its free box back once the page is wide again.
   */
  fit?: boolean;
  /** The quarter or half a fitted window had before the fit, to go back to. */
  fitSnap?: SnapZone;
};

export type FloatState = {
  wins: Record<string, Win>;
  /** Back to front. */
  order: string[];
  overview: boolean;
  /** "Show desktop": every window is put away until it is turned off. */
  desktop: boolean;
};

/** How `arrange` lays the shown windows out. */
export type ArrangeMode = 'cascade' | 'tile' | 'halves' | 'max';

export const EMPTY_FLOAT: FloatState = {
  wins: {},
  order: [],
  overview: false,
  desktop: false,
};

/** The windows not minimized, back to front. */
export function shownPanes(state: FloatState): string[] {
  return state.order.filter((pane) => state.wins[pane]?.state !== 'min');
}

/** The window in front that is not minimized. */
export function frontPane(state: FloatState): string | undefined {
  return shownPanes(state).at(-1);
}

/** A window's stacking index (0 at the back), or -1. */
export function depthOf(state: FloatState, pane: string): number {
  return state.order.indexOf(pane);
}

function withWin(state: FloatState, win: Win): FloatState {
  return { ...state, wins: { ...state.wins, [win.pane]: win } };
}

/** The boxes of the windows shown on the desk (not minimized), back to front. */
export function shownBoxes(state: FloatState, except?: string): Rect[] {
  const boxes: Rect[] = [];
  for (const pane of shownPanes(state)) {
    const win = state.wins[pane];
    if (win && pane !== except) boxes.push(win.rect);
  }
  return boxes;
}

/**
 * The boxes a window being moved or resized lines its edges up with: every
 * other free or snapped window shown. A maximized one is the desk's own edge.
 */
export function magnetBoxes(state: FloatState, except: string): Rect[] {
  const boxes: Rect[] = [];
  for (const pane of shownPanes(state)) {
    const win = state.wins[pane];
    if (win && pane !== except && win.state === 'normal') boxes.push(win.rect);
  }
  return boxes;
}

/**
 * The other windows shown in a half or quarter, for the zones beside them
 * (`snap.neighbourZoneAt`). Free windows are left out: a drag may drop onto
 * them, where a new window (`placement`) goes around them.
 */
export function snappedPeers(state: FloatState, except: string): Peer[] {
  const peers: Peer[] = [];
  for (const pane of shownPanes(state)) {
    const win = state.wins[pane];
    if (win && pane !== except && win.state === 'normal' && win.snap !== 'none')
      peers.push({ rect: win.rect, snap: win.snap });
  }
  return peers;
}

/** Where a new window goes: its free box, and the zone it takes when one is free. */
export type Placement = { rect: Rect; zone?: SnapZone };

/**
 * Where a new window goes. The first one is centred. After that it steps on
 * from the one in front without hiding another window's title bar (see
 * `openRect`); beside a snapped window it takes a free half or quarter.
 */
export function placement(state: FloatState, desk: Size): Placement {
  const front = frontPane(state);
  const win = front ? state.wins[front] : undefined;
  if (!win) return { rect: firstRect(desk) };
  const seed =
    win.state === 'normal' && win.snap === 'none'
      ? win.rect
      : (win.restore ?? firstRect(desk));
  const shown = shownPanes(state).flatMap((pane) => state.wins[pane] ?? []);
  const rect = openRect(
    seed,
    shown.map((each) => each.rect),
    desk
  );
  const zone = freeZoneFor(
    shown.map((each) => ({ rect: each.rect, snap: each.snap })),
    desk
  );
  return zone ? { rect, zone } : { rect };
}

/** The free box a new window gets (see `placement`). */
export function placeRect(state: FloatState, desk: Size): Rect {
  return placement(state, desk).rect;
}

/**
 * Adds a window in front. Beside a snapped window it takes the free half or
 * quarter; below `OPEN_MAXIMIZED_BELOW` of desk (stage) width it otherwise opens
 * maximized, keeping its free box for later. A new window ends "show
 * desktop".
 */
export function place(state: FloatState, pane: string, desk: Size): FloatState {
  if (state.wins[pane]) return raise(state, pane);
  const { rect, zone } = placement(state, desk);
  const narrow = desk.width < OPEN_MAXIMIZED_BELOW;
  let win: Win = { pane, rect, state: 'normal', snap: 'none' };
  if (zone)
    win = {
      pane,
      rect: snapRect(zone, desk),
      restore: rect,
      state: 'normal',
      snap: zone,
    };
  else if (narrow)
    win = {
      pane,
      rect: maximizedRect(desk),
      restore: rect,
      state: 'max',
      snap: 'none',
    };
  const next = withWin(state, win);
  return { ...next, order: [...next.order, pane], desktop: false };
}

/**
 * Moves a window to the front; a minimized one stays minimized. Bringing a
 * window forward ends "show desktop".
 */
export function raise(state: FloatState, pane: string): FloatState {
  if (!state.wins[pane]) return state;
  if (state.order.at(-1) === pane)
    return state.desktop ? { ...state, desktop: false } : state;
  return {
    ...state,
    order: [...state.order.filter((each) => each !== pane), pane],
    desktop: false,
  };
}

/** Forgets a window Macro closed. */
export function remove(state: FloatState, pane: string): FloatState {
  if (!state.wins[pane]) return state;
  const { [pane]: _gone, ...wins } = state.wins;
  return { ...state, wins, order: state.order.filter((each) => each !== pane) };
}

/** Puts a window at a free box (a move or a resize), unsnapped. */
export function setRect(
  state: FloatState,
  pane: string,
  rect: Rect,
  desk: Size
): FloatState {
  const win = state.wins[pane];
  if (!win) return state;
  return withWin(state, {
    ...win,
    rect: constrain(rect, desk),
    restore: undefined,
    state: 'normal',
    before: undefined,
    snap: 'none',
  });
}

/** The free box a window has, or had before it was maximized or snapped. */
function freeRect(win: Win): Rect {
  if (win.state === 'normal' && win.snap === 'none') return win.rect;
  return win.restore ?? win.rect;
}

/** Fills the desk with a window and brings it to the front. */
export function maximize(
  state: FloatState,
  pane: string,
  desk: Size
): FloatState {
  const win = state.wins[pane];
  if (!win) return state;
  return raise(
    withWin(state, {
      ...win,
      rect: maximizedRect(desk),
      restore: freeRect(win),
      state: 'max',
      before: undefined,
      snap: 'none',
    }),
    pane
  );
}

/** Minimizes a window; it keeps its box and what it goes back to. */
export function minimize(state: FloatState, pane: string): FloatState {
  const win = state.wins[pane];
  if (!win || win.state === 'min') return state;
  return withWin(state, { ...win, state: 'min', before: win.state });
}

/**
 * Restores a window one step: a minimized one comes back as it was, in
 * front; a maximized or snapped one gets its free box again.
 */
export function restore(
  state: FloatState,
  pane: string,
  desk: Size
): FloatState {
  const win = state.wins[pane];
  if (!win) return state;
  if (win.state === 'min') {
    return raise(
      withWin(state, {
        ...win,
        state: win.before ?? 'normal',
        before: undefined,
      }),
      pane
    );
  }
  if (win.state === 'normal' && win.snap === 'none') return raise(state, pane);
  return raise(
    withWin(state, {
      ...win,
      rect: constrain(freeRect(win), desk),
      restore: undefined,
      state: 'normal',
      snap: 'none',
    }),
    pane
  );
}

/**
 * Shows a window the page or Macro asked for: a minimized one comes back as
 * it was (`restore`), any other one only comes to the front, so a maximized
 * or snapped window keeps its box.
 */
export function show(state: FloatState, pane: string, desk: Size): FloatState {
  return state.wins[pane]?.state === 'min'
    ? restore(state, pane, desk)
    : raise(state, pane);
}

/** Maximizes a window, or restores one that is maximized. */
export function toggleMaximize(
  state: FloatState,
  pane: string,
  desk: Size
): FloatState {
  return state.wins[pane]?.state === 'max'
    ? restore(state, pane, desk)
    : maximize(state, pane, desk);
}

/** Snaps a window to a zone (`max` maximizes) and brings it to the front. */
export function snap(
  state: FloatState,
  pane: string,
  zone: SnapZone,
  desk: Size
): FloatState {
  if (zone === 'max') return maximize(state, pane, desk);
  const win = state.wins[pane];
  if (!win) return state;
  return raise(
    withWin(state, {
      ...win,
      rect: snapRect(zone, desk),
      restore: freeRect(win),
      state: 'normal',
      before: undefined,
      snap: zone,
    }),
    pane
  );
}

/** Turns the overview on or off. */
export function setOverview(state: FloatState, on: boolean): FloatState {
  return state.overview === on ? state : { ...state, overview: on };
}

/** Puts every window away ("show desktop") or brings them back. */
export function setDesktop(state: FloatState, on: boolean): FloatState {
  if (state.desktop === on) return state;
  return { ...state, desktop: on, overview: on ? false : state.overview };
}

/**
 * Whether a window is put away: minimized, or every window during "show
 * desktop". The overview shows every window, minimized ones too.
 */
export function isParked(state: FloatState, pane: string): boolean {
  const win = state.wins[pane];
  if (!win || state.overview) return false;
  return win.state === 'min' || state.desktop;
}

/**
 * Where each window shows in the overview, minimized ones too, in
 * stacking order: its box fitted into its grid cell.
 */
export function overviewBoxes(
  state: FloatState,
  desk: Size
): Record<string, Rect> {
  const cells = overviewRects(state.order.length, desk);
  const boxes: Record<string, Rect> = {};
  state.order.forEach((pane, index) => {
    const win = state.wins[pane];
    const cell = cells[index];
    if (win && cell) boxes[pane] = overviewBox(win.rect, cell);
  });
  return boxes;
}

/**
 * Lays the shown windows out: `cascade` from the first box, `tile` over the
 * desk, `halves` (the two in front, the front one left), `max` (each
 * maximized). Minimized windows stay minimized.
 */
export function arrange(
  state: FloatState,
  mode: ArrangeMode,
  desk: Size
): FloatState {
  const shown = shownPanes(state);
  if (mode === 'max')
    return shown.reduce((next, pane) => maximize(next, pane, desk), state);
  if (mode === 'cascade') {
    const rects = cascadeRects(shown.length, desk);
    return shown.reduce((next, pane, index) => {
      const rect = rects[index];
      return rect ? setRect(next, pane, rect, desk) : next;
    }, state);
  }
  if (mode === 'halves') {
    const [second, first] = shown.slice(-2);
    if (!first) return state;
    if (!second) return maximize(state, first, desk);
    return snap(snap(state, second, 'right', desk), first, 'left', desk);
  }
  const rects = tileLayout(shown.length, desk);
  return shown.reduce((next, pane, index) => {
    const win = next.wins[pane];
    const rect = rects[index];
    if (!win || !rect) return next;
    return withWin(next, {
      ...win,
      rect,
      restore: freeRect(win),
      state: 'normal',
      before: undefined,
      snap: 'none',
    });
  }, state);
}

/** A window's box for a new desk size: zones and maximized boxes follow it. */
function fit(win: Win, desk: Size): Win {
  if (win.state === 'max' || win.before === 'max')
    return { ...win, rect: maximizedRect(desk) };
  if (win.snap !== 'none') return { ...win, rect: snapRect(win.snap, desk) };
  return { ...win, rect: constrain(win.rect, desk) };
}

/**
 * Follows Macro's panes and the desk: closed panes go, new ones are placed
 * in front (in pane order), and every window fits the desk again.
 */
export function reconcile(
  state: FloatState,
  panes: readonly string[],
  desk: Size
): FloatState {
  const open = new Set(panes);
  let next = state;
  for (const pane of state.order)
    if (!open.has(pane)) next = remove(next, pane);
  const wins: Record<string, Win> = {};
  for (const pane of next.order) {
    const win = next.wins[pane];
    if (win) wins[pane] = fit(win, desk);
  }
  next = { ...next, wins };
  for (const pane of panes)
    if (!next.wins[pane]) next = place(next, pane, desk);
  return next;
}

/** The part of the state undo and redo put back: boxes, states, stacking. */
export type Arrangement = Pick<FloatState, 'wins' | 'order'>;

/** Arrangements to go back to (`past`, oldest first) and forward to. */
export type FloatHistory = { past: Arrangement[]; future: Arrangement[] };

export const EMPTY_HISTORY: FloatHistory = { past: [], future: [] };

/** The most arrangements undo keeps. */
export const HISTORY_LIMIT = 50;

const arrangementOf = (state: FloatState): Arrangement => ({
  wins: state.wins,
  order: state.order,
});

/** Whether two states place every window alike (stacking aside). */
export function sameArrangement(a: Arrangement, b: Arrangement): boolean {
  const panes = Object.keys(a.wins);
  if (panes.length !== Object.keys(b.wins).length) return false;
  return panes.every(
    (pane) => JSON.stringify(a.wins[pane]) === JSON.stringify(b.wins[pane])
  );
}

/**
 * Remembers `before` for undo when the change to `after` moved, resized,
 * snapped, minimized or maximized a window; a new change drops the redos.
 */
export function record(
  history: FloatHistory,
  before: FloatState,
  after: FloatState
): FloatHistory {
  if (sameArrangement(before, after)) return history;
  return {
    past: [...history.past, arrangementOf(before)].slice(-HISTORY_LIMIT),
    future: [],
  };
}

/**
 * `saved` put back over `state`: windows still open take their saved box
 * and state, fitted to the desk; windows opened since keep theirs and stay
 * in front; closed ones are skipped.
 */
export function applyArrangement(
  state: FloatState,
  saved: Arrangement,
  desk: Size
): FloatState {
  const wins: Record<string, Win> = { ...state.wins };
  for (const pane of Object.keys(state.wins)) {
    const old = saved.wins[pane];
    if (old) wins[pane] = fit(old, desk);
  }
  const kept = saved.order.filter((pane) => state.wins[pane]);
  const added = state.order.filter((pane) => !saved.wins[pane]);
  return { ...state, wins, order: [...kept, ...added], desktop: false };
}

export type HistoryStep = { history: FloatHistory; state: FloatState };

/** Goes back one arrangement, or undefined when there is none. */
export function undo(
  history: FloatHistory,
  state: FloatState,
  desk: Size
): HistoryStep | undefined {
  const saved = history.past.at(-1);
  if (!saved) return undefined;
  return {
    history: {
      past: history.past.slice(0, -1),
      future: [...history.future, arrangementOf(state)],
    },
    state: applyArrangement(state, saved, desk),
  };
}

/** Goes forward one arrangement undone, or undefined when there is none. */
export function redo(
  history: FloatHistory,
  state: FloatState,
  desk: Size
): HistoryStep | undefined {
  const saved = history.future.at(-1);
  if (!saved) return undefined;
  return {
    history: {
      past: [...history.past, arrangementOf(state)].slice(-HISTORY_LIMIT),
      future: history.future.slice(0, -1),
    },
    state: applyArrangement(state, saved, desk),
  };
}

/** One window put back from a saved arrangement, its boxes as desk shares. */
export type SavedWin = {
  rect?: Fraction;
  restore?: Fraction;
  state: WinState;
  snap: SnapZone | 'none';
};

/**
 * A saved arrangement put back over Macro's panes: `saved[i]` is the window
 * of `panes[i]` (pane ids change with every load, pane order does not).
 * `order` stacks them, back to front, by index; panes it leaves out (and
 * panes past the saved ones) stay in front in pane order. A window without
 * a box is placed as a new window would be; a snapped or maximized one takes
 * its zone. Not an undo step: nothing was arranged by hand.
 */
export function restoreArrangement(
  state: FloatState,
  panes: readonly string[],
  saved: readonly SavedWin[],
  order: readonly number[] | undefined,
  desk: Size
): FloatState {
  const stack = [
    ...(order ?? []).filter((index, at, all) => all.indexOf(index) === at),
  ];
  for (let index = 0; index < panes.length; index += 1)
    if (!stack.includes(index)) stack.push(index);
  let next: FloatState = {
    ...state,
    wins: {},
    order: [],
    overview: false,
    desktop: false,
  };
  for (const index of stack) {
    const pane = panes[index];
    if (!pane) continue;
    const win = saved[index];
    const kept = state.wins[pane];
    if (!win) {
      next = kept
        ? { ...withWin(next, fit(kept, desk)), order: [...next.order, pane] }
        : place(next, pane, desk);
      continue;
    }
    const free = win.rect
      ? fromFraction(win.rect, desk)
      : placeRect(next, desk);
    const restoreBox = win.restore
      ? fromFraction(win.restore, desk)
      : undefined;
    const minimized = win.state === 'min';
    const narrowNew =
      !win.rect &&
      win.state === 'normal' &&
      win.snap === 'none' &&
      desk.width < OPEN_MAXIMIZED_BELOW;
    const shown: Win = {
      pane,
      rect: free,
      restore: restoreBox,
      state: narrowNew ? 'max' : win.state,
      before: minimized ? 'normal' : undefined,
      snap: win.snap,
    };
    if (win.snap !== 'none' || shown.state === 'max')
      shown.restore = restoreBox ?? free;
    next = {
      ...withWin(next, fit(shown, desk)),
      order: [...next.order, pane],
    };
  }
  return next;
}

/**
 * Window `win` as it was before `fitPolicy` changed it: its free box, or
 * the quarter or half it had, in its state before the fit. A window not
 * fitted comes back as it is. The page saves this, so a desk opened on a
 * tablet is saved as it is on a desktop.
 */
export function unfit(win: Win, desk: Size): Win {
  if (!win.fit) return win;
  const minimized = win.state === 'min';
  const free = constrain(freeRect(win), desk);
  const fitSnap = win.fitSnap;
  return {
    ...win,
    rect: fitSnap ? snapRect(fitSnap, desk) : free,
    restore: fitSnap ? free : undefined,
    state: minimized ? 'min' : 'normal',
    before: minimized ? 'normal' : undefined,
    snap: fitSnap ?? 'none',
    fit: undefined,
    fitSnap: undefined,
  };
}

/** Window `win` as the page's width lets it be (see `fitPolicy`). */
function fitWin(win: Win, policy: DragPolicy, desk: Size): Win {
  const minimized = win.state === 'min';
  const shown = minimized ? (win.before ?? 'normal') : win.state;
  if (policy === 'free') return unfit(win, desk);
  if (shown === 'max') return win;
  if (policy === 'halves' && (win.snap === 'left' || win.snap === 'right'))
    return win;
  const fitSnap = win.fitSnap ?? (win.snap === 'none' ? undefined : win.snap);
  if (policy === 'halves' && win.snap !== 'none') {
    const side = win.snap === 'tl' || win.snap === 'bl' ? 'left' : 'right';
    return {
      ...win,
      rect: snapRect(side, desk),
      restore: freeRect(win),
      snap: side,
      fit: true,
      fitSnap,
    };
  }
  return {
    ...win,
    rect: maximizedRect(desk),
    restore: freeRect(win),
    state: minimized ? 'min' : 'max',
    before: minimized ? 'max' : undefined,
    snap: 'none',
    fit: true,
    fitSnap,
  };
}

/**
 * The windows as the page's width lets them be (`dragPolicy`): free on a
 * desktop; on a wide tablet (`halves`) each window fills the desk or takes
 * a half (a quarter becomes its side's half); on a narrower one (`none`)
 * every window fills the desk. A window it changes keeps its free box (and
 * its quarter, `fitSnap`) and is marked `fit`, so it comes back as it was
 * when the page is wide again (`unfit`).
 * The stacking order never changes, and nothing changed returns `state`.
 */
export function fitPolicy(
  state: FloatState,
  policy: DragPolicy,
  desk: Size
): FloatState {
  if (desk.width <= 0 || desk.height <= 0) return state;
  let next = state;
  for (const pane of state.order) {
    const win = next.wins[pane];
    if (!win) continue;
    const fitted = fitWin(win, policy, desk);
    if (fitted !== win) next = withWin(next, fitted);
  }
  return next;
}
