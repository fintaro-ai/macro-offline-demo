/**
 * How the live agent's cursor and effects move: the flight between two
 * points, the trail behind a fast cursor, numbers that count up, and how
 * long a card stays. Pure: positions and times in, positions and values out.
 */

export type Point = { x: number; y: number };

export type Flight = {
  from: Point;
  to: Point;
  /** The point the path bows towards. */
  control: Point;
  /** At speed 1. */
  durationMs: number;
};

const MIN_FLIGHT_MS = 240;
const MAX_FLIGHT_MS = 1050;
/** A hop of this length takes about twice the shortest flight. */
const FLIGHT_REFERENCE_DISTANCE = 90;
const FLIGHT_MS_PER_DOUBLING = 170;
/** How far the path bows away from the straight line, as a share of its length. */
const BOW = 0.16;
/** A long flight bows no further than this, so it never leaves the window. */
const MAX_BOW = 90;

export function distance(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/**
 * How long a flight takes: longer for a longer way, but less than in
 * proportion (a hand crosses the screen faster than it nudges), as Fitts's
 * law describes pointing.
 */
export function flightMs(length: number): number {
  const doublings = Math.log2(length / FLIGHT_REFERENCE_DISTANCE + 1);
  const duration = MIN_FLIGHT_MS + doublings * FLIGHT_MS_PER_DOUBLING;
  return Math.min(Math.max(duration, MIN_FLIGHT_MS), MAX_FLIGHT_MS);
}

/**
 * Plans the flight from `from` to `to`: an arc that bows upwards on a
 * sideways way and to the side on a vertical one, as a wrist turns.
 */
export function planFlight(from: Point, to: Point): Flight {
  const length = distance(from, to);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const bow = Math.min(length * BOW, MAX_BOW);

  // The normal that points up (or left on a vertical way).
  let normal = { x: 0, y: -1 };
  if (length > 0) {
    normal = { x: dy / length, y: -dx / length };
    const pointsDown = normal.y > 0 || (normal.y === 0 && normal.x > 0);
    if (pointsDown) normal = { x: -normal.x, y: -normal.y };
  }

  return {
    from,
    to,
    control: {
      x: (from.x + to.x) / 2 + normal.x * bow,
      y: (from.y + to.y) / 2 + normal.y * bow,
    },
    durationMs: flightMs(length),
  };
}

/**
 * How far along the path the cursor is after a share `time` of the flight:
 * it leaves quickly and arrives slowly, so the eye can follow it to where it
 * lands. Starts and ends at rest.
 */
export function flightProgress(time: number): number {
  const clamped = Math.min(Math.max(time, 0), 1);
  // Warping time moves the fastest moment ahead of the middle of the flight.
  const warped = 1 - (1 - clamped) ** 1.6;
  return warped * warped * (3 - 2 * warped);
}

/** The cursor's place on the flight's arc after a share `time` of it. */
export function flightPoint(flight: Flight, time: number): Point {
  const progress = flightProgress(time);
  const rest = 1 - progress;
  return {
    x:
      rest * rest * flight.from.x +
      2 * rest * progress * flight.control.x +
      progress * progress * flight.to.x,
    y:
      rest * rest * flight.from.y +
      2 * rest * progress * flight.control.y +
      progress * progress * flight.to.y,
  };
}

/** Below this speed (pixels per millisecond) the cursor leaves no trail. */
export const TRAIL_MIN_SPEED = 0.9;
/** At this speed the trail is fully drawn. */
const TRAIL_FULL_SPEED = 2.4;

/** How strongly the trail shows at a cursor speed, from 0 (none) to 1. */
export function trailStrength(pixelsPerMs: number): number {
  if (pixelsPerMs <= TRAIL_MIN_SPEED) return 0;
  const share =
    (pixelsPerMs - TRAIL_MIN_SPEED) / (TRAIL_FULL_SPEED - TRAIL_MIN_SPEED);
  return Math.min(share, 1);
}

/**
 * The value a counter shows after a share `time` of its count from `from` to
 * `to`: whole numbers, fast at first and settling on the last ones.
 */
export function countAt(from: number, to: number, time: number): number {
  const clamped = Math.min(Math.max(time, 0), 1);
  const eased = 1 - (1 - clamped) ** 3;
  const value = from + (to - from) * eased;
  return to >= from ? Math.floor(value + 1e-9) : Math.ceil(value - 1e-9);
}

const COUNT_MS_PER_STEP = 90;
const MIN_COUNT_MS = 350;
const MAX_COUNT_MS = 1200;

/** How long a count over `steps` numbers takes. */
export function countMs(steps: number): number {
  const duration = Math.abs(steps) * COUNT_MS_PER_STEP;
  return Math.min(Math.max(duration, MIN_COUNT_MS), MAX_COUNT_MS);
}

const CARD_BASE_MS = 1800;
const CARD_MS_PER_WORD = 230;
const MAX_CARD_MS = 9000;

/** How long a card stays, at speed 1: long enough to read its lines. */
export function cardHoldMs(lines: readonly string[]): number {
  const words = lines
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0).length;
  return Math.min(CARD_BASE_MS + words * CARD_MS_PER_WORD, MAX_CARD_MS);
}
