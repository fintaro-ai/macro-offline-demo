import { describe, expect, it } from 'vitest';
import {
  CASCADE_STEP,
  firstRect,
  MIN_HEIGHT,
  MIN_WIDTH,
  type Rect,
  snapRect,
  TITLE_HEIGHT,
} from './geometry';
import {
  cascadeRects,
  freeZoneFor,
  openRect,
  overlapArea,
  TITLE_COVER_MAX,
  tileLayout,
  titleCovered,
  titleSafe,
  zoneIsFree,
} from './placement';

const DESK = { width: 1600, height: 900 };

describe('title bars', () => {
  const other: Rect = { left: 100, top: 100, width: 600, height: 400 };

  it('measures how much of a title bar a window in front hides', () => {
    // A window one cascade step on hides the bottom of the strip only.
    const step = { ...other, left: 128, top: 128 };
    expect(titleCovered(step, other)).toBeCloseTo(
      ((TITLE_HEIGHT - CASCADE_STEP) / TITLE_HEIGHT) * (572 / 600)
    );
    expect(titleCovered(other, other)).toBe(1);
    expect(titleCovered({ ...other, top: 200 }, other)).toBe(0);
    expect(titleCovered({ ...other, left: 800 }, other)).toBe(0);
  });

  it('keeps a title bar usable while at most a third of it is hidden', () => {
    expect(titleSafe({ ...other, left: 128, top: 128 }, [other])).toBe(true);
    expect(titleSafe({ ...other, left: 110, top: 112 }, [other])).toBe(false);
    expect(titleSafe(other, [other])).toBe(false);
    expect(TITLE_COVER_MAX).toBeLessThan(0.5);
  });

  it('counts the shared area of two boxes', () => {
    expect(overlapArea(other, { ...other, left: 400, top: 300 })).toBe(
      300 * 200
    );
    expect(overlapArea(other, { ...other, left: 700 })).toBe(0);
  });
});

describe('openRect', () => {
  it('steps on from the window in front while no title bar is hidden', () => {
    const first = firstRect(DESK);
    const second = openRect(first, [first], DESK);
    expect(second.left).toBe(first.left + CASCADE_STEP);
    expect(second.top).toBe(first.top + CASCADE_STEP);
    expect(second.width).toBe(first.width);
    const third = openRect(second, [first, second], DESK);
    expect(third.left).toBe(second.left + CASCADE_STEP);
    expect(third.top).toBe(second.top + CASCADE_STEP);
  });

  it('never puts a window exactly on another one when the cascade runs out', () => {
    // The old cascade wrapped back onto the first window's box from the
    // fourth window on, hiding its title bar completely.
    const rects: Rect[] = [firstRect(DESK)];
    for (let index = 0; index < 8; index += 1) {
      const next = openRect(rects[rects.length - 1]!, rects, DESK);
      for (const other of rects) {
        expect(titleCovered(next, other)).toBeLessThanOrEqual(TITLE_COVER_MAX);
      }
      rects.push(next);
    }
    expect(rects).toHaveLength(9);
  });

  it('shrinks a little so the cascade carries on', () => {
    const rects: Rect[] = [firstRect(DESK)];
    for (let index = 0; index < 4; index += 1)
      rects.push(openRect(rects[rects.length - 1]!, rects, DESK));
    const fourth = rects[3]!;
    const third = rects[2]!;
    expect(fourth.left).toBe(third.left + CASCADE_STEP);
    expect(fourth.top).toBe(third.top + CASCADE_STEP);
    expect(fourth.width).toBeLessThan(third.width);
    expect(fourth.width).toBeGreaterThanOrEqual(MIN_WIDTH);
    expect(fourth.height).toBeGreaterThanOrEqual(MIN_HEIGHT);
    expect(fourth.left + fourth.width).toBeLessThanOrEqual(DESK.width);
    expect(fourth.top + fourth.height).toBeLessThanOrEqual(DESK.height);
  });

  it('keeps a window of minimum size on a desk with no room to step', () => {
    const small = { width: 430, height: 330 };
    const first = firstRect(small);
    const next = openRect(first, [first], small);
    expect(next.width).toBeLessThanOrEqual(small.width);
    expect(next.height).toBeLessThanOrEqual(small.height);
  });

  it('looks for a spot nearby when the next step would hide a title bar', () => {
    // A window moved right under the next cascade step.
    const front: Rect = { left: 300, top: 100, width: 700, height: 500 };
    const hidden: Rect = { left: 330, top: 130, width: 500, height: 400 };
    const next = openRect(front, [hidden, front], DESK);
    expect(titleSafe(next, [hidden, front])).toBe(true);
  });

  it('is deterministic on a crowded desk, and every box is on it', () => {
    // A pure function of the boxes: no clock, so no flaky timing bound.
    const rects: Rect[] = [firstRect(DESK)];
    for (let index = 0; index < 8; index += 1)
      rects.push(openRect(rects[rects.length - 1]!, rects, DESK));
    for (const rect of rects) {
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.left + rect.width).toBeLessThanOrEqual(DESK.width);
      expect(rect.top + rect.height).toBeLessThanOrEqual(DESK.height);
    }
    const again: Rect[] = [firstRect(DESK)];
    for (let index = 0; index < 8; index += 1)
      again.push(openRect(again[again.length - 1]!, again, DESK));
    expect(again).toEqual(rects);
  });

  it('falls back to the spot that hides the least when none is safe', () => {
    // Windows with title bars all over the desk and no room for another.
    const small = { width: 440, height: 340 };
    const crowd: Rect[] = [
      { left: 0, top: 0, width: 440, height: 340 },
      { left: 0, top: 0, width: 440, height: 340 },
    ];
    const next = openRect(crowd[0]!, crowd, small);
    expect(next.width).toBeLessThanOrEqual(small.width);
    expect(next.left).toBeGreaterThanOrEqual(0);
  });
});

