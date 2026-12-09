/**
 * Where a new window goes on a desk that already has windows, as pure
 * functions of the boxes on it. Kit-agnostic, like the rest of `float/`.
 *
 * The rule: a new window steps on from the one in front (the cascade) as
 * long as that never hides much of another window's title bar; otherwise it
 * shrinks a little so the cascade still fits, then looks for the nearest
 * spot that keeps every title bar usable, then anywhere on the desk, and
 * last for the spot that hides the least. A desk with a snapped window and
 * a free half or quarter opens the new window there instead.
 */
import {
  CASCADE_STEP,
  constrain,
  firstRect,
  MIN_HEIGHT,
  MIN_WIDTH,
  maximizedRect,
  type Point,
  type Rect,
  type Size,
  SNAP_GAP,
  type SnapZone,
  snapRect,
  TITLE_HEIGHT,
  tileColumns,
  tileRects,
} from './geometry';

/** The share of a window's title bar a newer window may hide. */
export const TITLE_COVER_MAX = 0.35;

/** The grid the search for a free spot walks, in pixels. */
export const PLACE_GRID = 14;

/** Sizes a new window may take, as shares of the one it steps on from. */
export const PLACE_SCALES: readonly number[] = [1, 0.85, 0.72, 0.6];

/** How far from the cascade's next step the first search looks. */
export const PLACE_NEAR = 4 * CASCADE_STEP;

/** A zone counts as free while windows cover at most this share of it. */
export const ZONE_FREE_MAX = 0.05;

/** The order snapped zones are offered to a new window: the big ones first. */
const ZONE_ORDER: readonly SnapZone[] = [
  'right',
  'left',
  'tr',
  'br',
  'tl',
  'bl',
];

/** The area two boxes share. */
export function overlapArea(a: Rect, b: Rect): number {
  const width =
    Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const height =
    Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

/** The share (0…1) of `other`'s title bar that a window at `cover` hides. */
export function titleCovered(cover: Rect, other: Rect): number {
  const strip: Rect = {
    left: other.left,
    top: other.top,
    width: other.width,
    height: Math.min(TITLE_HEIGHT, other.height),
  };
  return overlapArea(cover, strip) / Math.max(1, strip.width * strip.height);
}

/** Whether a window in front at `rect` leaves every title bar in `others` usable. */
export function titleSafe(rect: Rect, others: readonly Rect[]): boolean {
  return others.every((other) => titleCovered(rect, other) <= TITLE_COVER_MAX);
}

/** The values 0, `PLACE_GRID`, … up to `max`, and `max` itself. */
function ticks(max: number): number[] {
  const list: number[] = [];
  for (let value = 0; value < max; value += PLACE_GRID) list.push(value);
  list.push(Math.max(0, max));
  return list;
}

/** `seed`'s size times `scale`, kept usable on the desk. */
function scaledSize(seed: Rect, scale: number, desk: Size): Size {
  const box = constrain(
    {
      left: 0,
      top: 0,
      width: seed.width * scale,
      height: seed.height * scale,
    },
    desk
  );
  return { width: box.width, height: box.height };
}

/**
 * Where the cascade puts a window of `size` after `seed`: one step right and
 * down, or back at the first window's corner once that would leave the desk.
 */
function cascadeAnchor(seed: Rect, size: Size, desk: Size): Point {
  const left = seed.left + CASCADE_STEP;
  const top = seed.top + CASCADE_STEP;
  if (left + size.width <= desk.width && top + size.height <= desk.height)
    return { x: left, y: top };
  const start = firstRect(desk);
  return { x: start.left, y: start.top };
}

/**
 * The grid spot closest to `anchor` (within `reach`, or anywhere) where a box
 * of `size` leaves every title bar in `others` usable; ties go to the
 * earlier spot, top to bottom, left to right.
 */
function nearestSafe(
  size: Size,
  anchor: Point,
  others: readonly Rect[],
  desk: Size,
  reach: number
): Rect | undefined {
  let best: Rect | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const top of ticks(desk.height - size.height)) {
    for (const left of ticks(desk.width - size.width)) {
      const distance = Math.hypot(left - anchor.x, top - anchor.y);
      if (distance >= bestDistance) continue;
      if (Math.max(Math.abs(left - anchor.x), Math.abs(top - anchor.y)) > reach)
        continue;
      const rect = { left, top, ...size };
      if (!titleSafe(rect, others)) continue;
      best = rect;
      bestDistance = distance;
    }
  }
  return best;
}

/** The spot where a window of `size` hides the least of what is there. */
function leastCovering(
  size: Size,
  anchor: Point,
  others: readonly Rect[],
  desk: Size
): Rect {
  let best = constrain({ left: anchor.x, top: anchor.y, ...size }, desk);
  let bestCost = Number.POSITIVE_INFINITY;
  const area = Math.max(1, size.width * size.height);
  for (const top of ticks(desk.height - size.height)) {
    for (const left of ticks(desk.width - size.width)) {
      const rect = { left, top, ...size };
      let cost = Math.hypot(left - anchor.x, top - anchor.y) * 1e-6;
      for (const other of others)
        cost += titleCovered(rect, other) * 4 + overlapArea(rect, other) / area;
      if (cost >= bestCost) continue;
      best = rect;
      bestCost = cost;
    }
  }
  return best;
}

/**
 * The box for a new window in front of `others` (every shown window), stepping
 * on from `seed` (the front window's free box). It is the cascade's next step
 * when that keeps every title bar usable, so a desk of a few windows cascades
 * as it always did.
 */
