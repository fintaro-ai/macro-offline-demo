import { describe, expect, it } from 'vitest';
import {
  arrange,
  EMPTY_FLOAT,
  type FloatState,
  frontPane,
  maximize,
  minimize,
  place,
  raise,
  reconcile,
  restore,
  setRect,
  show,
  shownPanes,
  snap,
  toggleMaximize,
} from './float-store';
import { cascade, firstRect, maximizedRect, snapRect } from './geometry';

const DESK = { width: 1600, height: 900 };

const three = (): FloatState => reconcile(EMPTY_FLOAT, ['a', 'b', 'c'], DESK);

describe('place and reconcile', () => {
  it('places new panes in front, cascading from the window in front', () => {
    const state = three();
    expect(state.order).toEqual(['a', 'b', 'c']);
    expect(state.wins.a?.rect).toEqual(firstRect(DESK));
    expect(state.wins.b?.rect).toEqual(cascade(firstRect(DESK), DESK));
    expect(state.wins.c?.rect).toEqual(
      cascade(cascade(firstRect(DESK), DESK), DESK)
    );
  });

  it('opens new windows maximized on a narrow desk, keeping a free box', () => {
    const narrow = { width: 1100, height: 800 };
    const state = place(EMPTY_FLOAT, 'a', narrow);
    expect(state.wins.a?.state).toBe('max');
    expect(state.wins.a?.rect).toEqual(maximizedRect(narrow));
    expect(state.wins.a?.restore).toEqual(firstRect(narrow));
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
