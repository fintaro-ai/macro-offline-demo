/**
 * Where a kit's floating windows go, as pure functions of the desk (the
 * frame's area) and a window's box. Kit-agnostic: `float-store.ts` keeps the
 * arrangement, `floating-splits.tsx` draws it. Boxes are pixels of the desk;
 * `toFraction` / `fromFraction` turn them into shares of it for saving and
 * for the page (`VARIANT_WINDOWS`), so an arrangement follows a resize.
 */

export type Rect = { left: number; top: number; width: number; height: number };

export type Size = { width: number; height: number };

export type Point = { x: number; y: number };

/** A box as shares of the desk (0…1). */
export type Fraction = Rect;

/**
 * Where a window can snap: the whole desk (`max`), a half, or a quarter
 * (`tl` top left, `tr`, `bl`, `br`).
 */
export type SnapZone = 'max' | 'left' | 'right' | 'tl' | 'tr' | 'bl' | 'br';

export const SNAP_ZONES: readonly SnapZone[] = [
  'max',
  'left',
  'right',
  'tl',
  'tr',
  'bl',
  'br',
];

/** The smallest window: Macro's narrow layouts take it. */
export const MIN_WIDTH = 420;
export const MIN_HEIGHT = 320;

/** The height of a window's title bar. */
export const TITLE_HEIGHT = 36;

/** How much of a title bar always stays on the desk, sideways. */
export const TITLE_KEEP = 48;

/** The margin a maximized or snapped window keeps from the desk's edge. */
export const DESK_INSET = 8;

/** The gap between snapped windows. */
export const SNAP_GAP = 8;

/** How far each new window moves right and down from the one before. */
export const CASCADE_STEP = 28;

/** Below this desk width a new window opens maximized. */
export const OPEN_MAXIMIZED_BELOW = 1280;

/** A pointer this close to the top, left or right edge snaps. */
export const SNAP_EDGE = 16;

/** A pointer inside this square at a corner snaps to its quarter. */
export const SNAP_CORNER = 48;

