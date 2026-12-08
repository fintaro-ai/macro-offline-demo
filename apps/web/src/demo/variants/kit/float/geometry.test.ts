import { describe, expect, it } from 'vitest';
import {
  awayOffset,
  CASCADE_STEP,
  cascade,
  constrain,
  DESK_INSET,
  dragPolicy,
  dragZoneAt,
  firstRect,
  fitBox,
  fromFraction,
  MIN_HEIGHT,
  MIN_WIDTH,
  maximizedRect,
  moveRect,
  OVERVIEW_CAPTION,
  overviewBox,
  overviewRects,
  type Rect,
  resizeRect,
  SNAP_CORNER,
  SNAP_EDGE,
  SNAP_GAP,
  snapRect,
  snapZoneAt,
  TITLE_HEIGHT,
  TITLE_KEEP,
  tileColumns,
  tileRects,
  toFraction,
  unsnapRect,
} from './geometry';

const DESK = { width: 1600, height: 900 };

describe('constrain', () => {
  it('keeps the minimum size and the desk as the maximum', () => {
    expect(
      constrain({ left: 10, top: 10, width: 100, height: 50 }, DESK)
    ).toEqual({ left: 10, top: 10, width: MIN_WIDTH, height: MIN_HEIGHT });
    const huge = constrain(
      { left: 0, top: 0, width: 5000, height: 5000 },
      DESK
    );
    expect(huge.width).toBe(DESK.width);
    expect(huge.height).toBe(DESK.height);
  });

  it('takes a desk smaller than the minimum as the minimum', () => {
    const small = { width: 300, height: 200 };
    const rect = constrain({ left: 0, top: 0, width: 100, height: 100 }, small);
    expect(rect.width).toBe(300);
    expect(rect.height).toBe(200);
  });

  it('keeps the title bar reachable', () => {
    const left = constrain(
      { left: -2000, top: -50, width: 600, height: 400 },
      DESK
    );
    expect(left.left).toBe(TITLE_KEEP - 600);
    expect(left.top).toBe(0);
    const right = constrain(
      { left: 5000, top: 5000, width: 600, height: 400 },
      DESK
    );
    expect(right.left).toBe(DESK.width - TITLE_KEEP);
    expect(right.top).toBe(DESK.height - TITLE_HEIGHT);
  });
});

describe('fractions', () => {
  it('round-trips a box through shares of the desk', () => {
    const rect: Rect = { left: 160, top: 90, width: 800, height: 450 };
    const fraction = toFraction(rect, DESK);
    expect(fraction).toEqual({ left: 0.1, top: 0.1, width: 0.5, height: 0.5 });
    expect(fromFraction(fraction, DESK)).toEqual(rect);
    expect(fromFraction(fraction, { width: 3200, height: 1800 })).toEqual({
      left: 320,
      top: 180,
      width: 1600,
      height: 900,
    });
  });
});

describe('placing', () => {
  it('centres the first window at 72 % wide and 84 % high, within 760…1280', () => {
    const first = firstRect(DESK);
    expect(first.width).toBeCloseTo(1152);
    expect(first.height).toBeCloseTo(756);
    expect(first.left).toBeCloseTo((DESK.width - first.width) / 2);
    expect(firstRect({ width: 2400, height: 1200 }).width).toBe(1280);
    expect(firstRect({ width: 900, height: 700 }).width).toBe(760);
    expect(firstRect({ width: 700, height: 600 }).width).toBe(
      700 - 2 * DESK_INSET
    );
  });

  it('cascades by one step and wraps back to the start', () => {
    const first = firstRect(DESK);
    const second = cascade(first, DESK);
    expect(second.left).toBe(first.left + CASCADE_STEP);
    expect(second.top).toBe(first.top + CASCADE_STEP);
    let rect = first;
    for (let step = 0; step < 20; step += 1) rect = cascade(rect, DESK);
    expect(rect.left + rect.width).toBeLessThanOrEqual(DESK.width);
    expect(rect.top + rect.height).toBeLessThanOrEqual(DESK.height);
    const wrapped = cascade(
      { ...first, left: DESK.width - first.width, top: 60 },
      DESK
    );
    expect(wrapped.left).toBe(first.left);
    expect(wrapped.top).toBe(first.top);
  });
});

