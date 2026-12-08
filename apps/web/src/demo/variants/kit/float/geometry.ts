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
export const SNAP_EDGE = 24;

/** A pointer inside this square at a corner snaps to its quarter. */
export const SNAP_CORNER = 64;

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
 * The columns of the grid that tiles more than four windows: as square as
 * the count allows, never so many that a cell is narrower than a window may be.
 */
export function tileColumns(count: number, desk: Size): number {
  const room = maximizedRect(desk);
  const fitting = Math.floor((room.width + SNAP_GAP) / (MIN_WIDTH + SNAP_GAP));
  return Math.max(1, Math.min(Math.ceil(Math.sqrt(count)), fitting));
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
  return gridCells(
    count,
    tileColumns(count, desk),
    maximizedRect(desk),
    SNAP_GAP
  );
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

/** An edge or corner a window is resized from. */
export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export const RESIZE_EDGES: readonly ResizeEdge[] = [
  'n',
  's',
  'e',
  'w',
  'ne',
  'nw',
  'se',
  'sw',
];

export type ResizeOptions = {
  /** Keep the start box's aspect ratio (Shift). */
  keepAspect?: boolean;
  /** Grow and shrink around the centre (Alt). */
  fromCenter?: boolean;
};

/**
 * Where the fixed side sits on one axis: the low edge (`start`), the high
 * edge (`end`) or the centre.
 */
type Anchor = 'start' | 'end' | 'center';

/** The room on one axis a box anchored at `anchor` can grow into. */
function room(anchor: Anchor, low: number, high: number, extent: number) {
  if (anchor === 'start') return extent - Math.max(0, low);
  if (anchor === 'end') return Math.min(extent, high);
  const centre = (low + high) / 2;
  return 2 * Math.max(0, Math.min(centre, extent - centre));
}

/** The low edge of a box `size` long, anchored as `anchor` was. */
function lowEdge(anchor: Anchor, low: number, high: number, size: number) {
  if (anchor === 'start') return low;
  if (anchor === 'end') return high - size;
  return (low + high) / 2 - size / 2;
}

/**
 * `start` resized from `edge` by the pointer's `delta`: the opposite side
 * stays put (the centre with `fromCenter`), the box keeps the minimum size
 * and stays on the desk, and with `keepAspect` it keeps its proportions.
 */
export function resizeRect(
  start: Rect,
  edge: ResizeEdge,
  delta: Point,
  desk: Size,
  options: ResizeOptions = {}
): Rect {
  const east = edge.includes('e');
  const west = edge.includes('w');
  const north = edge.includes('n');
  const south = edge.includes('s');
  const horizontal = east || west;
  const vertical = north || south;
  const factor = options.fromCenter ? 2 : 1;
  let width = start.width + (east ? delta.x : west ? -delta.x : 0) * factor;
  let height = start.height + (south ? delta.y : north ? -delta.y : 0) * factor;
  const ratio = start.width / Math.max(1, start.height);
  if (options.keepAspect) {
    const growX = Math.abs(width / Math.max(1, start.width) - 1);
    const growY = Math.abs(height / Math.max(1, start.height) - 1);
    if (horizontal && (!vertical || growX >= growY)) height = width / ratio;
    else width = height * ratio;
  }
  // The fixed side; an axis that follows only for the aspect grows around
  // its centre.
  const anchorX: Anchor = options.fromCenter
    ? 'center'
    : west
      ? 'end'
      : east
        ? 'start'
        : 'center';
  const anchorY: Anchor = options.fromCenter
    ? 'center'
    : north
      ? 'end'
      : south
        ? 'start'
        : 'center';
  const right = start.left + start.width;
  const bottom = start.top + start.height;
  const maxWidth = Math.max(
    1,
    room(anchorX, start.left, right, desk.width),
    Math.min(start.width, desk.width)
  );
  const maxHeight = Math.max(
    1,
    room(anchorY, start.top, bottom, desk.height),
    Math.min(start.height, desk.height)
  );
  const minWidth = Math.min(MIN_WIDTH, desk.width, maxWidth);
  const minHeight = Math.min(MIN_HEIGHT, desk.height, maxHeight);
  if (options.keepAspect) {
    const shrink = Math.min(1, maxWidth / width, maxHeight / height);
    const grow = Math.max(1, minWidth / width, minHeight / height);
    const scale = shrink < 1 ? shrink : grow;
    width *= scale;
    height *= scale;
  }
  width = clamp(width, minWidth, maxWidth);
  height = clamp(height, minHeight, maxHeight);
  return {
    left: lowEdge(anchorX, start.left, right, width),
    top: lowEdge(anchorY, start.top, bottom, height),
    width,
    height,
  };
}

/** `start` moved by the pointer's `delta`, kept usable on the desk. */
export function moveRect(start: Rect, delta: Point, desk: Size): Rect {
  return constrain(
    { ...start, left: start.left + delta.x, top: start.top + delta.y },
    desk
  );
}

/**
 * The free box a maximized or snapped window gets back when a drag pulls it
 * out: `free`'s size under the pointer at `grab`, holding the same share of
 * the title bar as the pointer held of `current`'s, at `current`'s height
 * offset.
 */
export function unsnapRect(
  free: Size,
  current: Rect,
  grab: Point,
  desk: Size
): Rect {
  const share = (grab.x - current.left) / Math.max(1, current.width);
  const offsetY = clamp(grab.y - current.top, 0, TITLE_HEIGHT);
  return constrain(
    {
      left: grab.x - share * free.width,
      top: grab.y - offsetY,
      width: free.width,
      height: free.height,
    },
    desk
  );
}

/**
 * How far a window slides to leave the desk for "show desktop": toward the
 * nearest edge, just past it.
 */
export function awayOffset(rect: Rect, desk: Size): Point {
  const toLeft = rect.left + rect.width;
  const toRight = desk.width - rect.left;
  const toTop = rect.top + rect.height;
  const toBottom = desk.height - rect.top;
  const nearest = Math.min(toLeft, toRight, toTop, toBottom);
  if (nearest === toLeft) return { x: -toLeft, y: 0 };
  if (nearest === toRight) return { x: toRight, y: 0 };
  if (nearest === toTop) return { x: 0, y: -toTop };
  return { x: 0, y: toBottom };
}

/** The room under an overview cell for the window's caption. */
export const OVERVIEW_CAPTION = 32;

/** Where a window of `rect`'s size shows in its overview `cell`. */
export function overviewBox(rect: Rect, cell: Rect): Rect {
  return fitBox(rect, {
    ...cell,
    height: Math.max(1, cell.height - OVERVIEW_CAPTION),
  });
}

/**
 * What a pointer may do to windows at a page width: move and resize them
 * freely (desktop), only drag them into the halves or the whole desk
 * (wide tablets), or nothing (narrow tablets, where every window fills the
 * desk).
 */
export type DragPolicy = 'free' | 'halves' | 'none';

/** From this page width windows move and resize freely. */
export const FREE_DRAG_MIN_WIDTH = 1200;

/** From this page width a drag can snap a window to a half. */
export const HALVES_DRAG_MIN_WIDTH = 1024;

export function dragPolicy(pageWidth: number): DragPolicy {
  if (pageWidth >= FREE_DRAG_MIN_WIDTH) return 'free';
  if (pageWidth >= HALVES_DRAG_MIN_WIDTH) return 'halves';
  return 'none';
}

/**
 * The zone a drag at `point` snaps to under `policy`: any zone when free;
 * the halves or the whole desk when only halves are allowed (a corner
 * counts as its side).
 */
export function dragZoneAt(
  policy: DragPolicy,
  point: Point,
  desk: Size
): SnapZone | undefined {
  if (policy === 'none') return undefined;
  const zone = snapZoneAt(point, desk);
  if (policy === 'free' || !zone) return zone;
  if (zone === 'tl' || zone === 'bl') return 'left';
  if (zone === 'tr' || zone === 'br') return 'right';
  return zone;
}
