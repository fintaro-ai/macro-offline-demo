/**
 * Werkbank's dock rules: icon size and capacity for a width, the tray's
 * split, and the magnification curve.
 */
import { describe, expect, it } from 'vitest';
import {
  DOCK_GAP,
  DOCK_MARGIN,
  DOCK_MAX_SIZE,
  DOCK_MIN_SIZE,
  DOCK_TOUCH_SIZE,
  dockLayout,
  dockScales,
  dockSplit,
  dockWidth,
  MAGNIFY_MAX,
  MAGNIFY_RADIUS,
  magnifyScale,
} from './dock';

describe('dockLayout', () => {
  it('keeps every icon a touch target under a coarse pointer', () => {
    const layout = dockLayout(768, 21, 0, DOCK_TOUCH_SIZE);
    expect(layout.size).toBe(44);
    expect(layout.capacity).toBeLessThan(21);
    expect(dockWidth(layout.capacity + 2, 44)).toBeLessThanOrEqual(
      768 - 2 * DOCK_MARGIN
    );
  });

  it('uses the largest icons when everything fits', () => {
    expect(dockLayout(1920, 14, 0)).toEqual({
      size: DOCK_MAX_SIZE,
      capacity: 14,
    });
  });

  it('shrinks the icons before it drops a module', () => {
    const layout = dockLayout(1100, 21, 0);
    expect(layout.capacity).toBe(21);
    expect(layout.size).toBeLessThan(DOCK_MAX_SIZE);
    expect(layout.size).toBeGreaterThanOrEqual(DOCK_MIN_SIZE);
    expect(dockWidth(21 + 1, layout.size)).toBeLessThanOrEqual(
      1100 - 2 * DOCK_MARGIN
    );
  });

  it('moves modules to the tray at the smallest size on a narrow page', () => {
    const layout = dockLayout(768, 21, 0);
    expect(layout.size).toBe(DOCK_MIN_SIZE);
    expect(layout.capacity).toBeGreaterThan(0);
    expect(layout.capacity).toBeLessThan(21);
    // The shelf, the tray's button and the stack still fit.
    expect(dockWidth(layout.capacity + 2, DOCK_MIN_SIZE)).toBeLessThanOrEqual(
      768 - 2 * DOCK_MARGIN
    );
  });

  it('makes room for the windows put away', () => {
    const without = dockLayout(900, 16, 0);
    const withEight = dockLayout(900, 16, 8);
    expect(withEight.size).toBeLessThanOrEqual(without.size);
  });

  it('never holds fewer than one module', () => {
    expect(dockLayout(10, 21, 8).capacity).toBe(1);
  });
});

describe('dockSplit', () => {
  it('keeps order and puts the rest in the tray', () => {
    expect(dockSplit(['a', 'b', 'c', 'd'], 3)).toEqual({
      shown: ['a', 'b', 'c'],
      more: ['d'],
    });
    expect(dockSplit(['a', 'b'], 5)).toEqual({ shown: ['a', 'b'], more: [] });
  });
});

describe('magnification', () => {
  it('is largest under the pointer and 1 at the radius and beyond', () => {
    expect(magnifyScale(0)).toBeCloseTo(MAGNIFY_MAX, 6);
    expect(magnifyScale(MAGNIFY_RADIUS)).toBe(1);
    expect(magnifyScale(-300)).toBe(1);
  });

  it('falls off with the distance on both sides', () => {
    expect(magnifyScale(20)).toBeGreaterThan(magnifyScale(50));
    expect(magnifyScale(-20)).toBeCloseTo(magnifyScale(20), 9);
  });

  it('leaves neighbours of a 48 px icon from overlapping', () => {
    const size = 48;
    const spacing = size + DOCK_GAP;
    const scales = dockScales([0, spacing], 0);
    const grown = ((scales[0] - 1) * size) / 2 + ((scales[1] - 1) * size) / 2;
    expect(grown).toBeLessThanOrEqual(DOCK_GAP);
  });

  it('is 1 for every icon without a pointer', () => {
    expect(dockScales([10, 70, 130], undefined)).toEqual([1, 1, 1]);
  });
});