describe('cascadeRects', () => {
  it('starts at the first box and steps on', () => {
    expect(cascadeRects(0, DESK)).toEqual([]);
    expect(cascadeRects(1, DESK)).toEqual([firstRect(DESK)]);
    const three = cascadeRects(3, DESK);
    expect(three[1]).toEqual(openRect(three[0]!, [three[0]!], DESK));
    expect(three[1]!.left).toBe(three[0]!.left + CASCADE_STEP);
  });

  it('keeps every title bar usable for nine windows', () => {
    const nine = cascadeRects(9, DESK);
    expect(nine).toHaveLength(9);
    nine.forEach((rect, index) => {
      for (const front of nine.slice(index + 1))
        expect(titleCovered(front, rect)).toBeLessThanOrEqual(TITLE_COVER_MAX);
    });
  });
});

describe('free zones', () => {
  const left = { rect: snapRect('left', DESK), snap: 'left' as const };
  const free: Rect = { left: 224, top: 72, width: 1152, height: 756 };

  it('only offers a zone when a window is snapped already', () => {
    expect(freeZoneFor([], DESK)).toBeUndefined();
    expect(freeZoneFor([{ rect: free, snap: 'none' }], DESK)).toBeUndefined();
  });

  it('offers the half beside a snapped window', () => {
    expect(freeZoneFor([left], DESK)).toBe('right');
    expect(
      freeZoneFor([{ rect: snapRect('right', DESK), snap: 'right' }], DESK)
    ).toBe('left');
  });

  it('offers the free quarters when two quarters of a side are taken', () => {
    const peers = [
      { rect: snapRect('tl', DESK), snap: 'tl' as const },
      { rect: snapRect('bl', DESK), snap: 'bl' as const },
    ];
    expect(freeZoneFor(peers, DESK)).toBe('right');
    expect(
      freeZoneFor(
        [...peers, { rect: snapRect('tr', DESK), snap: 'tr' as const }],
        DESK
      )
    ).toBe('br');
  });

  it('offers nothing while a free window sits over the zone', () => {
    expect(freeZoneFor([left, { rect: free, snap: 'none' }], DESK)).toBe(
      undefined
    );
  });

  it('does not offer a zone too small for a window', () => {
    const narrow = { width: 700, height: 600 };
    expect(zoneIsFree('right', [], narrow)).toBe(false);
    expect(zoneIsFree('right', [], DESK)).toBe(true);
    expect(zoneIsFree('right', [snapRect('max', DESK)], DESK)).toBe(false);
  });
});

describe('tileLayout', () => {
  it('tiles up to four windows as tileRects does', () => {
    expect(tileLayout(2, DESK)).toHaveLength(2);
    expect(tileLayout(4, DESK)).toHaveLength(4);
  });

  it('tiles a grid while every cell stays a usable window', () => {
    const wide = { width: 1684, height: 1080 };
    const nine = tileLayout(9, wide);
    expect(nine).toHaveLength(9);
    for (const cell of nine) {
      expect(cell.width).toBeGreaterThanOrEqual(MIN_WIDTH);
      expect(cell.height).toBeGreaterThanOrEqual(MIN_HEIGHT);
    }
  });

  it('cascades instead of tiling below the minimum size', () => {
    const rects = tileLayout(9, DESK);
    expect(rects).toEqual(cascadeRects(9, DESK));
  });
});
