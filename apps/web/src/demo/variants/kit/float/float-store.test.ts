import { describe, expect, it } from 'vitest';
import {
  applyArrangement,
  arrange,
  EMPTY_FLOAT,
  EMPTY_HISTORY,
  type FloatState,
  fitPolicy,
  frontPane,
  HISTORY_LIMIT,
  isParked,
  magnetBoxes,
  maximize,
  minimize,
  overviewBoxes,
  place,
  placement,
  raise,
  reconcile,
  record,
  redo,
  restore,
  restoreArrangement,
  setDesktop,
  setOverview,
  setRect,
  show,
  shownBoxes,
  shownPanes,
  snap,
  snappedPeers,
  toggleMaximize,
  undo,
  unfit,
} from './float-store';
import {
  firstRect,
  fromFraction,
  MIN_HEIGHT,
  MIN_WIDTH,
  maximizedRect,
  OPEN_MAXIMIZED_BELOW,
  type Rect,
  snapRect,
} from './geometry';
import { cascadeRects, TITLE_COVER_MAX, titleCovered } from './placement';

const DESK = { width: 1600, height: 900 };

const three = (): FloatState => reconcile(EMPTY_FLOAT, ['a', 'b', 'c'], DESK);

describe('place and reconcile', () => {
  it('places new panes in front, cascading from the window in front', () => {
    const state = three();
    expect(state.order).toEqual(['a', 'b', 'c']);
    expect(state.wins.a?.rect).toEqual(firstRect(DESK));
    const [, second, third] = cascadeRects(3, DESK);
    expect(state.wins.b?.rect).toEqual(second);
    expect(state.wins.c?.rect).toEqual(third);
  });

  it('opens free windows on a laptop desk: the stage, not the page, decides', () => {
    // A 1440 px page less a 236 px rail leaves a 1204 px desk.
    const laptop = { width: 1440 - 236, height: 800 };
    expect(laptop.width).toBeGreaterThanOrEqual(OPEN_MAXIMIZED_BELOW);
    expect(place(EMPTY_FLOAT, 'a', laptop).wins.a?.state).toBe('normal');
    expect(reconcile(EMPTY_FLOAT, ['a', 'b'], laptop).wins.b?.state).toBe(
      'normal'
    );
    // The same page at 1280 px leaves 1044 px, which still opens maximized.
    const small = { width: 1280 - 236, height: 800 };
    expect(place(EMPTY_FLOAT, 'a', small).wins.a?.state).toBe('max');
    const edge = (width: number) =>
      place(EMPTY_FLOAT, 'a', { width, height: 800 }).wins.a?.state;
    expect(edge(OPEN_MAXIMIZED_BELOW - 1)).toBe('max');
    expect(edge(OPEN_MAXIMIZED_BELOW)).toBe('normal');
  });

  it('opens new windows maximized on a narrow desk, keeping a free box', () => {
    const narrow = { width: OPEN_MAXIMIZED_BELOW - 100, height: 800 };
    const state = place(EMPTY_FLOAT, 'a', narrow);
    expect(state.wins.a?.state).toBe('max');
    expect(state.wins.a?.rect).toEqual(maximizedRect(narrow));
    expect(state.wins.a?.restore).toEqual(firstRect(narrow));
  });

  it('never stacks a new window exactly on another one, nine windows deep', () => {
    // The cascade used to wrap back onto the first window's box from the
    // fourth window on, hiding its title bar completely.
    const panes = Array.from({ length: 9 }, (_, index) => `w${index}`);
    const state = reconcile(EMPTY_FLOAT, panes, DESK);
    const boxes = panes.map((pane) => state.wins[pane]!.rect);
    expect(new Set(boxes.map((box) => JSON.stringify(box))).size).toBe(9);
    boxes.forEach((box, index) => {
      for (const front of boxes.slice(index + 1))
        expect(titleCovered(front, box)).toBeLessThanOrEqual(TITLE_COVER_MAX);
      expect(box.left + box.width).toBeLessThanOrEqual(DESK.width);
      expect(box.top + box.height).toBeLessThanOrEqual(DESK.height);
      expect(box.width).toBeGreaterThanOrEqual(MIN_WIDTH);
      expect(box.height).toBeGreaterThanOrEqual(MIN_HEIGHT);
    });
  });

  it('puts a new window into the free half beside a snapped one', () => {
    const snapped = snap(place(EMPTY_FLOAT, 'a', DESK), 'a', 'left', DESK);
    const state = place(snapped, 'b', DESK);
    expect(state.wins.b?.snap).toBe('right');
    expect(state.wins.b?.rect).toEqual(snapRect('right', DESK));
    expect(state.wins.b?.state).toBe('normal');
    // Its free box is where a window opens that is not snapped.
    expect(state.wins.b?.restore).toEqual(placement(snapped, DESK).rect);
    expect(frontPane(state)).toBe('b');
    // No half is left for the third: it steps on from the first free box.
    const third = place(state, 'c', DESK);
    expect(third.wins.c?.snap).toBe('none');
  });

  it('opens beside a snapped window even on a narrow desk, else maximized', () => {
    const narrow = { width: OPEN_MAXIMIZED_BELOW - 100, height: 800 };
    const snapped = snap(place(EMPTY_FLOAT, 'a', narrow), 'a', 'right', narrow);
    const state = place(snapped, 'b', narrow);
    expect(state.wins.b?.snap).toBe('left');
    expect(state.wins.b?.state).toBe('normal');
    const lone = place(EMPTY_FLOAT, 'c', narrow);
    expect(lone.wins.c?.state).toBe('max');
  });

  it('does not take a zone a free window covers, or one a minimized window held', () => {
    const snapped = snap(place(EMPTY_FLOAT, 'a', DESK), 'a', 'left', DESK);
    const covered = setRect(
      place(snapped, 'b', DESK),
      'b',
      { left: 900, top: 100, width: 600, height: 500 },
      DESK
    );
    expect(placement(covered, DESK).zone).toBeUndefined();
    const away = minimize(covered, 'b');
    expect(placement(away, DESK).zone).toBe('right');
  });

  it('drops closed panes and adds new ones, keeping the others where they are', () => {
    const moved = setRect(
      three(),
      'b',
      { left: 40, top: 40, width: 600, height: 400 },
      DESK
    );
    const next = reconcile(moved, ['b', 'c', 'd'], DESK);
    expect(next.order).toEqual(['b', 'c', 'd']);
    expect(next.wins.a).toBeUndefined();
    expect(next.wins.b?.rect).toEqual({
      left: 40,
      top: 40,
      width: 600,
      height: 400,
    });
    expect(next.wins.d).toBeDefined();
  });

  it('fits windows to a smaller desk; zones and maximized windows follow it', () => {
    let state = snap(three(), 'a', 'left', DESK);
    state = maximize(state, 'b', DESK);
    const small = { width: 1000, height: 700 };
    const next = reconcile(state, ['a', 'b', 'c'], small);
    expect(next.wins.a?.rect).toEqual(snapRect('left', small));
    expect(next.wins.b?.rect).toEqual(maximizedRect(small));
    const c = next.wins.c?.rect;
    expect(c && c.width <= small.width).toBe(true);
  });
});