export function openRect(
  seed: Rect,
  others: readonly Rect[],
  desk: Size
): Rect {
  const tries = PLACE_SCALES.map((scale) => {
    const size = scaledSize(seed, scale, desk);
    return { size, anchor: cascadeAnchor(seed, size, desk) };
  });
  // The cascade's next step, at the full size and then a little smaller so
  // that it still fits; else the nearest spot to it, else any spot.
  for (const { size, anchor } of tries) {
    const step = constrain({ left: anchor.x, top: anchor.y, ...size }, desk);
    if (titleSafe(step, others)) return step;
  }
  for (const { size, anchor } of tries) {
    const near = nearestSafe(size, anchor, others, desk, PLACE_NEAR);
    if (near) return near;
  }
  for (const { size, anchor } of tries) {
    const far = nearestSafe(
      size,
      anchor,
      others,
      desk,
      Number.POSITIVE_INFINITY
    );
    if (far) return far;
  }
  const [first] = tries;
  if (!first) return firstRect(desk);
  return leastCovering(first.size, first.anchor, others, desk);
}

/** `count` boxes, each stepping on from the one before without hiding its title bar. */
export function cascadeRects(count: number, desk: Size): Rect[] {
  if (count <= 0) return [];
  const rects = [firstRect(desk)];
  while (rects.length < count) {
    const last = rects[rects.length - 1] ?? firstRect(desk);
    rects.push(openRect(last, rects, desk));
  }
  return rects;
}

/** A window on the desk: its box and the zone it is snapped to. */
export type Peer = { rect: Rect; snap: SnapZone | 'none' };

/** Whether windows cover (almost) none of `zone`, which must be big enough for a window. */
export function zoneIsFree(
  zone: SnapZone,
  taken: readonly Rect[],
  desk: Size
): boolean {
  const box = snapRect(zone, desk);
  if (box.width < MIN_WIDTH || box.height < MIN_HEIGHT) return false;
  const area = box.width * box.height;
  return taken.every((rect) => overlapArea(rect, box) / area <= ZONE_FREE_MAX);
}

/** The side of a snapped window that the zone beside it touches. */
export type Side = 'left' | 'right' | 'top' | 'bottom';

/** For each zone: the zones touching it, and the side of it they touch. */
const NEIGHBOURS: Partial<
  Record<SnapZone, readonly { zone: SnapZone; side: Side }[]>
> = {
  left: [{ zone: 'right', side: 'right' }],
  right: [{ zone: 'left', side: 'left' }],
  tl: [
    { zone: 'tr', side: 'right' },
    { zone: 'bl', side: 'bottom' },
  ],
  tr: [
    { zone: 'tl', side: 'left' },
    { zone: 'br', side: 'bottom' },
  ],
  bl: [
    { zone: 'br', side: 'right' },
    { zone: 'tl', side: 'top' },
  ],
  br: [
    { zone: 'bl', side: 'left' },
    { zone: 'tr', side: 'top' },
  ],
};

/** A free quarter becomes the free half it is part of. */
function widenZone(
  zone: SnapZone,
  taken: readonly Rect[],
  desk: Size
): SnapZone {
  const half =
    zone === 'tl' || zone === 'bl'
      ? 'left'
      : zone === 'tr' || zone === 'br'
        ? 'right'
        : undefined;
  return half && zoneIsFree(half, taken, desk) ? half : zone;
}

/** A free zone beside a snapped window, and the side of that window it touches. */
export type NeighbourOffer = { peer: Peer; side: Side; zone: SnapZone };

/**
 * The one definition of "a free zone next to a snapped window", shared by a
 * new window (`freeZoneFor`) and a drag (`neighbourZoneAt` in `snap.ts`), so
 * both see the same geometry: for each snapped window, the zones that touch
 * it and that no window covers (`peers` is every window shown, free ones
 * included), a free quarter widened to its free half.
 */
export function neighbourOffers(
  peers: readonly Peer[],
  desk: Size
): NeighbourOffer[] {
  const taken = peers.map((peer) => peer.rect);
  const offers: NeighbourOffer[] = [];
  for (const peer of peers) {
    if (peer.snap === 'none') continue;
    for (const { zone, side } of NEIGHBOURS[peer.snap] ?? []) {
      if (!zoneIsFree(zone, taken, desk)) continue;
      offers.push({ peer, side, zone: widenZone(zone, taken, desk) });
    }
  }
  return offers;
}

/**
 * The half or quarter a new window takes: only when a window is snapped
 * already (someone is arranging the desk by zones) and a zone beside one is
 * free: the zones a drag could snap to as well (`neighbourOffers`).
 */
export function freeZoneFor(
  peers: readonly Peer[],
  desk: Size
): SnapZone | undefined {
  const offered = new Set(neighbourOffers(peers, desk).map((o) => o.zone));
  return ZONE_ORDER.find((zone) => offered.has(zone));
}

/**
 * Boxes that tile `count` windows (see `tileRects`); more than the desk has
 * room for at the minimum window size cascade instead of shrinking below it.
 */
export function tileLayout(count: number, desk: Size): Rect[] {
  if (count <= 4) return tileRects(count, desk);
  const rows = Math.ceil(count / tileColumns(count, desk));
  const needed = rows * MIN_HEIGHT + (rows - 1) * SNAP_GAP;
  if (needed > maximizedRect(desk).height) return cascadeRects(count, desk);
  return tileRects(count, desk);
}
