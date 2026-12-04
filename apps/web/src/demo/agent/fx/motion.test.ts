import { describe, expect, it } from 'vitest';
import {
  cardHoldMs,
  flightMs,
  flightPoint,
  flightProgress,
  leanDegrees,
  MAX_LEAN,
  planFlight,
  trailStrength,
} from './motion';

describe('flightMs', () => {
  it('takes longer for a longer way, but less than in proportion', () => {
    const hop = flightMs(90);
    const across = flightMs(900);

    expect(hop).toBeCloseTo(289, 0);
    expect(across).toBeGreaterThan(hop);
    expect(across).toBeLessThan(hop * 3);
  });

  it('takes longer to hit a small target than a large one', () => {
    const small = flightMs(600, 16);
    const usual = flightMs(600);
    const large = flightMs(600, 240);

    expect(small).toBeGreaterThan(usual);
    expect(usual).toBeGreaterThan(large);
  });

  it('stays between the shortest and the longest flight', () => {
    expect(flightMs(0)).toBe(140);
    expect(flightMs(100_000, 1)).toBe(820);
  });

  it('crosses the window in well under a second', () => {
    expect(flightMs(1400)).toBeLessThan(700);
  });
});

describe('planFlight', () => {
  it('bows upwards on a sideways way, in either direction', () => {
    const toTheRight = planFlight({ x: 100, y: 500 }, { x: 300, y: 500 });
    const toTheLeft = planFlight({ x: 300, y: 500 }, { x: 100, y: 500 });

    for (const control of [...toTheRight.controls, ...toTheLeft.controls]) {
      expect(control.y).toBeLessThan(500);
    }
  });

  it('swings out early and comes in almost straight', () => {
    const flight = planFlight({ x: 100, y: 500 }, { x: 300, y: 500 });
    const [early, late] = flight.controls;

    expect(early.x).toBeCloseTo(156);
    expect(early.y).toBeCloseTo(465);
    expect(late.x).toBeCloseTo(248);
    expect(late.y).toBeCloseTo(491.6);
  });

  it('bows to the left on a vertical way', () => {
    const down = planFlight({ x: 400, y: 100 }, { x: 400, y: 300 });

    expect(down.controls[0].x).toBeLessThan(400);
    expect(down.controls[1].x).toBeLessThan(400);
  });

  it('caps the bow of a long flight', () => {
    const long = planFlight({ x: 0, y: 450 }, { x: 1400, y: 450 });

    expect(long.controls[0].y).toBeCloseTo(450 - 70 * 1.25);
  });

  it('runs a long flight a little past its target, a short one not', () => {
    const long = planFlight({ x: 100, y: 400 }, { x: 900, y: 400 });
    const short = planFlight({ x: 100, y: 400 }, { x: 300, y: 400 });

    expect(long.overshoot).toEqual({ x: 914, y: 400 });
    expect(short.overshoot).toBeUndefined();
    expect(
      planFlight({ x: 100, y: 400 }, { x: 900, y: 400 }, { overshoot: false })
        .overshoot
    ).toBeUndefined();
  });

  it('bows a little differently with every seeded number, and the same with the same', () => {
    const numbers = [0.1, 0.9];
    const take = () => {
      let at = 0;
      return () => numbers[at++ % numbers.length] ?? 0;
    };
    const from = { x: 100, y: 500 };
    const to = { x: 300, y: 500 };

    const one = planFlight(from, to, { random: take() });
    const again = planFlight(from, to, { random: take() });
    const plain = planFlight(from, to);

    expect(one).toEqual(again);
    expect(one.controls[0].y).not.toBeCloseTo(plain.controls[0].y);
  });

  it('plans a flight that goes nowhere without dividing by zero', () => {
    const still = planFlight({ x: 10, y: 10 }, { x: 10, y: 10 });

    expect(still.controls).toEqual([
      { x: 10, y: 10 },
      { x: 10, y: 10 },
    ]);
    expect(still.durationMs).toBe(140);
  });
});