describe('what a dragged window lines up with', () => {
  it('lists the shown windows, leaving out one and the minimized ones', () => {
    const state = minimize(three(), 'b');
    expect(shownBoxes(state)).toEqual([state.wins.a!.rect, state.wins.c!.rect]);
    expect(shownBoxes(state, 'a')).toEqual([state.wins.c!.rect]);
  });

  it('gives magnets free and snapped windows, not a maximized one', () => {
    let state = maximize(three(), 'b', DESK);
    state = snap(state, 'c', 'right', DESK);
    expect(magnetBoxes(state, 'a')).toEqual([state.wins.c!.rect]);
    expect(magnetBoxes(state, 'c')).toEqual([state.wins.a!.rect]);
  });

  it('lists the snapped windows with their zones', () => {
    let state = snap(three(), 'a', 'left', DESK);
    state = snap(state, 'b', 'br', DESK);
    expect(snappedPeers(state, 'c')).toEqual([
      { snap: 'left', rect: snapRect('left', DESK) },
      { snap: 'br', rect: snapRect('br', DESK) },
    ]);
    expect(snappedPeers(state, 'a')).toEqual([
      { snap: 'br', rect: snapRect('br', DESK) },
    ]);
    expect(snappedPeers(minimize(state, 'a'), 'c')).toHaveLength(1);
  });
});

