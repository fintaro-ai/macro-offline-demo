import { describe, expect, it } from 'vitest';
import {
  DESK_INSET,
  MIN_WIDTH,
  type Rect,
  SNAP_GAP,
  snapRect,
} from './geometry';
import {
  dragZoneFor,
  MAGNET_DISTANCE,
  magnetMove,
  magnetResize,
  NEIGHBOUR_REACH,
  neighbourZoneAt,
} from './snap';

const DESK = { width: 1600, height: 900 };

/** A window of 600 x 400. */
const box = (left: number, top: number): Rect => ({
  left,
  top,
  width: 600,
  height: 400,
});

describe('magnetMove', () => {
  it('leaves a box alone when nothing is within reach', () => {
    const away = box(300, 250);
    expect(magnetMove(away, [box(1000, 100)], DESK)).toEqual({
      rect: away,
      guides: { x: undefined, y: undefined },
    });
  });

  it('pulls an edge onto the desk inset', () => {
    const pulled = magnetMove(box(DESK_INSET + 9, 250), [], DESK);
    expect(pulled.rect.left).toBe(DESK_INSET);
    expect(pulled.guides.x).toBe(DESK_INSET);
    const right = magnetMove(
      box(DESK.width - 600 - DESK_INSET - 7, 250),
      [],
      DESK
    );
    expect(right.rect.left + right.rect.width).toBe(DESK.width - DESK_INSET);
    expect(right.guides.x).toBe(DESK.width - DESK_INSET);
    const bottom = magnetMove(
      box(300, DESK.height - 400 - DESK_INSET - 5),
      [],
      DESK
    );
    expect(bottom.rect.top + bottom.rect.height).toBe(DESK.height - DESK_INSET);
    expect(bottom.guides.y).toBe(DESK.height - DESK_INSET);
  });

  it('sits beside another window with the snap gap between them', () => {
    const other = box(100, 100);
    const next = box(other.left + other.width + SNAP_GAP + 10, 130);
    const pulled = magnetMove(next, [other], DESK);
    expect(pulled.rect.left).toBe(other.left + other.width + SNAP_GAP);
    expect(pulled.guides.x).toBe(other.left + other.width + SNAP_GAP);
    // The same from the other side.
    const before = box(other.left - 600 - SNAP_GAP - 6, 130);
    const back = magnetMove(
      { ...before, left: Math.max(before.left, 0) },
      [{ ...other, left: 760 }],
      DESK
    );
    expect(back.rect.left + back.rect.width).toBeLessThanOrEqual(760);
  });

  it('lines up edges with another window', () => {
    const other = box(300, 100);
    const pulled = magnetMove(box(306, 500 + 5), [other], DESK);
    expect(pulled.rect.left).toBe(300);
    expect(pulled.guides.x).toBe(300);
    // Tops (and bottoms) line up too.
    const level = magnetMove(box(900, 108), [other], DESK);
    expect(level.rect.top).toBe(100);
    expect(level.guides.y).toBe(100);
  });

  it('takes the nearest line, each axis on its own', () => {
    const other = box(300, 100);
    const both = magnetMove(box(306, 109), [other], DESK);
    expect(both.rect).toMatchObject({ left: 300, top: 100 });
    expect(both.guides).toEqual({ x: 300, y: 100 });
    const near = magnetMove(box(298, 600), [other, box(310, 600)], DESK);
    expect(near.rect.left).toBe(300);
  });

  it('does not sit beside a window it does not face', () => {
    const other = box(100, 100);
    // Below the other window: no side by side.
    const below = magnetMove(
      box(other.left + other.width + SNAP_GAP + 6, 700),
      [other],
      DESK
    );
    expect(below.rect.left).toBe(other.left + other.width + SNAP_GAP + 6);
  });

  it('stays out of reach beyond the distance', () => {
    const other = box(300, 100);
    const miss = magnetMove(box(300 + MAGNET_DISTANCE + 1, 600), [other], DESK);
    expect(miss.rect.left).toBe(300 + MAGNET_DISTANCE + 1);
    expect(miss.guides.x).toBeUndefined();
  });
});

