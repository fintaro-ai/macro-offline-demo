import { describe, expect, it } from 'vitest';
import {
  cardHoldMs,
  countAt,
  countMs,
  flightMs,
  flightPoint,
  flightProgress,
  planFlight,
  trailStrength,
} from './motion';

describe('flightMs', () => {
  it('takes longer for a longer way, but less than in proportion', () => {
    const hop = flightMs(90);
    const across = flightMs(900);

    expect(hop).toBeCloseTo(410, 0);
    expect(across).toBeGreaterThan(hop);
    expect(across).toBeLessThan(hop * 3);
  });

  it('stays between the shortest and the longest flight', () => {
    expect(flightMs(0)).toBe(240);
    expect(flightMs(100_000)).toBe(1050);
  });
});

describe('planFlight', () => {
  it('bows upwards on a sideways way, in either direction', () => {
    const toTheRight = planFlight({ x: 100, y: 500 }, { x: 600, y: 500 });
    const toTheLeft = planFlight({ x: 600, y: 500 }, { x: 100, y: 500 });

    expect(toTheRight.control).toEqual({ x: 350, y: 420 });
    expect(toTheLeft.control).toEqual({ x: 350, y: 420 });
  });

  it('bows to the left on a vertical way', () => {
    const down = planFlight({ x: 400, y: 100 }, { x: 400, y: 400 });

    expect(down.control.x).toBeCloseTo(352);
    expect(down.control.y).toBeCloseTo(250);
  });

  it('caps the bow of a long flight', () => {
    const long = planFlight({ x: 0, y: 450 }, { x: 1400, y: 450 });

    expect(long.control).toEqual({ x: 700, y: 360 });
  });

  it('plans a flight that goes nowhere without dividing by zero', () => {
    const still = planFlight({ x: 10, y: 10 }, { x: 10, y: 10 });

    expect(still.control).toEqual({ x: 10, y: 10 });
    expect(still.durationMs).toBe(240);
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
  const flight = planFlight({ x: 100, y: 500 }, { x: 600, y: 500 });

  it('starts at the start and lands exactly on the target', () => {
    expect(flightPoint(flight, 0)).toEqual({ x: 100, y: 500 });
    expect(flightPoint(flight, 1)).toEqual({ x: 600, y: 500 });
  });

  it('rises above the straight line on the way', () => {
    const midway = flightPoint(flight, 0.3);

    expect(midway.x).toBeGreaterThan(100);
    expect(midway.x).toBeLessThan(600);
    expect(midway.y).toBeLessThan(500);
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

describe('countAt', () => {
  it('counts whole numbers from the start to the end value', () => {
    expect(countAt(0, 9, 0)).toBe(0);
    expect(countAt(0, 9, 1)).toBe(9);
    expect(Number.isInteger(countAt(0, 9, 0.37))).toBe(true);
  });

  it('is fast at first and settles on the last numbers', () => {
    expect(countAt(0, 100, 0.5)).toBe(87);
  });

  it('counts down as well', () => {
    expect(countAt(5, 2, 0)).toBe(5);
    expect(countAt(5, 2, 1)).toBe(2);
  });
});

describe('countMs', () => {
  it('takes longer for more numbers, within its limits', () => {
    expect(countMs(1)).toBe(350);
    expect(countMs(8)).toBe(720);
    expect(countMs(500)).toBe(1200);
  });
});

describe('cardHoldMs', () => {
  it('gives every word time to be read', () => {
    expect(cardHoldMs(['Home and a new task', 'Create a task'])).toBe(
      1800 + 8 * 230
    );
  });

  it('never holds a card longer than nine seconds', () => {
    expect(cardHoldMs([Array.from({ length: 80 }, () => 'word').join(' ')])).toBe(
      9000
    );
  });

  it('holds an empty card for the base time', () => {
    expect(cardHoldMs([''])).toBe(1800);
  });
});
