/**
 * The snap layouts the maximize button offers, pure data over the kit
 * layer's snap zones: every cell is one `snap` window op for the window the
 * button belongs to. The kit's zones are halves, quarters and the whole
 * desk, so the "columns" layout is a main half beside a stack of two
 * quarters, never a real third.
 */
import type { SnapZone } from '../kit/float/geometry';

/** A cell of a layout's picture, as shares of the picture (0…1). */
export type SnapCell = {
  zone: SnapZone;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type SnapLayoutId = 'full' | 'halves' | 'columns' | 'quarters';

export type SnapLayout = { id: SnapLayoutId; cells: readonly SnapCell[] };

export const SNAP_LAYOUTS: readonly SnapLayout[] = [
  {
    id: 'full',
    cells: [{ zone: 'max', x: 0, y: 0, width: 1, height: 1 }],
  },
  {
    id: 'halves',
    cells: [
      { zone: 'left', x: 0, y: 0, width: 0.5, height: 1 },
      { zone: 'right', x: 0.5, y: 0, width: 0.5, height: 1 },
    ],
  },
  {
    id: 'columns',
    cells: [
      { zone: 'left', x: 0, y: 0, width: 0.5, height: 1 },
      { zone: 'tr', x: 0.5, y: 0, width: 0.5, height: 0.5 },
      { zone: 'br', x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
    ],
  },
  {
    id: 'quarters',
    cells: [
      { zone: 'tl', x: 0, y: 0, width: 0.5, height: 0.5 },
      { zone: 'tr', x: 0.5, y: 0, width: 0.5, height: 0.5 },
      { zone: 'bl', x: 0, y: 0.5, width: 0.5, height: 0.5 },
      { zone: 'br', x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
    ],
  },
];

/** Every zone the layouts reach, each once, in layout order. */
export function layoutZones(): SnapZone[] {
  const zones: SnapZone[] = [];
  for (const layout of SNAP_LAYOUTS)
    for (const cell of layout.cells)
      if (!zones.includes(cell.zone)) zones.push(cell.zone);
  return zones;
}

/**
 * The next cell from `current` among all cells in reading order, wrapping
 * (the keyboard's way through the flyout).
 */
export function stepCell(
  current: { layout: number; cell: number } | undefined,
  step: 1 | -1
): { layout: number; cell: number } {
  const flat = SNAP_LAYOUTS.flatMap((layout, layoutIndex) =>
    layout.cells.map((_, cell) => ({ layout: layoutIndex, cell }))
  );
  if (!current) return step === 1 ? flat[0] : flat[flat.length - 1];
  const index = flat.findIndex(
    (each) => each.layout === current.layout && each.cell === current.cell
  );
  return flat[(index + step + flat.length) % flat.length];
}