describe('stacking', () => {
  it('raises a window to the front', () => {
    const state = raise(three(), 'a');
    expect(state.order).toEqual(['b', 'c', 'a']);
    expect(frontPane(state)).toBe('a');
    expect(raise(state, 'a')).toBe(state);
    expect(raise(state, 'missing')).toBe(state);
  });
});

describe('minimize, maximize, restore', () => {
  it('minimizes and restores a window as it was, in front', () => {
    let state = maximize(three(), 'a', DESK);
    state = minimize(state, 'a');
    expect(state.wins.a?.state).toBe('min');
    expect(shownPanes(state)).toEqual(['b', 'c']);
    expect(frontPane(state)).toBe('c');
    state = restore(state, 'a', DESK);
    expect(state.wins.a?.state).toBe('max');
    expect(frontPane(state)).toBe('a');
  });

  it('keeps the free box through maximize and gives it back', () => {
    const before = three().wins.b?.rect;
    let state = maximize(three(), 'b', DESK);
    expect(state.wins.b?.rect).toEqual(maximizedRect(DESK));
    expect(state.wins.b?.restore).toEqual(before);
    state = toggleMaximize(state, 'b', DESK);
    expect(state.wins.b?.state).toBe('normal');
    expect(state.wins.b?.rect).toEqual(before);
    expect(state.wins.b?.restore).toBeUndefined();
  });

  it('snaps, then restores the free box', () => {
    const before = three().wins.a?.rect;
    let state = snap(three(), 'a', 'tr', DESK);
    expect(state.wins.a?.snap).toBe('tr');
    expect(state.wins.a?.rect).toEqual(snapRect('tr', DESK));
    expect(frontPane(state)).toBe('a');
    state = snap(state, 'a', 'left', DESK);
    expect(state.wins.a?.restore).toEqual(before);
    state = restore(state, 'a', DESK);
    expect(state.wins.a?.snap).toBe('none');
    expect(state.wins.a?.rect).toEqual(before);
  });

  it('snapping to max maximizes', () => {
    expect(snap(three(), 'c', 'max', DESK).wins.c?.state).toBe('max');
  });
});

describe('arrange', () => {
  it('tiles the shown windows and leaves minimized ones alone', () => {
    const state = arrange(minimize(three(), 'b'), 'tile', DESK);
    expect(state.wins.a?.rect).toEqual(snapRect('left', DESK));
    expect(state.wins.c?.rect).toEqual(snapRect('right', DESK));
    expect(state.wins.b?.state).toBe('min');
  });

  it('puts the two front windows side by side, the front one left', () => {
    const state = arrange(three(), 'halves', DESK);
    expect(state.wins.c?.snap).toBe('left');
    expect(state.wins.b?.snap).toBe('right');
    expect(frontPane(state)).toBe('c');
  });

  it('cascades many windows without stacking any exactly on another', () => {
    const panes = Array.from({ length: 8 }, (_, index) => `w${index}`);
    const base = reconcile(EMPTY_FLOAT, panes, DESK);
    const cascaded = arrange(base, 'cascade', DESK);
    const boxes = panes.map((pane) => cascaded.wins[pane]!.rect);
    expect(boxes[0]).toEqual(firstRect(DESK));
    expect(new Set(boxes.map((box) => JSON.stringify(box))).size).toBe(8);
    boxes.forEach((box, index) => {
      for (const front of boxes.slice(index + 1))
        expect(titleCovered(front, box)).toBeLessThanOrEqual(TITLE_COVER_MAX);
    });
  });

  it('tiles more windows than the desk holds as a cascade, never below the minimum size', () => {
    const panes = Array.from({ length: 9 }, (_, index) => `w${index}`);
    const tiled = arrange(reconcile(EMPTY_FLOAT, panes, DESK), 'tile', DESK);
    for (const pane of panes) {
      const box = tiled.wins[pane]!.rect;
      expect(box.width).toBeGreaterThanOrEqual(MIN_WIDTH);
      expect(box.height).toBeGreaterThanOrEqual(MIN_HEIGHT);
    }
    const wide = { width: 1684, height: 1080 };
    const grid = arrange(reconcile(EMPTY_FLOAT, panes, wide), 'tile', wide);
    const cells: Rect[] = panes.map((pane) => grid.wins[pane]!.rect);
    expect(new Set(cells.map((cell) => Math.round(cell.left))).size).toBe(3);
  });

  it('cascades from the first box and maximizes all', () => {
    const cascaded = arrange(three(), 'cascade', DESK);
    expect(cascaded.wins.a?.rect).toEqual(firstRect(DESK));
    const max = arrange(three(), 'max', DESK);
    expect(
      ['a', 'b', 'c'].every((pane) => max.wins[pane]?.state === 'max')
    ).toBe(true);
  });
});

