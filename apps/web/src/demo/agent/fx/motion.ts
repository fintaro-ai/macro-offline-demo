/**
 * How the live agent's cursor and effects move: the flight between two
 * points as a hand makes it, the lean of a pointer on its way, the trail
 * behind a fast cursor, and how long a card stays. Pure: positions and times
 * in, positions and values out.
 */

export type Point = { x: number; y: number };

export type Flight = {
  from: Point;
  to: Point;
  /**
   * The two points the path bows towards. The first pulls harder: a hand
   * swings out early and comes in almost straight.
   */
  controls: readonly [Point, Point];
  /** At speed 1, the settle after an overshoot included. */
  durationMs: number;
  /** Where a long flight runs past its target before it comes back. */
  overshoot: Point | undefined;
};

export type FlightOptions = {
  /** The target's smaller side in pixels: a small target takes longer to hit. */
  targetSize?: number;
  /** Seeded numbers in [0, 1): how this flight differs from the last. */
  random?: () => number;
  /** False keeps a long flight from running past its target. */
  overshoot?: boolean;
};

const MIN_FLIGHT_MS = 140;
const MAX_FLIGHT_MS = 820;
/** Fitts's law: a fixed part, and a part per bit of difficulty. */
const FLIGHT_BASE_MS = 110;
const FLIGHT_MS_PER_BIT = 105;
/** The size a target counts as when nobody measured it. */
const USUAL_TARGET_SIZE = 40;
const SMALLEST_TARGET_SIZE = 12;
const LARGEST_TARGET_SIZE = 320;
/** How far the path bows away from the straight line, as a share of its length. */
const BOW = 0.14;
/** A long flight bows no further than this, so it never leaves the window. */
const MAX_BOW = 70;
/** Where along the way the two control points sit, and how hard each pulls. */
const EARLY_PULL = { along: 0.28, bow: 1.25 };
const LATE_PULL = { along: 0.74, bow: 0.3 };
/** From this length on a flight runs a little past its target. */
const OVERSHOOT_FROM = 380;
const OVERSHOOT_SHARE = 0.022;
const MIN_OVERSHOOT = 5;
const MAX_OVERSHOOT = 14;
/** The share of a flight's time its way takes; the rest is the settle. */
const TRAVEL_SHARE = 0.84;

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

export function distance(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/**
 * How long a flight takes, as Fitts's law describes pointing: longer for a
 * longer way and for a smaller target, but far less than in proportion (a
 * hand crosses the screen faster than it nudges).
 */
export function flightMs(
  length: number,
  targetSize = USUAL_TARGET_SIZE
): number {
  const width = clamp(targetSize, SMALLEST_TARGET_SIZE, LARGEST_TARGET_SIZE);
  const bits = Math.log2(Math.max(length, 0) / width + 1);
  const duration = FLIGHT_BASE_MS + bits * FLIGHT_MS_PER_BIT;
  return clamp(duration, MIN_FLIGHT_MS, MAX_FLIGHT_MS);
}

/**
 * Plans the flight from `from` to `to`: an arc that bows upwards on a
 * sideways way and to the side on a vertical one, as a wrist turns, swinging
 * out early and coming in straight. A long flight runs a few pixels past
 * its target and settles back.
 */
export function planFlight(
  from: Point,
  to: Point,
  options: FlightOptions = {}
): Flight {
  const length = distance(from, to);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // Two flights of the same way never bow quite alike.
  const sway = options.random ? 0.7 + options.random() * 0.6 : 1;
  const bow = Math.min(length * BOW, MAX_BOW) * sway;

  // The normal that points up (or left on a vertical way).
  let normal = { x: 0, y: -1 };
  let along = { x: 0, y: 0 };
  if (length > 0) {
    along = { x: dx / length, y: dy / length };
    normal = { x: along.y, y: -along.x };
    const pointsDown = normal.y > 0 || (normal.y === 0 && normal.x > 0);
    if (pointsDown) normal = { x: -normal.x, y: -normal.y };
  }
  const pull = (at: { along: number; bow: number }): Point => ({
    x: from.x + dx * at.along + normal.x * bow * at.bow,
    y: from.y + dy * at.along + normal.y * bow * at.bow,
  });

  let overshoot: Point | undefined;
  if (length >= OVERSHOOT_FROM && options.overshoot !== false) {
    const past = clamp(length * OVERSHOOT_SHARE, MIN_OVERSHOOT, MAX_OVERSHOOT);
    const aside = options.random ? (options.random() - 0.5) * 6 : 0;
    overshoot = {
      x: to.x + along.x * past + normal.x * aside,
      y: to.y + along.y * past + normal.y * aside,
    };
  }

  return {
    from,
    to,
    controls: [pull(EARLY_PULL), pull(LATE_PULL)],
    durationMs: flightMs(length, options.targetSize),
    overshoot,
  };
}

/**
 * How far along the path the cursor is after a share `time` of the flight:
 * it leaves quickly and arrives slowly, so the eye can follow it to where it
 * lands. Starts and ends at rest.
 */
export function flightProgress(time: number): number {
  const clamped = clamp(time, 0, 1);
  // Warping time moves the fastest moment ahead of the middle of the flight.
  const warped = 1 - (1 - clamped) ** 1.6;
  return warped * warped * (3 - 2 * warped);
}

function curvePoint(flight: Flight, end: Point, progress: number): Point {
  const rest = 1 - progress;
  const [early, late] = flight.controls;
  const weights = [
    rest * rest * rest,
    3 * rest * rest * progress,
    3 * rest * progress * progress,
    progress * progress * progress,
  ] as const;
  return {
    x:
      weights[0] * flight.from.x +
      weights[1] * early.x +
      weights[2] * late.x +
      weights[3] * end.x,
    y:
      weights[0] * flight.from.y +
      weights[1] * early.y +
      weights[2] * late.y +
      weights[3] * end.y,
  };
}

/** The cursor's place on the flight after a share `time` of it. */
export function flightPoint(flight: Flight, time: number): Point {
  const clamped = clamp(time, 0, 1);
  const { overshoot } = flight;
  if (!overshoot) return curvePoint(flight, flight.to, flightProgress(clamped));
  if (clamped < TRAVEL_SHARE) {
    return curvePoint(
      flight,
      overshoot,
      flightProgress(clamped / TRAVEL_SHARE)
    );
  }

  // The settle: back from where the hand ran past, gently at both ends.
  const share = (clamped - TRAVEL_SHARE) / (1 - TRAVEL_SHARE);
  const eased = share * share * (3 - 2 * share);
  return {
    x: overshoot.x + (flight.to.x - overshoot.x) * eased,
    y: overshoot.y + (flight.to.y - overshoot.y) * eased,
  };
}

/** The pointer leans this far into a fast sideways way, in degrees. */
export const MAX_LEAN = 9;
/** At this sideways speed (pixels per millisecond) it leans all the way. */
const FULL_LEAN_SPEED = 1.6;

/**
 * How far the pointer leans into its way, in degrees: to the right when it
 * moves right, to the left when it moves left, upright at rest.
 */
export function leanDegrees(sidewaysPixels: number, elapsedMs: number): number {
  if (!(elapsedMs > 0)) return 0;
  const speed = sidewaysPixels / elapsedMs;
  return clamp(speed / FULL_LEAN_SPEED, -1, 1) * MAX_LEAN;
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
