/**
 * How the figure holds itself: a gesture and what goes on around it (is it
 * speaking, where is the cursor, is it flying) become the numbers the shader
 * draws (`../figure/shader.ts`). Pure, and a function of time only, so a
 * recording draws the same figure frame by frame.
 */
import { match } from 'ts-pattern';

export const GESTURES = [
  'idle',
  'talk',
  'wave',
  'point',
  'present',
  'think',
  'listen',
  'nod',
  'cheer',
] as const;
export type Gesture = (typeof GESTURES)[number];

type Vec3 = readonly [number, number, number];

export type FigurePose = {
  /** The hands in the body's space: x to the viewer's right, y up. */
  left: Vec3;
  right: Vec3;
  /** Where a stretched finger points, and how far each hand stretches it. */
  finger: Vec3;
  pointLeft: number;
  pointRight: number;
  yaw: number;
  pitch: number;
  roll: number;
  body: number;
  lean: number;
  smile: number;
  mouth: number;
  blink: number;
  glow: number;
  kick: number;
  gazeX: number;
  gazeY: number;
};

export type FigureInput = {
  /** Seconds on the figure's own clock. */
  time: number;
  gesture: Gesture;
  /** Seconds since the gesture began. */
  since: number;
  speaking: boolean;
  /** From 0 to 1. */
  mouth: number;
  /** Where the figure looks: -1 to 1 to the viewer's right and up. */
  look: { x: number; y: number };
  /** The direction of what it points at, as a unit vector on screen. */
  reach: { x: number; y: number };
  /** Its own speed across the screen, in window widths per second. */
  drift: { x: number; y: number };
};

const LEFT_REST: Vec3 = [-0.36, -0.7, 0.1];
const RIGHT_REST: Vec3 = [0.36, -0.7, 0.1];
const UP: Vec3 = [0, 1, 0];

/** Blinks come every few seconds, not evenly, and now and then twice. */
const BLINK_SLOT_S = 2.9;
const BLINK_S = 0.15;

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

/** A number in [0, 1) that depends on `seed` alone. */
function chance(seed: number): number {
  const wave = Math.sin(seed * 127.1 + 311.7) * 43_758.5453;
  return wave - Math.floor(wave);
}

export function blinkAt(time: number): number {
  const slot = Math.floor(time / BLINK_SLOT_S);
  const start = slot * BLINK_SLOT_S + chance(slot) * (BLINK_SLOT_S - 0.7);
  const starts = chance(slot + 0.5) > 0.78 ? [start, start + 0.28] : [start];
  let closed = 0;
  for (const at of starts) {
    const p = (time - at) / BLINK_S;
    if (p > 0 && p < 1) closed = Math.max(closed, Math.sin(Math.PI * p));
  }
  return closed;
}

const sway = (time: number, speed: number, phase = 0) =>
  Math.sin(time * speed + phase);

function shifted(from: Vec3, x: number, y: number, z = 0): Vec3 {
  return [from[0] + x, from[1] + y, from[2] + z];
}

type Held = Pick<
  FigurePose,
  | 'left'
  | 'right'
  | 'finger'
  | 'pointLeft'
  | 'pointRight'
  | 'smile'
  | 'roll'
  | 'pitch'
  | 'body'
  | 'kick'
  | 'glow'
> & { turn: number };

const REST: Held = {
  left: LEFT_REST,
  right: RIGHT_REST,
  finger: UP,
  pointLeft: 0,
  pointRight: 0,
  smile: 0.35,
  roll: 0,
  pitch: 0,
  body: 0,
  kick: 0,
  glow: 0.2,
  turn: 0,
};

/** The gesture itself, before breathing, gaze and speech are laid over it. */
function held(input: FigureInput): Held {
  const { time, since, reach } = input;
  return match(input.gesture)
    .with('idle', () => REST)
    .with('talk', () => ({
      ...REST,
      // Two hands that say a little with it, never the same way at once.
      left: shifted(
        [-0.4, -0.52, 0.26],
        0.03 * sway(time, 2.3),
        0.07 * sway(time, 3.1)
      ),
      right: shifted(
        [0.4, -0.5, 0.26],
        0.03 * sway(time, 2.6, 1),
        0.09 * sway(time, 2.7, 2.1)
      ),
      roll: 0.05 * sway(time, 1.3),
    }))
    .with('wave', () => ({
      ...REST,
      right: [0.62 + 0.09 * sway(time, 10.5), 0.04, 0.1] as const,
      finger: [0.25 * sway(time, 10.5), 1, 0] as const,
      pointRight: 0.12,
      smile: 1,
      roll: -0.1,
      glow: 0.8,
    }))
    .with('point', () => {
      const finger: Vec3 = [reach.x, reach.y, 0.16];
      const nudge = 0.03 * sway(time, 4.2);
      const far = 0.62 + nudge;
      const toLeft = reach.x <= 0;
      const hand: Vec3 = [
        reach.x * far,
        clamp(-0.38 + reach.y * 0.5, -0.72, 0.12),
        0.24,
      ];
      return {
        ...REST,
        left: toLeft ? hand : ([-0.34, -0.66, 0.12] as const),
        right: toLeft ? ([0.34, -0.66, 0.12] as const) : hand,
        finger,
        pointLeft: toLeft ? 1 : 0,
        pointRight: toLeft ? 0 : 1,
        body: reach.x * 0.32,
        turn: reach.x * 0.2,
        smile: 0.45,
      };
    })
    .with('present', () => ({
      ...REST,
      left: shifted([-0.6, -0.34, 0.24], 0, 0.03 * sway(time, 2.4)),
      right: shifted([0.56, -0.42, 0.26], 0, 0.03 * sway(time, 2.1, 1)),
      finger: [reach.x, 0.4, 0.3] as const,
      body: reach.x * 0.2,
      smile: 0.6,
    }))
    .with('think', () => ({
      ...REST,
      left: [-0.2, -0.6, 0.34] as const,
      right: [0.19, -0.2 + 0.012 * sway(time, 5), 0.47] as const,
      finger: [-0.3, 1, 0.1] as const,
      pointRight: 0.35,
      smile: 0.1,
      roll: 0.13,
      pitch: -0.12,
    }))
    .with('listen', () => ({
      ...REST,
      right: [0.57, 0.12, 0.1] as const,
      finger: [-0.2, 1, 0] as const,
      roll: -0.17,
      turn: -0.12,
      smile: 0.45,
    }))
    .with('nod', () => ({
      ...REST,
      pitch: 0.2 * Math.max(sway(since, 8.4), 0) * Math.exp(-since * 0.6),
      smile: 0.7,
    }))
    .with('cheer', () => ({
      ...REST,
      left: [-0.6, 0.06 + 0.07 * sway(time, 8.5), 0.06] as const,
      right: [0.6, 0.06 + 0.07 * sway(time, 8.5, 0.7), 0.06] as const,
      smile: 1,
      kick: 0.13 * sway(time, 8.5),
      glow: 1,
    }))
    .exhaustive();
}

