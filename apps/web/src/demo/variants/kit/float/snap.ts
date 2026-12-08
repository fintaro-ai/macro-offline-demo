/**
 * What a window's edges snap to while it is dragged or resized, as pure
 * functions of the other windows' boxes. Kit-agnostic, like the rest of
 * `float/`.
 *
 * - Magnets: within `MAGNET_DISTANCE` a moved or resized edge lines up with
 *   the desk's inset, with another window's edge (aligned), or beside
 *   another window with the snap gap between them. The lines it matched
 *   are returned so the desk can draw them.
 * - Neighbour zones: next to a window snapped into a half or quarter, the
 *   free zone beside it takes a dragged window from `NEIGHBOUR_REACH` away,
 *   not only at the desk's edge.
 */
import {
  constrain,
  DESK_INSET,
  type DragPolicy,
  dragZoneAt,
  MIN_HEIGHT,
  MIN_WIDTH,
  type Point,
  type Rect,
  type ResizeEdge,
  type Size,
  SNAP_GAP,
  type SnapZone,
} from './geometry';
import { zoneIsFree } from './placement';

/** An edge this close to a target (pixels) is pulled onto it. */
export const MAGNET_DISTANCE = 12;

/** How far from a snapped window's edge its free neighbour zone takes a drag. */
export const NEIGHBOUR_REACH = 72;

/** Where the lines a magnet matched are, on the desk (pixels). */
export type Guides = { x?: number; y?: number };

export type Magnet = { rect: Rect; guides: Guides };

type Axis = 'x' | 'y';

type Edge = 'low' | 'high';

const lowOf = (rect: Rect, axis: Axis) => (axis === 'x' ? rect.left : rect.top);

const sizeOf = (rect: Rect, axis: Axis) =>
  axis === 'x' ? rect.width : rect.height;

/** Whether two boxes share some of the other axis, so they can sit side by side. */
function sharesCross(a: Rect, b: Rect, axis: Axis): boolean {
  const cross: Axis = axis === 'x' ? 'y' : 'x';
  return (
    lowOf(a, cross) < lowOf(b, cross) + sizeOf(b, cross) &&
    lowOf(b, cross) < lowOf(a, cross) + sizeOf(a, cross)
  );
}

/**
 * Where a box's low and high edge may sit on `axis`: the desk's inset, every
 * other window's matching edge, and beside it with the gap, when they face
 * each other.
 */
function targetsOf(
  box: Rect,
  peers: readonly Rect[],
  desk: Size,
  axis: Axis
): Record<Edge, number[]> {
  const extent = axis === 'x' ? desk.width : desk.height;
  const targets: Record<Edge, number[]> = {
    low: [DESK_INSET],
    high: [extent - DESK_INSET],
  };
  for (const peer of peers) {
    const peerLow = lowOf(peer, axis);
    const peerHigh = peerLow + sizeOf(peer, axis);
    targets.low.push(peerLow);
    targets.high.push(peerHigh);
    if (!sharesCross(box, peer, axis)) continue;
    targets.low.push(peerHigh + SNAP_GAP);
    targets.high.push(peerLow - SNAP_GAP);
  }
  return targets;
}

type Pull = { delta: number; at: number };

/** The closest target within the magnet's reach for the given edges of `box`. */
function pullOf(
  box: Rect,
  peers: readonly Rect[],
  desk: Size,
  axis: Axis,
  edges: readonly Edge[]
): Pull | undefined {
  const targets = targetsOf(box, peers, desk, axis);
  let best: Pull | undefined;
  for (const edge of edges) {
    const value = lowOf(box, axis) + (edge === 'high' ? sizeOf(box, axis) : 0);
    for (const at of targets[edge]) {
      const delta = at - value;
      if (Math.abs(delta) > MAGNET_DISTANCE) continue;
      if (!best || Math.abs(delta) < Math.abs(best.delta)) best = { delta, at };
    }
  }
  return best;
}

/**
 * A box being moved, pulled onto the nearest lines of the desk and the other
 * windows (`peers`, as drawn) within `MAGNET_DISTANCE`, each axis on its own.
 */
