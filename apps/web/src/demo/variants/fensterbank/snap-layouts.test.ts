/** The snap layouts: pure data over the kit's snap zones. */
import { describe, expect, it } from 'vitest';
import { SNAP_ZONES } from '../kit/float/geometry';
import { layoutZones, SNAP_LAYOUTS, stepCell } from './snap-layouts';

describe('snap layouts', () => {
  it('uses only the kit layer snap zones', () => {
    for (const zone of layoutZones()) expect(SNAP_ZONES).toContain(zone);
  });

  it('covers every zone the kit snaps to', () => {
    expect([...layoutZones()].sort()).toEqual([...SNAP_ZONES].sort());
  });

  it('keeps every cell inside its picture and each picture whole', () => {
    for (const layout of SNAP_LAYOUTS) {
      let area = 0;
      for (const cell of layout.cells) {
        expect(cell.x).toBeGreaterThanOrEqual(0);
        expect(cell.y).toBeGreaterThanOrEqual(0);
        expect(cell.x + cell.width).toBeLessThanOrEqual(1);
        expect(cell.y + cell.height).toBeLessThanOrEqual(1);
        area += cell.width * cell.height;
      }
      expect(area).toBeCloseTo(1);
    }
  });

  it('never asks for a third, which the kit does not snap to', () => {
    for (const layout of SNAP_LAYOUTS)
      for (const cell of layout.cells) expect([0.5, 1]).toContain(cell.width);
  });
});

describe('stepCell', () => {
  it('starts at the first cell going forward and the last going back', () => {
    expect(stepCell(undefined, 1)).toEqual({ layout: 0, cell: 0 });
    const last = SNAP_LAYOUTS.length - 1;
    expect(stepCell(undefined, -1)).toEqual({
      layout: last,
      cell: SNAP_LAYOUTS[last].cells.length - 1,
    });
  });

  it('moves through the cells in reading order and wraps', () => {
    expect(stepCell({ layout: 0, cell: 0 }, 1)).toEqual({ layout: 1, cell: 0 });
    expect(stepCell({ layout: 1, cell: 1 }, 1)).toEqual({ layout: 2, cell: 0 });
    const last = SNAP_LAYOUTS.length - 1;
    expect(
      stepCell({ layout: last, cell: SNAP_LAYOUTS[last].cells.length - 1 }, 1)
    ).toEqual({ layout: 0, cell: 0 });
    expect(stepCell({ layout: 0, cell: 0 }, -1)).toEqual({
      layout: last,
      cell: SNAP_LAYOUTS[last].cells.length - 1,
    });
  });
});