describe('flightProgress', () => {
  it('starts and ends at rest', () => {
    expect(flightProgress(0)).toBe(0);
    expect(flightProgress(1)).toBe(1);
    expect(flightProgress(0.001)).toBeLessThan(0.0001);
    expect(1 - flightProgress(0.999)).toBeLessThan(0.0001);
  });

  it('never goes back', () => {
    let previous = 0;
    for (let step = 1; step <= 100; step++) {
      const progress = flightProgress(step / 100);
      expect(progress).toBeGreaterThanOrEqual(previous);
      previous = progress;
    }
  });

  it('is past the middle of the way at half time: it arrives slowly', () => {
    expect(flightProgress(0.5)).toBeGreaterThan(0.7);
  });

  it('holds its ends outside the flight', () => {
    expect(flightProgress(-1)).toBe(0);
    expect(flightProgress(2)).toBe(1);
  });
});

describe('flightPoint', () => {
  const flight = planFlight({ x: 100, y: 500 }, { x: 300, y: 500 });

  it('starts at the start and lands exactly on the target', () => {
    expect(flightPoint(flight, 0)).toEqual({ x: 100, y: 500 });
    expect(flightPoint(flight, 1)).toEqual({ x: 300, y: 500 });
  });

  it('rises above the straight line on the way, highest before the middle', () => {
    const early = flightPoint(flight, 0.2);
    const late = flightPoint(flight, 0.7);

    expect(early.x).toBeGreaterThan(100);
    expect(early.x).toBeLessThan(300);
    expect(early.y).toBeLessThan(late.y);
    expect(late.y).toBeLessThan(500);
  });

  it('runs past a far target, then settles exactly on it', () => {
    const long = planFlight({ x: 100, y: 400 }, { x: 900, y: 400 });

    expect(flightPoint(long, 0)).toEqual({ x: 100, y: 400 });
    expect(flightPoint(long, 0.84).x).toBeCloseTo(914);
    expect(flightPoint(long, 0.92).x).toBeGreaterThan(900);
    expect(flightPoint(long, 1)).toEqual({ x: 900, y: 400 });
  });

  it('never jumps: neighbouring frames lie close together', () => {
    const long = planFlight({ x: 100, y: 400 }, { x: 900, y: 420 });
    let previous = flightPoint(long, 0);
    for (let frame = 1; frame <= 200; frame++) {
      const at = flightPoint(long, frame / 200);
      expect(Math.hypot(at.x - previous.x, at.y - previous.y)).toBeLessThan(14);
      previous = at;
    }
  });
});

describe('leanDegrees', () => {
  it('leans into the way and stands upright at rest', () => {
    expect(leanDegrees(0, 16)).toBe(0);
    expect(leanDegrees(16, 16)).toBeGreaterThan(0);
    expect(leanDegrees(-16, 16)).toBeLessThan(0);
  });

  it('never leans further than its limit', () => {
    expect(leanDegrees(4000, 16)).toBe(MAX_LEAN);
    expect(leanDegrees(-4000, 16)).toBe(-MAX_LEAN);
    expect(leanDegrees(10, 0)).toBe(0);
  });
});

describe('trailStrength', () => {
  it('shows no trail for a slow cursor', () => {
    expect(trailStrength(0)).toBe(0);
    expect(trailStrength(0.9)).toBe(0);
  });

  it('grows with the speed up to a full trail', () => {
    expect(trailStrength(1.65)).toBeCloseTo(0.5);
    expect(trailStrength(2.4)).toBe(1);
    expect(trailStrength(10)).toBe(1);
  });
});

describe('cardHoldMs', () => {
  it('gives every word time to be read', () => {
    expect(cardHoldMs(['Home and a new task', 'Create a task'])).toBe(
      1800 + 8 * 230
    );
  });

  it('never holds a card longer than nine seconds', () => {
    expect(
      cardHoldMs([Array.from({ length: 80 }, () => 'word').join(' ')])
    ).toBe(9000);
  });

  it('holds an empty card for the base time', () => {
    expect(cardHoldMs([''])).toBe(1800);
  });
});