describe('show', () => {
  it('brings a maximized window to the front and keeps it maximized', () => {
    const state = maximize(three(), 'a', DESK);
    const front = raise(state, 'c');
    const next = show(front, 'a', DESK);
    expect(next.order.at(-1)).toBe('a');
    expect(next.wins.a?.state).toBe('max');
    expect(next.wins.a?.rect).toEqual(maximizedRect(DESK));
  });

  it('keeps a snapped window in its zone', () => {
    const state = raise(snap(three(), 'a', 'left', DESK), 'c');
    const next = show(state, 'a', DESK);
    expect(next.order.at(-1)).toBe('a');
    expect(next.wins.a?.snap).toBe('left');
    expect(next.wins.a?.rect).toEqual(snapRect('left', DESK));
  });

  it('restores a minimized window as it was', () => {
    const state = minimize(maximize(three(), 'b', DESK), 'b');
    const next = show(state, 'b', DESK);
    expect(next.wins.b?.state).toBe('max');
    expect(frontPane(next)).toBe('b');
  });

  it('keeps windows opened maximized on a narrow desk maximized', () => {
    const narrow = { width: 1000, height: 700 };
    const state = reconcile(EMPTY_FLOAT, ['a', 'b'], narrow);
    expect(show(state, 'a', narrow).wins.a?.state).toBe('max');
  });
});

describe('show desktop and parking', () => {
  it('puts every window away and brings them back as they were', () => {
    const state = minimize(three(), 'a');
    const away = setDesktop(state, true);
    expect(away.order.map((pane) => isParked(away, pane))).toEqual([
      true,
      true,
      true,
    ]);
    const back = setDesktop(away, false);
    expect(isParked(back, 'a')).toBe(true);
    expect(isParked(back, 'b')).toBe(false);
  });

  it('ends "show desktop" when a window comes forward or opens', () => {
    const away = setDesktop(three(), true);
    expect(raise(away, 'c').desktop).toBe(false);
    expect(raise(away, 'a').desktop).toBe(false);
    expect(reconcile(away, ['a', 'b', 'c', 'd'], DESK).desktop).toBe(false);
  });

  it('shows minimized windows in the overview, in stacking order', () => {
    const state = setOverview(minimize(three(), 'b'), true);
    expect(isParked(state, 'b')).toBe(false);
    const boxes = overviewBoxes(state, DESK);
    expect(Object.keys(boxes)).toEqual(['a', 'b', 'c']);
    expect(boxes.a!.left).toBeLessThan(boxes.b!.left);
    // Each box keeps its window's proportions.
    const win = state.wins.b!.rect;
    expect(boxes.b!.width / boxes.b!.height).toBeCloseTo(
      win.width / win.height
    );
  });

  it('leaves the overview for "show desktop"', () => {
    const state = setDesktop(setOverview(three(), true), true);
    expect(state.overview).toBe(false);
  });
});

