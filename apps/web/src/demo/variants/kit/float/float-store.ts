/**
 * The arrangement of a kit's floating windows: each window's box, its state
 * and the stacking order, keyed by Macro's pane id. Pure functions from one
 * arrangement to the next, so `floating-splits.tsx` keeps them in a store
 * and the tests need no DOM. Which windows exist is Macro's (its split
 * manager); `reconcile` follows it.
 */
import {
  cascade,
  constrain,
  firstRect,
  maximizedRect,
  OPEN_MAXIMIZED_BELOW,
  type Rect,
  type Size,
  type SnapZone,
  snapRect,
  tileRects,
} from './geometry';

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
};

export type FloatState = {
  wins: Record<string, Win>;
  /** Back to front. */
  order: string[];
  overview: boolean;
};

/** How `arrange` lays the shown windows out. */
export type ArrangeMode = 'cascade' | 'tile' | 'halves' | 'max';

export const EMPTY_FLOAT: FloatState = { wins: {}, order: [], overview: false };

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

/** Where a new window goes: the first box, or a step on from the front one. */
export function placeRect(state: FloatState, desk: Size): Rect {
  const front = frontPane(state);
  const win = front ? state.wins[front] : undefined;
  if (!win) return firstRect(desk);
  const from =
    win.state === 'normal' && win.snap === 'none'
      ? win.rect
      : (win.restore ?? firstRect(desk));
  return cascade(from, desk);
}

/**
 * Adds a window in front. Below `OPEN_MAXIMIZED_BELOW` of desk width it
 * opens maximized, keeping its free box for later.
 */
export function place(state: FloatState, pane: string, desk: Size): FloatState {
  if (state.wins[pane]) return raise(state, pane);
  const rect = placeRect(state, desk);
  const narrow = desk.width < OPEN_MAXIMIZED_BELOW;
  const win: Win = narrow
    ? {
        pane,
        rect: maximizedRect(desk),
        restore: rect,
        state: 'max',
        snap: 'none',
      }
    : { pane, rect, state: 'normal', snap: 'none' };
  const next = withWin(state, win);
  return { ...next, order: [...next.order, pane] };
}

/** Moves a window to the front; a minimized one stays minimized. */
export function raise(state: FloatState, pane: string): FloatState {
  if (!state.wins[pane] || state.order.at(-1) === pane) return state;
  return {
    ...state,
    order: [...state.order.filter((each) => each !== pane), pane],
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
    let rect = firstRect(desk);
    return shown.reduce((next, pane, index) => {
      if (index > 0) rect = cascade(rect, desk);
      return setRect(next, pane, rect, desk);
    }, state);
  }
  if (mode === 'halves') {
    const [second, first] = shown.slice(-2);
    if (!first) return state;
    if (!second) return maximize(state, first, desk);
    return snap(snap(state, second, 'right', desk), first, 'left', desk);
  }
  const rects = tileRects(shown.length, desk);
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
