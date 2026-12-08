import { describe, expect, it } from 'vitest';
import {
  CASCADE_STEP,
  cascade,
  constrain,
  DESK_INSET,
  firstRect,
  fitBox,
  fromFraction,
  MIN_HEIGHT,
  MIN_WIDTH,
  maximizedRect,
  overviewRects,
  type Rect,
  SNAP_GAP,
  snapRect,
  snapZoneAt,
  TITLE_HEIGHT,
  TITLE_KEEP,
  tileRects,
  toFraction,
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
});
