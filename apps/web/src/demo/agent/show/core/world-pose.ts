/**
 * Where the running app stands on the show's stage. A show lifts the whole
 * page off the screen like a sheet of glass and moves it as one window; the
 * page itself keeps working, so every press lands on the real control.
 * Pure: poses in, poses and CSS out.
 */

export type Size = { width: number; height: number };
export type Rect = { left: number; top: number; width: number; height: number };

/** `x` and `y` are shares of the window from its middle, angles in degrees. */
export type WorldPose = {
  x: number;
  y: number;
  /** Towards the viewer (positive) or away, in pixels. */
  z: number;
  scale: number;
  /** Around the upright axis. */
  turn: number;
  /** Around the level axis. */
  tip: number;
  opacity: number;
};

/** The page as it is without a show. */
export const FULL_POSE: WorldPose = {
  x: 0,
  y: 0,
  z: 0,
  scale: 1,
  turn: 0,
  tip: 0,
  opacity: 1,
};

/**
 * The page while its next screen opens out of sight: in its real size, because
 * parts of the app measure themselves on screen as they open.
 */
export const OPENING_POSE: WorldPose = { ...FULL_POSE, opacity: 0 };

/**
 * The page as a window on the stage: under the strip, with room for the figure
 * on its right and for what it says below.
 */
export const STAGE_POSE: WorldPose = {
  ...FULL_POSE,
  x: -0.09,
  y: -0.048,
  scale: 0.75,
  turn: 4,
};

export const PERSPECTIVE_PX = 1500;

/** Corners and shadow show from here on; a page that fills the screen has none. */
const LIFTED_BELOW = 0.995;
const CORNER_PX = 16;

/** What the camera leaves free on the right for the figure and its words. */
const FIGURE_SHARE = 0.2;
/** … at its foot, for what the figure says, and on top for the strip. */
const WORDS_SHARE = 0.22;
const STRIP_SHARE = 0.06;
/** Where a closer look puts its target. */
const LOOK_AT = { x: 0.4, y: 0.41 };
/** A target never fills more of the free part than this. */
const FILL_SHARE = 0.86;
/** How far past its edge the page may be moved, so an edge target can come in. */
const EDGE_SHARE = 0.03;

function between(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

export function mixPose(from: WorldPose, to: WorldPose, p: number): WorldPose {
  return {
    x: between(from.x, to.x, p),
    y: between(from.y, to.y, p),
    z: between(from.z, to.z, p),
    scale: between(from.scale, to.scale, p),
    turn: between(from.turn, to.turn, p),
    tip: between(from.tip, to.tip, p),
    opacity: between(from.opacity, to.opacity, p),
  };
}

export function samePose(first: WorldPose, second: WorldPose): boolean {
  return (
    first.x === second.x &&
    first.y === second.y &&
    first.z === second.z &&
    first.scale === second.scale &&
    first.turn === second.turn &&
    first.tip === second.tip &&
    first.opacity === second.opacity
  );
}

/** A pose without depth: text on it stays as sharp as on the plain page. */
export function isFlat(pose: WorldPose): boolean {
  return pose.z === 0 && pose.turn === 0 && pose.tip === 0;
}

/** The CSS transform of a pose, for an element that fills the window. */
export function poseTransform(pose: WorldPose, view: Size): string {
  const x = `${(pose.x * view.width).toFixed(2)}px`;
  const y = `${(pose.y * view.height).toFixed(2)}px`;
  const scale = `scale(${pose.scale.toFixed(4)})`;
  if (isFlat(pose)) return `translate(${x}, ${y}) ${scale}`;
  return [
    `perspective(${PERSPECTIVE_PX}px)`,
    `translate3d(${x}, ${y}, ${pose.z.toFixed(2)}px)`,
    `rotateX(${pose.tip.toFixed(3)}deg)`,
    `rotateY(${pose.turn.toFixed(3)}deg)`,
    scale,
  ].join(' ');
}

/** The window's corner radius in its own pixels. */
export function poseRadius(pose: WorldPose): number {
  const lifted = pose.scale < LIFTED_BELOW || !isFlat(pose);
  return lifted || pose.scale > 1 ? CORNER_PX : 0;
}

/**
 * The pose that brings `target` (a box on the page) closer: enlarged by
 * `zoom`, less when it would not fit, and left of where the figure stands.
 */
export function closerPose(target: Rect, view: Size, zoom: number): WorldPose {
  const free = view.width * (1 - FIGURE_SHARE);
  const scale = Math.max(
    Math.min(
      zoom,
      (free * FILL_SHARE) / Math.max(target.width, 1),
      (view.height * (1 - WORDS_SHARE - STRIP_SHARE) * FILL_SHARE) /
        Math.max(target.height, 1)
    ),
    STAGE_POSE.scale
  );
  const middle = {
    x: target.left + target.width / 2 - view.width / 2,
    y: target.top + target.height / 2 - view.height / 2,
  };
  const x = LOOK_AT.x - 0.5 - (middle.x * scale) / view.width;
  const y = LOOK_AT.y - 0.5 - (middle.y * scale) / view.height;

  // The page keeps covering the left of the window, and its top up to the
  // strip; on the right it may end where the figure stands, and below where
  // its words do.
  const reach = (scale - 1) / 2;
  const low = Math.min(-reach - FIGURE_SHARE, STAGE_POSE.x);
  const high = Math.max(reach, 0) + EDGE_SHARE;
  const tall = Math.max(reach, 0) + STRIP_SHARE;
  return {
    ...FULL_POSE,
    scale,
    x: clamp(x, low, high),
    y: clamp(y, -tall - WORDS_SHARE, tall),
  };
}
