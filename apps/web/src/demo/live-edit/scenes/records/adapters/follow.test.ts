import { describe, expect, it } from 'vitest';
import { type FollowArea, followShift } from './follow';

const AREA: FollowArea = { top: 100, bottom: 700, left: 10, right: 380 };

describe('followShift', () => {
  it('leaves a box inside the area alone', () => {
    expect(
      followShift({ left: 20, top: 200, width: 300, height: 120 }, AREA)
    ).toEqual({ x: 0, y: 0 });
  });

  it('brings a box below the area to a calm height, not to the edge', () => {
    const shift = followShift(
      { left: 20, top: 760, width: 300, height: 120 },
      AREA
    );
    // The box comes to rest about a third down the area.
    expect(shift.x).toBe(0);
    expect(760 - shift.y).toBeGreaterThan(AREA.top);
    expect(760 - shift.y).toBeLessThan(AREA.top + 300);
  });

  it('follows a box that slipped above the area upwards', () => {
    const shift = followShift(
      { left: 20, top: 20, width: 300, height: 60 },
      AREA
    );
    expect(shift.y).toBeLessThan(0);
  });

  it('keeps a box taller than the area at its top', () => {
    const shift = followShift(
      { left: 20, top: 900, width: 300, height: 800 },
      AREA
    );
    expect(900 - shift.y).toBe(AREA.top + 24);
  });

  it('scrolls a cell that is right of the area across, centred', () => {
    const shift = followShift(
      { left: 420, top: 200, width: 120, height: 40 },
      AREA
    );
    expect(shift.y).toBe(0);
    // Its middle lands in the middle of the area.
    expect(420 + 60 - shift.x).toBe((AREA.left + AREA.right) / 2);
  });

  it('scrolls back to a cell left of the area', () => {
    const shift = followShift(
      { left: -200, top: 200, width: 120, height: 40 },
      AREA
    );
    expect(shift.x).toBeLessThan(0);
  });

  it('aligns a box wider than the area at its left edge', () => {
    const shift = followShift(
      { left: 400, top: 200, width: 600, height: 40 },
      AREA
    );
    expect(400 - shift.x).toBe(AREA.left);
  });

  it('does nothing for an area with no room', () => {
    expect(
      followShift(
        { left: 0, top: 0, width: 10, height: 10 },
        { top: 100, bottom: 100, left: 5, right: 5 }
      )
    ).toEqual({ x: 0, y: 0 });
  });
});