/** What the pose should be right now; `followPose` gets the figure there. */
export function aimedPose(input: FigureInput): FigurePose {
  const { time, look, drift, speaking } = input;
  const { turn, ...gesture } = held(input);
  const thinking = input.gesture === 'think';
  const gaze = thinking ? { x: 0.55, y: 0.85 } : look;
  return {
    ...gesture,
    yaw: clamp(turn + gaze.x * 0.42 + drift.x * 0.3, -0.75, 0.75),
    pitch: clamp(gesture.pitch - gaze.y * 0.16, -0.3, 0.3),
    roll:
      gesture.roll +
      clamp(drift.x * 0.22, -0.35, 0.35) +
      0.02 * sway(time, 0.9),
    body: gesture.body + clamp(drift.x * 0.35, -0.5, 0.5),
    lean: clamp(drift.x * 0.8, -1, 1),
    kick: gesture.kick + clamp(Math.abs(drift.x) * 0.12, 0, 0.16),
    mouth: speaking ? input.mouth : 0,
    blink: gesture.smile > 0.9 ? 0 : blinkAt(time),
    glow: speaking ? 0.35 + 0.65 * input.mouth : gesture.glow,
    gazeX: clamp(gaze.x, -1, 1),
    gazeY: clamp(gaze.y, -1, 1),
  };
}

/** How fast each part follows, per second: eyes and mouth first, body last. */
const PACE = {
  hand: 11,
  head: 8,
  body: 6,
  face: 14,
  mouth: 34,
  gaze: 16,
} as const;

/** The pose `seconds` later on its way to `aim`; the same for any frame rate. */
export function followPose(
  from: FigurePose,
  aim: FigurePose,
  seconds: number
): FigurePose {
  const share = (pace: number) => 1 - Math.exp(-pace * Math.max(seconds, 0));
  const go = (a: number, b: number, pace: number) => a + (b - a) * share(pace);
  const go3 = (a: Vec3, b: Vec3, pace: number): Vec3 => [
    go(a[0], b[0], pace),
    go(a[1], b[1], pace),
    go(a[2], b[2], pace),
  ];
  return {
    left: go3(from.left, aim.left, PACE.hand),
    right: go3(from.right, aim.right, PACE.hand),
    finger: go3(from.finger, aim.finger, PACE.hand),
    pointLeft: go(from.pointLeft, aim.pointLeft, PACE.hand),
    pointRight: go(from.pointRight, aim.pointRight, PACE.hand),
    yaw: go(from.yaw, aim.yaw, PACE.head),
    pitch: go(from.pitch, aim.pitch, PACE.head),
    roll: go(from.roll, aim.roll, PACE.head),
    body: go(from.body, aim.body, PACE.body),
    lean: go(from.lean, aim.lean, PACE.body),
    smile: go(from.smile, aim.smile, PACE.face),
    mouth: go(from.mouth, aim.mouth, PACE.mouth),
    // A blink is over before anything could follow it.
    blink: aim.blink,
    glow: go(from.glow, aim.glow, PACE.face),
    kick: go(from.kick, aim.kick, PACE.body),
    gazeX: go(from.gazeX, aim.gazeX, PACE.gaze),
    gazeY: go(from.gazeY, aim.gazeY, PACE.gaze),
  };
}

/** The figure at rest: what a viewer who asked for less motion sees. */
export const STILL_POSE: FigurePose = {
  left: LEFT_REST,
  right: RIGHT_REST,
  finger: UP,
  pointLeft: 0,
  pointRight: 0,
  yaw: -0.22,
  pitch: 0,
  roll: 0,
  body: -0.12,
  lean: 0,
  smile: 0.4,
  mouth: 0,
  blink: 0,
  glow: 0.3,
  kick: 0,
  gazeX: -0.4,
  gazeY: 0.1,
};
