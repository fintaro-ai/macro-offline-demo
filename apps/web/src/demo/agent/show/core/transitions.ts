/**
 * How the show goes from one act to the next. Every transition takes the
 * running app off the stage, shows the next act's card while the app opens
 * the next screen out of sight, and brings the app back. Pure: progress in,
 * poses out; `../steps.ts` plays them.
 */
import { match } from 'ts-pattern';
import { mixPose, type WorldPose } from './world-pose';

/**
 * - `fly`: the window folds back and rises, the next one comes up from below.
 * - `flip`: the window turns around; the act's card is on its back.
 * - `orbit`: the window swings out on the left, the next one in from the right.
 * - `dive`: through the thing just worked on into the next screen.
 * - `iris`: the figure's light spreads over the screen and closes again.
 */
export const TRANSITIONS = ['fly', 'flip', 'orbit', 'dive', 'iris'] as const;
export type TransitionKind = (typeof TRANSITIONS)[number];

/** All in milliseconds; the `…At` ones count from the start of their part. */
export type TransitionTimes = {
  /** The app goes, and the card comes. */
  leave: number;
  cardInAt: number;
  cardIn: number;
  /** The card stays at least this long. */
  card: number;
  /** The card goes, and the app comes back. */
  cardOut: number;
  arriveAt: number;
  arrive: number;
};

const TIMES: Record<TransitionKind, TransitionTimes> = {
  fly: {
    leave: 760,
    cardInAt: 460,
    cardIn: 520,
    card: 900,
    cardOut: 320,
    arriveAt: 140,
    arrive: 1000,
  },
  // One turn: the app to its edge, the card to the front and on to its edge.
  flip: {
    leave: 480,
    cardInAt: 480,
    cardIn: 560,
    card: 900,
    cardOut: 400,
    arriveAt: 400,
    arrive: 680,
  },
  orbit: {
    leave: 760,
    cardInAt: 480,
    cardIn: 520,
    card: 900,
    cardOut: 320,
    arriveAt: 120,
    arrive: 1080,
  },
  dive: {
    leave: 720,
    cardInAt: 520,
    cardIn: 480,
    card: 900,
    cardOut: 320,
    arriveAt: 140,
    arrive: 960,
  },
  // The light closes over the app, and opens on it again.
  iris: {
    leave: 700,
    cardInAt: 0,
    cardIn: 700,
    card: 1000,
    cardOut: 720,
    arriveAt: 0,
    arrive: 720,
  },
};

export function transitionTimes(kind: TransitionKind): TransitionTimes {
  return TIMES[kind];
}

/** How far a part of `length` that starts at `from` is, `ms` into the whole. */
export function partOf(ms: number, from: number, length: number): number {
  return Math.min(Math.max((ms - from) / Math.max(length, 1), 0), 1);
}

export function easeIn(p: number): number {
  return p * p * p;
}

export function easeOut(p: number): number {
  return 1 - (1 - p) ** 4;
}

export function easeInOut(p: number): number {
  return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
}

/** Runs a little past its end and settles, as something with weight does. */
export function easeLand(p: number): number {
  if (p <= 0) return 0;
  const over = 1.05;
  return 1 + (over + 1) * (p - 1) ** 3 + over * (p - 1) ** 2;
}

/** 0 at both ends, 1 in the middle. */
function arc(p: number): number {
  return Math.sin(Math.PI * p);
}

/** Out of sight at the end of leaving, and at the start of arriving. */
function away(kind: TransitionKind, from: WorldPose): WorldPose {
  return match(kind)
    .with('fly', () => ({ ...from, y: -1.35, z: -260, tip: 48, scale: 0.7 }))
    .with('flip', () => ({ ...from, turn: 90, scale: 0.76 }))
    .with('orbit', () => ({ ...from, x: -1.5, z: -420, turn: 62, scale: 0.8 }))
    .with('dive', () => ({ ...from, scale: from.scale * 4.2, opacity: 0 }))
    .with('iris', () => ({ ...from }))
    .exhaustive();
}

function behind(kind: TransitionKind, to: WorldPose): WorldPose {
  return match(kind)
    .with('fly', () => ({ ...to, y: 1.3, z: -260, tip: -48, scale: 0.7 }))
    .with('flip', () => ({ ...to, turn: 90, scale: 0.76 }))
    .with('orbit', () => ({ ...to, x: 1.5, z: -420, turn: -62, scale: 0.8 }))
    .with('dive', () => ({ ...to, z: -900, scale: 0.6, opacity: 0 }))
    .with('iris', () => ({ ...to }))
    .exhaustive();
}

/** The app's pose while it leaves; `p` runs from 0 to 1. */
export function leavingPose(
  kind: TransitionKind,
  p: number,
  from: WorldPose
): WorldPose {
  const pose = mixPose(from, away(kind, from), easeIn(p));
  if (kind === 'dive') {
    // Close by first, then through it.
    return { ...pose, opacity: 1 - easeIn(Math.max((p - 0.45) / 0.55, 0)) };
  }
  if (kind === 'orbit') return { ...pose, y: from.y - arc(p) * 0.03 };
  // On its edge it is gone, and does not stand out behind its card.
  if (kind === 'flip' && p >= 1) return { ...pose, opacity: 0 };
  return pose;
}

/** The app's pose while it comes back; `p` runs from 0 to 1. */
export function arrivingPose(
  kind: TransitionKind,
  p: number,
  to: WorldPose
): WorldPose {
  if (p >= 1) return to;
  const eased = kind === 'flip' ? easeOut(p) : easeLand(p);
  const pose = mixPose(behind(kind, to), to, eased);
  if (kind === 'flip' && p <= 0) return { ...pose, opacity: 0 };
  return { ...pose, opacity: Math.min(Math.max(pose.opacity, 0), 1) };
}

/** Leaving and arriving without movement, for viewers who asked for less. */
export function stillPose(p: number, to: WorldPose): WorldPose {
  return { ...to, opacity: p };
}