/** The overview grid's most columns. */
export const OVERVIEW_MAX_COLUMNS = 4;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * Keeps a window usable on the desk: at least the minimum size (or the
 * desk's, when that is smaller), no larger than the desk, its title bar
 * inside the desk from the top and at least `TITLE_KEEP` of it sideways.
 */
export function constrain(rect: Rect, desk: Size): Rect {
  const width = clamp(
    rect.width,
    Math.min(MIN_WIDTH, desk.width),
    Math.max(1, desk.width)
  );
  const height = clamp(
    rect.height,
    Math.min(MIN_HEIGHT, desk.height),
    Math.max(1, desk.height)
  );
  const left = clamp(
    rect.left,
    Math.min(0, TITLE_KEEP - width),
    Math.max(0, desk.width - TITLE_KEEP)
  );
  const top = clamp(rect.top, 0, Math.max(0, desk.height - TITLE_HEIGHT));
  return { left, top, width, height };
}

/** `rect` as shares of the desk. */
export function toFraction(rect: Rect, desk: Size): Fraction {
  const width = Math.max(1, desk.width);
  const height = Math.max(1, desk.height);
  return {
    left: rect.left / width,
    top: rect.top / height,
    width: rect.width / width,
    height: rect.height / height,
  };
}

/** Shares of the desk as a box on it, kept usable. */
export function fromFraction(fraction: Fraction, desk: Size): Rect {
  return constrain(
    {
      left: fraction.left * desk.width,
      top: fraction.top * desk.height,
      width: fraction.width * desk.width,
      height: fraction.height * desk.height,
    },
    desk
  );
}

/** The whole desk, less the inset. */
export function maximizedRect(desk: Size): Rect {
  return {
    left: DESK_INSET,
    top: DESK_INSET,
    width: Math.max(1, desk.width - 2 * DESK_INSET),
    height: Math.max(1, desk.height - 2 * DESK_INSET),
  };
}

/**
 * The first window on an empty desk: centred, 72 % of the desk's width
 * (760 to 1280 px, never wider than the desk) and 84 % of its height.
 */
export function firstRect(desk: Size): Rect {
  const room = maximizedRect(desk);
  const width = Math.min(room.width, clamp(desk.width * 0.72, 760, 1280));
  const height = Math.min(room.height, desk.height * 0.84);
  return constrain(
    {
      left: (desk.width - width) / 2,
      top: (desk.height - height) / 2,
      width,
      height,
    },
    desk
  );
}

/**
 * The next window after `from`: `CASCADE_STEP` right and down, the same
 * size; back where the first window starts once it would leave the desk.
 */
export function cascade(from: Rect, desk: Size): Rect {
  const next = {
    ...from,
    left: from.left + CASCADE_STEP,
    top: from.top + CASCADE_STEP,
  };
  const fits =
    next.left + next.width <= desk.width &&
    next.top + next.height <= desk.height;
  if (fits) return constrain(next, desk);
  const start = firstRect(desk);
  return constrain({ ...from, left: start.left, top: start.top }, desk);
}

/** The zone a window dragged with the pointer at `point` snaps to, if any. */
export function snapZoneAt(point: Point, desk: Size): SnapZone | undefined {
  const nearLeft = point.x <= SNAP_CORNER;
  const nearRight = point.x >= desk.width - SNAP_CORNER;
  const nearTop = point.y <= SNAP_CORNER;
  const nearBottom = point.y >= desk.height - SNAP_CORNER;
  if (nearTop && nearLeft) return 'tl';
  if (nearTop && nearRight) return 'tr';
  if (nearBottom && nearLeft) return 'bl';
  if (nearBottom && nearRight) return 'br';
  if (point.y <= SNAP_EDGE) return 'max';
  if (point.x <= SNAP_EDGE) return 'left';
  if (point.x >= desk.width - SNAP_EDGE) return 'right';
  return undefined;
}

/** The box a snap zone gives a window, with the inset and gaps. */
export function snapRect(zone: SnapZone, desk: Size): Rect {
  const room = maximizedRect(desk);
  if (zone === 'max') return room;
  const halfWidth = (room.width - SNAP_GAP) / 2;
  const halfHeight = (room.height - SNAP_GAP) / 2;
  const right = room.left + halfWidth + SNAP_GAP;
  const bottom = room.top + halfHeight + SNAP_GAP;
  if (zone === 'left') return { ...room, width: halfWidth };
  if (zone === 'right') return { ...room, left: right, width: halfWidth };
  const quarter = { width: halfWidth, height: halfHeight };
  if (zone === 'tl') return { ...quarter, left: room.left, top: room.top };
  if (zone === 'tr') return { ...quarter, left: right, top: room.top };
  if (zone === 'bl') return { ...quarter, left: room.left, top: bottom };
  return { ...quarter, left: right, top: bottom };
}

/** `box` scaled to fit `cell` with its own aspect ratio, centred in it. */
export function fitBox(box: Size, cell: Rect): Rect {
  const scale = Math.min(
    cell.width / Math.max(1, box.width),
    cell.height / Math.max(1, box.height)
  );
  const width = box.width * scale;
  const height = box.height * scale;
  return {
    left: cell.left + (cell.width - width) / 2,
    top: cell.top + (cell.height - height) / 2,
    width,
    height,
  };
}

/** `count` equal cells over `area`, `columns` wide, `gap` apart. */
function gridCells(
  count: number,
  columns: number,
  area: Rect,
  gap: number
): Rect[] {
  const rows = Math.max(1, Math.ceil(count / columns));
  const width = (area.width - gap * (columns - 1)) / columns;
  const height = (area.height - gap * (rows - 1)) / rows;
  return Array.from({ length: count }, (_, index) => ({
    left: area.left + (index % columns) * (width + gap),
    top: area.top + Math.floor(index / columns) * (height + gap),
    width,
    height,
  }));
}

/**
 * The overview's cells for `count` windows: a grid of at most four columns,
 * as square as the count allows, with room under each cell for a caption.
 */
export function overviewRects(count: number, desk: Size): Rect[] {
  if (count <= 0) return [];
  const columns = Math.min(OVERVIEW_MAX_COLUMNS, Math.ceil(Math.sqrt(count)));
  const pad = 32;
  const area = {
    left: pad,
    top: pad,
    width: Math.max(1, desk.width - 2 * pad),
    height: Math.max(1, desk.height - 2 * pad),
  };
  return gridCells(count, columns, area, 24);
}

/**
 * Boxes that tile `count` windows over the desk: one maximized, two as
 * halves, three as a left half and two right quarters, four as quarters,
 * more as a grid.
 */
export function tileRects(count: number, desk: Size): Rect[] {
  if (count <= 0) return [];
  if (count === 1) return [snapRect('max', desk)];
  if (count === 2) return [snapRect('left', desk), snapRect('right', desk)];
  if (count === 3)
    return [snapRect('left', desk), snapRect('tr', desk), snapRect('br', desk)];
  if (count === 4)
    return [
      snapRect('tl', desk),
      snapRect('tr', desk),
      snapRect('bl', desk),
      snapRect('br', desk),
    ];
  const columns = Math.ceil(Math.sqrt(count));
  return gridCells(count, columns, maximizedRect(desk), SNAP_GAP);
}

/** Whether two boxes are the same, to the pixel. */
export function sameRect(a: Rect, b: Rect): boolean {
  return (
    Math.round(a.left) === Math.round(b.left) &&
    Math.round(a.top) === Math.round(b.top) &&
    Math.round(a.width) === Math.round(b.width) &&
    Math.round(a.height) === Math.round(b.height)
  );
}
