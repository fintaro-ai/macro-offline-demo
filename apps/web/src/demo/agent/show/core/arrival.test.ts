import { describe, expect, it } from 'vitest';
import { ARRIVAL_MS, ARRIVED, arrivalAt } from './arrival';

describe('the figure comes on stage', () => {
  it('starts below the window, dark and turned away', () => {
    const start = arrivalAt(0);
    expect(start.below).toBe(1);
    expect(start.wake).toBe(0);
    expect(start.lit).toBe(0);
    expect(start.spin).toBeGreaterThan(Math.PI);
  });

  it('looks at the viewer when it begins to speak', () => {
    const { below, spin, wake } = arrivalAt(ARRIVAL_MS);
    expect(below).toBeCloseTo(0);
    expect(spin).toBeCloseTo(0);
    expect(wake).toBe(1);
  });

  it('ends as the figure that has always been there', () => {
    const end = arrivalAt(60_000);
    for (const key of ['below', 'spin', 'wake', 'lit', 'shine'] as const) {
      expect(end[key]).toBeCloseTo(ARRIVED[key]);
    }
  });
});