describe('snapping', () => {
  it('finds corners first, then the top and the sides', () => {
    expect(snapZoneAt({ x: 10, y: 10 }, DESK)).toBe('tl');
    expect(snapZoneAt({ x: 1590, y: 20 }, DESK)).toBe('tr');
    expect(snapZoneAt({ x: 20, y: 890 }, DESK)).toBe('bl');
    expect(snapZoneAt({ x: 1580, y: 880 }, DESK)).toBe('br');
    expect(snapZoneAt({ x: 800, y: 4 }, DESK)).toBe('max');
    expect(snapZoneAt({ x: 4, y: 400 }, DESK)).toBe('left');
    expect(snapZoneAt({ x: 1596, y: 400 }, DESK)).toBe('right');
    expect(snapZoneAt({ x: 800, y: 400 }, DESK)).toBeUndefined();
    expect(snapZoneAt({ x: 30, y: 400 }, DESK)).toBeUndefined();
  });

  it('takes a pointer a little further from the edge than before', () => {
    expect(SNAP_EDGE).toBe(24);
    expect(SNAP_CORNER).toBe(64);
    expect(snapZoneAt({ x: SNAP_EDGE, y: 400 }, DESK)).toBe('left');
    expect(snapZoneAt({ x: SNAP_EDGE + 1, y: 400 }, DESK)).toBeUndefined();
    expect(snapZoneAt({ x: 800, y: SNAP_EDGE }, DESK)).toBe('max');
    expect(snapZoneAt({ x: DESK.width - SNAP_EDGE, y: 400 }, DESK)).toBe(
      'right'
    );
    expect(snapZoneAt({ x: SNAP_CORNER, y: SNAP_CORNER }, DESK)).toBe('tl');
    expect(
      snapZoneAt({ x: SNAP_CORNER + 1, y: SNAP_CORNER + 1 }, DESK)
    ).toBeUndefined();
    expect(snapZoneAt({ x: DESK.width - 50, y: DESK.height - 50 }, DESK)).toBe(
      'br'
    );
  });

  it('gives halves and quarters with the inset and the gap', () => {
    const room = maximizedRect(DESK);
    expect(snapRect('max', DESK)).toEqual(room);
    const left = snapRect('left', DESK);
    const right = snapRect('right', DESK);
    expect(left.left).toBe(DESK_INSET);
    expect(right.left - (left.left + left.width)).toBeCloseTo(SNAP_GAP);
    expect(right.left + right.width).toBeCloseTo(DESK.width - DESK_INSET);
    const br = snapRect('br', DESK);
    expect(br.top + br.height).toBeCloseTo(DESK.height - DESK_INSET);
    expect(br.width).toBeCloseTo(left.width);
  });
});

describe('overview and tiling', () => {
  it('lays the overview out in at most four columns', () => {
    expect(overviewRects(0, DESK)).toEqual([]);
    const four = overviewRects(4, DESK);
    expect(new Set(four.map((cell) => cell.left)).size).toBe(2);
    const many = overviewRects(20, DESK);
    expect(new Set(many.map((cell) => Math.round(cell.left))).size).toBe(4);
    for (const cell of many) {
      expect(cell.left + cell.width).toBeLessThanOrEqual(DESK.width);
      expect(cell.top + cell.height).toBeLessThanOrEqual(DESK.height);
    }
  });

  it('fits a box into a cell with its own aspect ratio', () => {
    const fitted = fitBox(
      { width: 1600, height: 900 },
      { left: 0, top: 0, width: 400, height: 400 }
    );
    expect(fitted.width).toBe(400);
    expect(fitted.height).toBe(225);
    expect(fitted.top).toBeCloseTo(87.5);
  });

  it('tiles one, two, three, four and more windows', () => {
    expect(tileRects(1, DESK)).toEqual([snapRect('max', DESK)]);
    expect(tileRects(2, DESK)).toEqual([
      snapRect('left', DESK),
      snapRect('right', DESK),
    ]);
    expect(tileRects(3, DESK)[2]).toEqual(snapRect('br', DESK));
    expect(tileRects(4, DESK)).toHaveLength(4);
    expect(tileRects(6, DESK)).toHaveLength(6);
  });

  it('never tiles a grid into columns narrower than a window may be', () => {
    expect(tileColumns(9, { width: 1684, height: 1080 })).toBe(3);
    expect(tileColumns(9, DESK)).toBe(3);
    expect(tileColumns(9, { width: 1000, height: 900 })).toBe(2);
    expect(tileColumns(9, { width: 300, height: 900 })).toBe(1);
    for (const cell of tileRects(9, { width: 1000, height: 3000 }))
      expect(cell.width).toBeGreaterThanOrEqual(MIN_WIDTH);
  });
});