describe('undo and redo', () => {
  it('records changes that move windows, not a raise alone', () => {
    const before = three();
    expect(record(EMPTY_HISTORY, before, raise(before, 'a'))).toBe(
      EMPTY_HISTORY
    );
    const moved = snap(before, 'a', 'left', DESK);
    expect(record(EMPTY_HISTORY, before, moved).past).toHaveLength(1);
  });

  it('steps back and forward through arrangements', () => {
    const start = three();
    const snapped = snap(start, 'a', 'left', DESK);
    const maxed = maximize(snapped, 'b', DESK);
    let history = record(EMPTY_HISTORY, start, snapped);
    history = record(history, snapped, maxed);
    const back = undo(history, maxed, DESK)!;
    expect(back.state.wins.b?.state).toBe('normal');
    expect(back.state.wins.a?.snap).toBe('left');
    const first = undo(back.history, back.state, DESK)!;
    expect(first.state.wins.a?.snap).toBe('none');
    expect(undo(first.history, first.state, DESK)).toBeUndefined();
    const again = redo(first.history, first.state, DESK)!;
    expect(again.state.wins.a?.snap).toBe('left');
    expect(again.history.future).toHaveLength(1);
  });

  it('drops redos on a new change and keeps a bounded past', () => {
    let state = three();
    let history = EMPTY_HISTORY;
    for (let step = 0; step < HISTORY_LIMIT + 5; step += 1) {
      const next = setRect(
        state,
        'a',
        { left: step, top: 10, width: 600, height: 400 },
        DESK
      );
      history = record(history, state, next);
      state = next;
    }
    expect(history.past).toHaveLength(HISTORY_LIMIT);
    const back = undo(history, state, DESK)!;
    const fresh = record(back.history, back.state, minimize(back.state, 'c'));
    expect(fresh.future).toEqual([]);
  });

  it('puts back only windows still open, keeping new ones in front', () => {
    const saved = snap(three(), 'a', 'left', DESK);
    const now = reconcile(saved, ['b', 'c', 'd'], DESK);
    const next = applyArrangement(
      now,
      { wins: three().wins, order: three().order },
      DESK
    );
    expect(Object.keys(next.wins).sort()).toEqual(['b', 'c', 'd']);
    expect(next.order).toEqual(['b', 'c', 'd']);
    expect(next.wins.d).toEqual(now.wins.d);
  });
});

describe('restoreArrangement', () => {
  const SHARE = { left: 0.1, top: 0.1, width: 0.4, height: 0.5 };

  it('puts saved windows back by pane order and stacks them by index', () => {
    const state = restoreArrangement(
      three(),
      ['a', 'b', 'c'],
      [
        { rect: SHARE, state: 'normal', snap: 'none' },
        { rect: SHARE, state: 'min', snap: 'none' },
        { state: 'normal', snap: 'right' },
      ],
      [2, 0],
      DESK
    );
    expect(state.order).toEqual(['c', 'a', 'b']);
    expect(state.wins.a?.rect).toEqual(fromFraction(SHARE, DESK));
    expect(state.wins.b?.state).toBe('min');
    expect(state.wins.b?.before).toBe('normal');
    expect(state.wins.c?.rect).toEqual(snapRect('right', DESK));
    expect(state.wins.c?.snap).toBe('right');
    expect(frontPane(state)).toBe('a');
  });

  it('places a window without a box, maximized on a narrow desk', () => {
    const wide = restoreArrangement(
      EMPTY_FLOAT,
      ['a'],
      [{ state: 'normal', snap: 'none' }],
      undefined,
      DESK
    );
    expect(wide.wins.a?.rect).toEqual(firstRect(DESK));
    expect(wide.wins.a?.state).toBe('normal');
    const narrowDesk = { width: OPEN_MAXIMIZED_BELOW - 100, height: 800 };
    const narrow = restoreArrangement(
      EMPTY_FLOAT,
      ['a'],
      [{ state: 'normal', snap: 'none' }],
      undefined,
      narrowDesk
    );
    expect(narrow.wins.a?.state).toBe('max');
    expect(narrow.wins.a?.rect).toEqual(maximizedRect(narrowDesk));
  });

  it('keeps panes past the saved ones in front and ends show desktop', () => {
    const before = setDesktop(three(), true);
    const state = restoreArrangement(
      before,
      ['a', 'b', 'c'],
      [{ rect: SHARE, state: 'max', snap: 'none' }],
      undefined,
      DESK
    );
    expect(state.order).toEqual(['a', 'b', 'c']);
    expect(state.desktop).toBe(false);
    expect(state.wins.a?.rect).toEqual(maximizedRect(DESK));
    expect(state.wins.a?.restore).toEqual(fromFraction(SHARE, DESK));
    expect(state.wins.b?.rect).toEqual(before.wins.b?.rect);
  });
});