export function magnetMove(
  box: Rect,
  peers: readonly Rect[],
  desk: Size
): Magnet {
  const x = pullOf(box, peers, desk, 'x', ['low', 'high']);
  const y = pullOf(box, peers, desk, 'y', ['low', 'high']);
  const rect = constrain(
    {
      ...box,
      left: box.left + (x?.delta ?? 0),
      top: box.top + (y?.delta ?? 0),
    },
    desk
  );
  return { rect, guides: { x: x?.at, y: y?.at } };
}

/**
 * A box being resized from `edge`: only the edges the pointer moves are pulled
 * onto the lines of the desk and the other windows, never below the minimum
 * size.
 */
export function magnetResize(
  box: Rect,
  edge: ResizeEdge,
  peers: readonly Rect[],
  desk: Size
): Magnet {
  const guides: Guides = {};
  let { left, top, width, height } = box;
  const minWidth = Math.min(MIN_WIDTH, desk.width);
  const minHeight = Math.min(MIN_HEIGHT, desk.height);
  if (edge.includes('e')) {
    const pull = pullOf(box, peers, desk, 'x', ['high']);
    if (pull && width + pull.delta >= minWidth) {
      width += pull.delta;
      guides.x = pull.at;
    }
  }
  if (edge.includes('w')) {
    const pull = pullOf(box, peers, desk, 'x', ['low']);
    if (pull && width - pull.delta >= minWidth) {
      left += pull.delta;
      width -= pull.delta;
      guides.x = pull.at;
    }
  }
  if (edge.includes('s')) {
    const pull = pullOf(box, peers, desk, 'y', ['high']);
    if (pull && height + pull.delta >= minHeight) {
      height += pull.delta;
      guides.y = pull.at;
    }
  }
  if (edge.includes('n')) {
    const pull = pullOf(box, peers, desk, 'y', ['low']);
    if (pull && height - pull.delta >= minHeight) {
      top += pull.delta;
      height -= pull.delta;
      guides.y = pull.at;
    }
  }
  return { rect: { left, top, width, height }, guides };
}

/** A window snapped into a zone, as drawn. */
export type SnappedPeer = { zone: SnapZone; rect: Rect };

/** The side of a snapped window the zone beside it touches. */
type Side = 'left' | 'right' | 'top' | 'bottom';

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

/** The strip of `NEIGHBOUR_REACH` (and the gap) along one side of a box, outside it. */
function stripBeside(box: Rect, side: Side): Rect {
  const depth = SNAP_GAP + NEIGHBOUR_REACH;
  if (side === 'right')
    return { ...box, left: box.left + box.width, width: depth };
  if (side === 'left') return { ...box, left: box.left - depth, width: depth };
  if (side === 'bottom')
    return { ...box, top: box.top + box.height, height: depth };
  return { ...box, top: box.top - depth, height: depth };
}

const holds = (box: Rect, point: Point) =>
  point.x >= box.left &&
  point.x <= box.left + box.width &&
  point.y >= box.top &&
  point.y <= box.top + box.height;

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

/**
 * The free zone next to a snapped window that a drag at `point` snaps to: the
 * pointer within `NEIGHBOUR_REACH` of the snapped window's shared edge, along
 * it. A free quarter widens to its free half. Nothing when the zone is taken.
 */
export function neighbourZoneAt(
  point: Point,
  peers: readonly SnappedPeer[],
  desk: Size
): SnapZone | undefined {
  const taken = peers.map((peer) => peer.rect);
  for (const peer of peers) {
    for (const { zone, side } of NEIGHBOURS[peer.zone] ?? []) {
      if (!holds(stripBeside(peer.rect, side), point)) continue;
      if (!zoneIsFree(zone, taken, desk)) continue;
      return widenZone(zone, taken, desk);
    }
  }
  return undefined;
}

/**
 * The zone a drag at `point` snaps to: the desk's edges and corners as
 * `dragZoneAt` has them, else the free zone beside a snapped window. Where
 * only halves are allowed a quarter counts as its side.
 */
export function dragZoneFor(
  policy: DragPolicy,
  point: Point,
  desk: Size,
  peers: readonly SnappedPeer[]
): SnapZone | undefined {
  const edge = dragZoneAt(policy, point, desk);
  if (edge || policy === 'none') return edge;
  const near = neighbourZoneAt(point, peers, desk);
  if (!near || policy === 'free') return near;
  if (near === 'tl' || near === 'bl') return 'left';
  if (near === 'tr' || near === 'br') return 'right';
  return near;
}