describe('resizeRect', () => {
  const start: Rect = { left: 200, top: 100, width: 800, height: 600 };

  it('moves only the dragged edges, keeping the opposite side', () => {
    expect(resizeRect(start, 'e', { x: 50, y: 30 }, DESK)).toEqual({
      ...start,
      width: 850,
    });
    expect(resizeRect(start, 'nw', { x: -40, y: -20 }, DESK)).toEqual({
      left: 160,
      top: 80,
      width: 840,
      height: 620,
    });
    expect(resizeRect(start, 's', { x: 99, y: 40 }, DESK)).toEqual({
      ...start,
      height: 640,
    });
  });

  it('stops at the minimum size without moving the fixed side', () => {
    const next = resizeRect(start, 'w', { x: 700, y: 0 }, DESK);
    expect(next.width).toBe(MIN_WIDTH);
    expect(next.left + next.width).toBe(start.left + start.width);
  });

  it('stops at the desk edge', () => {
    const next = resizeRect(start, 'se', { x: 2000, y: 2000 }, DESK);
    expect(next.left + next.width).toBe(DESK.width);
    expect(next.top + next.height).toBe(DESK.height);
    const up = resizeRect(start, 'n', { x: 0, y: -500 }, DESK);
    expect(up.top).toBe(0);
    expect(up.top + up.height).toBe(start.top + start.height);
  });

  it('keeps the aspect ratio with Shift', () => {
    const next = resizeRect(start, 'se', { x: 80, y: 0 }, DESK, {
      keepAspect: true,
    });
    expect(next.width / next.height).toBeCloseTo(800 / 600);
    expect(next.width).toBe(880);
    const edge = resizeRect(start, 'e', { x: 80, y: 0 }, DESK, {
      keepAspect: true,
    });
    expect(edge.height).toBeCloseTo(660);
    // The other axis grows around its centre.
    expect(edge.top + edge.height / 2).toBeCloseTo(start.top + 300);
  });

  it('grows around the centre with Alt', () => {
    const next = resizeRect(start, 'e', { x: 40, y: 0 }, DESK, {
      fromCenter: true,
    });
    expect(next).toEqual({ ...start, left: 160, width: 880 });
  });
});

describe('moveRect and unsnapRect', () => {
  it('moves a box and keeps its title bar on the desk', () => {
    const start: Rect = { left: 100, top: 100, width: 600, height: 400 };
    expect(moveRect(start, { x: 30, y: -20 }, DESK)).toEqual({
      ...start,
      left: 130,
      top: 80,
    });
    expect(moveRect(start, { x: 0, y: -500 }, DESK).top).toBe(0);
    expect(moveRect(start, { x: 5000, y: 0 }, DESK).left).toBe(
      DESK.width - TITLE_KEEP
    );
  });

  it('puts the free size under the pointer at the same share of the bar', () => {
    const current = maximizedRect(DESK);
    const grab = {
      x: current.left + current.width * 0.25,
      y: current.top + 10,
    };
    const free = { width: 800, height: 500 };
    const next = unsnapRect(free, current, grab, DESK);
    expect(next.width).toBe(800);
    expect(next.left + 0.25 * next.width).toBeCloseTo(grab.x);
    expect(next.top).toBe(current.top);
  });
});

describe('awayOffset', () => {
  it('slides a window past its nearest edge', () => {
    expect(
      awayOffset({ left: 20, top: 200, width: 300, height: 300 }, DESK)
    ).toEqual({ x: -320, y: 0 });
    expect(
      awayOffset({ left: 1300, top: 200, width: 280, height: 300 }, DESK)
    ).toEqual({ x: 300, y: 0 });
    expect(
      awayOffset({ left: 500, top: 700, width: 600, height: 180 }, DESK)
    ).toEqual({ x: 0, y: 200 });
  });
});

describe('overviewBox', () => {
  it('fits a window into its cell, leaving room for the caption', () => {
    const cell = { left: 32, top: 32, width: 400, height: 300 };
    const box = overviewBox({ left: 0, top: 0, width: 800, height: 400 }, cell);
    expect(box.width / box.height).toBeCloseTo(2);
    expect(box.top + box.height).toBeLessThanOrEqual(
      cell.top + cell.height - OVERVIEW_CAPTION + 0.001
    );
  });
});

describe('dragPolicy and dragZoneAt', () => {
  it('lets a pointer do less as the page narrows', () => {
    expect(dragPolicy(1440)).toBe('free');
    expect(dragPolicy(1100)).toBe('halves');
    expect(dragPolicy(900)).toBe('none');
  });

  it('turns corners into halves when only halves are allowed', () => {
    const corner = { x: 4, y: 4 };
    expect(dragZoneAt('free', corner, DESK)).toBe('tl');
    expect(dragZoneAt('halves', corner, DESK)).toBe('left');
    expect(dragZoneAt('halves', { x: 800, y: 2 }, DESK)).toBe('max');
    expect(dragZoneAt('none', corner, DESK)).toBeUndefined();
    expect(dragZoneAt('free', { x: 800, y: 400 }, DESK)).toBeUndefined();
  });
});