describe('fitPolicy', () => {
  const TABLET = { width: 1100, height: 800 };

  it('fills the desk with every window below the halves width, in place', () => {
    const state = snap(minimize(three(), 'a'), 'b', 'left', TABLET);
    const fitted = fitPolicy(state, 'none', TABLET);
    expect(fitted.order).toEqual(state.order);
    expect(fitted.wins.b).toMatchObject({
      state: 'max',
      snap: 'none',
      fit: true,
      rect: maximizedRect(TABLET),
    });
    // A minimized window comes back filling the desk.
    expect(fitted.wins.a).toMatchObject({ state: 'min', before: 'max' });
    expect(fitPolicy(fitted, 'none', TABLET)).toBe(fitted);
  });

  it("keeps halves on a wide tablet and makes a quarter its side's half", () => {
    const state = snap(snap(three(), 'a', 'left', TABLET), 'b', 'br', TABLET);
    const fitted = fitPolicy(state, 'halves', TABLET);
    expect(fitted.wins.a).toBe(state.wins.a);
    expect(fitted.wins.b).toMatchObject({
      snap: 'right',
      rect: snapRect('right', TABLET),
    });
    expect(fitted.wins.c?.state).toBe('max');
  });

  it('gives fitted windows their free box back on a wide page, and only them', () => {
    const free = three();
    const wide = maximize(free, 'c', DESK);
    const fitted = fitPolicy(wide, 'none', TABLET);
    const back = fitPolicy(fitted, 'free', DESK);
    expect(back.wins.a).toMatchObject({
      state: 'normal',
      rect: free.wins.a?.rect,
      fit: undefined,
    });
    // Maximized by hand before: it stays maximized.
    expect(back.wins.c?.state).toBe('max');
    expect(fitPolicy(free, 'free', DESK)).toBe(free);
  });

  it('gives a quarter back from a half or from filling the desk', () => {
    const quarter = snap(three(), 'b', 'br', DESK);
    for (const policy of ['halves', 'none'] as const) {
      const fitted = fitPolicy(quarter, policy, TABLET);
      expect(fitted.wins.b?.fitSnap).toBe('br');
      const back = fitPolicy(fitted, 'free', DESK);
      expect(back.wins.b).toMatchObject({
        snap: 'br',
        state: 'normal',
        rect: snapRect('br', DESK),
        restore: quarter.wins.b?.restore,
      });
    }
    // From a half to filling the desk, the quarter is still remembered.
    const both = fitPolicy(
      fitPolicy(quarter, 'halves', TABLET),
      'none',
      TABLET
    );
    expect(fitPolicy(both, 'free', DESK).wins.b?.snap).toBe('br');
  });

  it('reads a fitted window as it was before the fit, for saving', () => {
    // Arranged on a desktop, then the page narrows to a tablet.
    const quarter = reconcile(
      snap(three(), 'b', 'tl', DESK),
      ['a', 'b', 'c'],
      TABLET
    );
    const fitted = fitPolicy(quarter, 'none', TABLET);
    expect(unfit(fitted.wins.a!, TABLET)).toMatchObject({
      state: 'normal',
      snap: 'none',
      rect: quarter.wins.a?.rect,
    });
    expect(unfit(fitted.wins.b!, TABLET)).toMatchObject({
      state: 'normal',
      snap: 'tl',
      rect: snapRect('tl', TABLET),
    });
    expect(unfit(quarter.wins.a!, TABLET)).toBe(quarter.wins.a);
  });
});