describe('magnetResize', () => {
  const start = box(200, 100);

  it('pulls only the edges the pointer moves', () => {
    const other = box(900, 100);
    const east = magnetResize(
      { ...start, width: 900 - SNAP_GAP - 200 - 7 },
      'e',
      [other],
      DESK
    );
    expect(east.rect.left + east.rect.width).toBe(900 - SNAP_GAP);
    expect(east.rect.left).toBe(200);
    expect(east.guides.x).toBe(900 - SNAP_GAP);
    // The edge that does not move is left alone, even when close to a line.
    const still = magnetResize(
      { ...start, left: 203 },
      'e',
      [box(200, 600)],
      DESK
    );
    expect(still.rect.left).toBe(203);
  });

  it('pulls the west and north edges and keeps the opposite sides', () => {
    const other = box(100, 100);
    const west = magnetResize(
      { left: 105, top: 500, width: 695, height: 300 },
      'w',
      [other],
      DESK
    );
    expect(west.rect.left).toBe(100);
    expect(west.rect.left + west.rect.width).toBe(800);
    const north = magnetResize(
      { left: 700, top: 107, width: 600, height: 400 },
      'n',
      [other],
      DESK
    );
    expect(north.rect.top).toBe(100);
    expect(north.rect.top + north.rect.height).toBe(507);
    expect(north.guides.y).toBe(100);
  });

  it('pulls both edges of a corner', () => {
    // Lined up with the other window's right and bottom edges.
    const other = box(900, 400);
    const corner = magnetResize(
      { left: 200, top: 100, width: 1295, height: 696 },
      'se',
      [other],
      DESK
    );
    expect(corner.rect.left + corner.rect.width).toBe(1500);
    expect(corner.rect.top + corner.rect.height).toBe(800);
    expect(corner.guides).toEqual({ x: 1500, y: 800 });
  });

  it('never pulls a window below the minimum size', () => {
    const other = box(200 + MIN_WIDTH - 8, 600);
    const kept = magnetResize(
      { left: 200, top: 100, width: MIN_WIDTH, height: 400 },
      'e',
      [other],
      DESK
    );
    expect(kept.rect.width).toBeGreaterThanOrEqual(MIN_WIDTH);
  });
});

describe('neighbour zones', () => {
  const left = { zone: 'left' as const, rect: snapRect('left', DESK) };

  it('snaps to the free half from beside a snapped window, not only at the edge', () => {
    const edge = left.rect.left + left.rect.width;
    expect(neighbourZoneAt({ x: edge + 20, y: 400 }, [left], DESK)).toBe(
      'right'
    );
    expect(
      neighbourZoneAt(
        { x: edge + SNAP_GAP + NEIGHBOUR_REACH, y: 400 },
        [left],
        DESK
      )
    ).toBe('right');
    expect(
      neighbourZoneAt(
        { x: edge + SNAP_GAP + NEIGHBOUR_REACH + 1, y: 400 },
        [left],
        DESK
      )
    ).toBeUndefined();
    // Over the snapped window itself nothing happens.
    expect(neighbourZoneAt({ x: 300, y: 400 }, [left], DESK)).toBeUndefined();
  });

  it('takes the other side for a window snapped right', () => {
    const right = { zone: 'right' as const, rect: snapRect('right', DESK) };
    expect(
      neighbourZoneAt({ x: right.rect.left - 30, y: 300 }, [right], DESK)
    ).toBe('left');
  });

  it('snaps to the quarter beside a snapped quarter, and widens it to a free half', () => {
    const tl = { zone: 'tl' as const, rect: snapRect('tl', DESK) };
    const edge = tl.rect.left + tl.rect.width;
    // Beside a top-left quarter the whole right half is free: it widens.
    expect(neighbourZoneAt({ x: edge + 20, y: 200 }, [tl], DESK)).toBe('right');
    // With the bottom left taken as well, and the top right still free.
    const bl = { zone: 'bl' as const, rect: snapRect('bl', DESK) };
    const br = { zone: 'br' as const, rect: snapRect('br', DESK) };
    expect(neighbourZoneAt({ x: edge + 20, y: 200 }, [tl, bl, br], DESK)).toBe(
      'tr'
    );
    // Below a top-left quarter: the bottom-left quarter, widened to the left half.
    const bottom = tl.rect.top + tl.rect.height;
    expect(neighbourZoneAt({ x: 300, y: bottom + 20 }, [tl], DESK)).toBe('bl');
  });

  it('offers nothing when the zone is taken', () => {
    const right = { zone: 'right' as const, rect: snapRect('right', DESK) };
    const edge = left.rect.left + left.rect.width;
    expect(
      neighbourZoneAt({ x: edge + 20, y: 400 }, [left, right], DESK)
    ).toBeUndefined();
  });

  it('chooses between the edge zones and the neighbour zone', () => {
    const edge = left.rect.left + left.rect.width;
    expect(dragZoneFor('free', { x: edge + 20, y: 400 }, DESK, [left])).toBe(
      'right'
    );
    // The desk's own edges come first.
    expect(dragZoneFor('free', { x: 800, y: 4 }, DESK, [left])).toBe('max');
    expect(dragZoneFor('free', { x: 1590, y: 400 }, DESK, [left])).toBe(
      'right'
    );
    expect(
      dragZoneFor('none', { x: edge + 20, y: 400 }, DESK, [left])
    ).toBeUndefined();
    expect(
      dragZoneFor('free', { x: 900, y: 400 }, DESK, [left])
    ).toBeUndefined();
  });

  it('gives only halves where only halves are allowed', () => {
    const tl = { zone: 'tl' as const, rect: snapRect('tl', DESK) };
    const bl = { zone: 'bl' as const, rect: snapRect('bl', DESK) };
    const br = { zone: 'br' as const, rect: snapRect('br', DESK) };
    const edge = tl.rect.left + tl.rect.width;
    expect(
      dragZoneFor('halves', { x: edge + 20, y: 200 }, DESK, [tl, bl, br])
    ).toBe('right');
  });
});
