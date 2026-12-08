/**
 * The motion of floating windows, with the Web Animations API only:
 * transform and opacity, never width, height, filter or a CSS transition,
 * so a window holding a live Macro view is laid out once per change and
 * only composited while it moves. Every animation ends without a trace: an
 * entering one runs back to the element's own style (no fill), a leaving
 * one holds its end (`fill: forwards`) until the caller commits the change
 * and cancels it.
 *
 * A window whose view lays out during a motion (it opens, comes back from
 * the launcher, or changes size) is never scaled: a view measures itself
 * with `getBoundingClientRect` as it mounts or resizes, reads the scaled
 * box, and keeps the narrow layout it picked for it after the motion. A
 * stand-in of the window (its chrome over an empty body) makes the flight
 * or the FLIP instead, and the window itself waits unseen in its final box
 * and fades in as the stand-in lands (`revealAfter`). Only opacity and the
 * stand-in's transform animate, so all of it stays on the compositor.
 *
 * Reduced motion (the system's setting, an ancestor of the frame element
 * with `data-reduced-motion`, which a kit sets from its own setting, or
 * `setReducedMotion`) turns every fly, FLIP and slide into a 120 ms fade.
 */
import type { Point, Rect } from './geometry';

/** Easing curves, by what they are for. */
export const EASING = {
  /** Windows arriving: fast, then settling. */
  silk: 'cubic-bezier(.16,1,.3,1)',
  /** Windows leaving into the launcher: accelerating. */
  accelerate: 'cubic-bezier(.5,0,.75,0)',
  /** Boxes changing (maximize, snap, tile, overview). */
  settle: 'cubic-bezier(.2,.8,.2,1)',
  in: 'ease-in',
  out: 'ease-out',
} as const;

/** Durations in milliseconds. None is longer than 420. */
export const DURATION = {
  open: 340,
  restore: 300,
  minimize: 260,
  close: 180,
  flip: 240,
  drop: 200,
  overview: 300,
  awayOut: 280,
  awayBack: 300,
  ghost: 120,
  /** Every motion under reduced motion. */
  reduced: 120,
  /** How long a fly-in fades in at its start. */
  fadeIn: 120,
  /** How long a fly-out fades out at its end. */
  fadeOut: 80,
} as const;

/** A running animation: `finished` settles when it ends or is cancelled. */
export type Motion = { finished: Promise<void>; cancel: () => void };

export type MotionOptions = { duration?: number; easing?: string };

const DONE: Motion = { finished: Promise.resolve(), cancel: () => {} };

let reducedOverride: boolean | undefined;

/** Forces reduced motion on or off; undefined follows the system again. */
export function setReducedMotion(value: boolean | undefined): void {
  reducedOverride = value;
}

/** Whether a kit around this frame asked for reduced motion. */
function frameAsksReduced(): boolean {
  try {
    return Boolean(window.frameElement?.closest('[data-reduced-motion]'));
  } catch {
    // A frame element of another origin is not ours to read.
    return false;
  }
}

/** Whether motion is reduced now. */
export function reducedMotion(): boolean {
  if (reducedOverride !== undefined) return reducedOverride;
  const system =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  return system || frameAsksReduced();
}

/** Runs keyframes on `element`; done at once where WAAPI is missing. */
function run(
  element: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions
): Motion {
  if (typeof element.animate !== 'function') return DONE;
  const animation = element.animate(keyframes, options);
  const finished = new Promise<void>((resolve) => {
    animation.onfinish = () => resolve();
    animation.oncancel = () => resolve();
  });
  return { finished, cancel: () => animation.cancel() };
}

/** A plain fade, the reduced form of every motion. */
export function fade(
  element: Element,
  from: number,
  to: number,
  options: { duration?: number; hold?: boolean } = {}
): Motion {
  return run(element, [{ opacity: from }, { opacity: to }], {
    duration: options.duration ?? DURATION.reduced,
    easing: EASING.out,
    fill: options.hold ? 'forwards' : 'none',
  });
}

const px = (value: number) => `${Math.round(value * 100) / 100}px`;
const num = (value: number) => String(Math.round(value * 10_000) / 10_000);

/**
 * The transform (origin top left) that draws an element laid out at
 * `after` where `before` is: the FLIP's first frame, and the overview's
 * resting transform.
 */
export function flipTransform(before: Rect, after: Rect): string {
  const scaleX = before.width / Math.max(1, after.width);
  const scaleY = before.height / Math.max(1, after.height);
  return `translate(${px(before.left - after.left)}, ${px(before.top - after.top)}) scale(${num(scaleX)}, ${num(scaleY)})`;
}

/**
 * The transform (origin top left) that shrinks an element laid out at
 * `at` into the middle of `item` (a launcher entry), keeping its
 * proportions: scaled to the item's width.
 */
export function flyTransform(item: Rect, at: Rect): string {
  const scale = item.width / Math.max(1, at.width);
  const centreX = item.left + item.width / 2;
  const centreY = item.top + item.height / 2;
  const left = centreX - (at.width * scale) / 2;
  const top = centreY - (at.height * scale) / 2;
  return `translate(${px(left - at.left)}, ${px(top - at.top)}) scale(${num(scale)})`;
}

/** A slide by `offset`, for "show desktop". */
export function slideTransform(offset: Point): string {
  return `translate(${px(offset.x)}, ${px(offset.y)})`;
}

const ORIGIN = '0 0';
const CENTRE = '50% 50%';

/**
 * A window laid out at `at` flies out of `item` (the launcher entry it was
 * opened from) and grows into place, fading in over its first 120 ms.
 */
export function flyFrom(
  element: Element,
  item: Rect,
  at: Rect,
  options: MotionOptions = {}
): Motion {
  if (reducedMotion()) return fade(element, 0, 1);
  const duration = options.duration ?? DURATION.open;
  return run(
    element,
    [
      {
        transform: flyTransform(item, at),
        transformOrigin: ORIGIN,
        opacity: 0,
        offset: 0,
      },
      { opacity: 1, offset: Math.min(1, DURATION.fadeIn / duration) },
      { transform: 'none', transformOrigin: ORIGIN, opacity: 1, offset: 1 },
    ],
    { duration, easing: options.easing ?? EASING.silk }
  );
}

/**
 * A window at `at` shrinks into `item` (its launcher entry), fading out
 * over its last 80 ms, and stays there until the caller cancels.
 */
export function flyTo(
  element: Element,
  at: Rect,
  item: Rect,
  options: MotionOptions = {}
): Motion {
  if (reducedMotion()) return fade(element, 1, 0, { hold: true });
  const duration = options.duration ?? DURATION.minimize;
  return run(
    element,
    [
      { transform: 'none', transformOrigin: ORIGIN, opacity: 1, offset: 0 },
      {
        opacity: 1,
        offset: Math.max(0, 1 - DURATION.fadeOut / duration),
      },
      {
        transform: flyTransform(item, at),
        transformOrigin: ORIGIN,
        opacity: 0,
        offset: 1,
      },
    ],
    {
      duration,
      easing: options.easing ?? EASING.accelerate,
      fill: 'forwards',
    }
  );
}

/**
 * FLIP: the element already has its new box `after`; it is drawn at
 * `before` and moves to `after` by transform, so Macro lays it out once.
 */
export function flip(
  element: Element,
  before: Rect,
  after: Rect,
  options: MotionOptions = {}
): Motion {
  if (reducedMotion()) return fade(element, 0.6, 1);
  return run(
    element,
    [
      { transform: flipTransform(before, after), transformOrigin: ORIGIN },
      { transform: 'none', transformOrigin: ORIGIN },
    ],
    {
      duration: options.duration ?? DURATION.flip,
      easing: options.easing ?? EASING.settle,
    }
  );
}

/**
 * Between two transforms (origin top left), with an optional fade: the
 * overview's way in and out, and "show desktop". `hold` keeps the end
 * until the caller cancels.
 */
export function moveBetween(
  element: Element,
  from: string,
  to: string,
  options: MotionOptions & {
    opacity?: [number, number];
    hold?: boolean;
  } = {}
): Motion {
  const [startOpacity, endOpacity] = options.opacity ?? [1, 1];
  if (reducedMotion())
    return startOpacity === endOpacity
      ? DONE
      : fade(element, startOpacity, endOpacity, { hold: options.hold });
  return run(
    element,
    [
      { transform: from, transformOrigin: ORIGIN, opacity: startOpacity },
      { transform: to, transformOrigin: ORIGIN, opacity: endOpacity },
    ],
    {
      duration: options.duration ?? DURATION.overview,
      easing: options.easing ?? EASING.settle,
      fill: options.hold ? 'forwards' : 'none',
    }
  );
}

/**
 * A closing window shrinks a little, drops 6 px and fades (180 ms), and
 * stays gone until the pane is removed.
 */
export function closeOut(element: Element): Motion {
  if (reducedMotion()) return fade(element, 1, 0, { hold: true });
  return run(
    element,
    [
      { transform: 'none', transformOrigin: CENTRE, opacity: 1 },
      {
        transform: 'translateY(6px) scale(0.96)',
        transformOrigin: CENTRE,
        opacity: 0,
      },
    ],
    { duration: DURATION.close, easing: EASING.in, fill: 'forwards' }
  );
}

/**
 * A window in its final box stays unseen for `hold` ms (while a stand-in
 * flies there), then fades in over 120 ms.
 */
export function revealAfter(element: Element, hold: number): Motion {
  if (reducedMotion()) return fade(element, 0, 1);
  const wait = Math.max(0, hold);
  const duration = wait + DURATION.fadeIn;
  return run(
    element,
    [
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: wait / duration },
      { opacity: 1, offset: 1 },
    ],
    { duration, easing: 'linear' }
  );
}

/** A window opened without a launcher box: a short rise and fade in. */
export function popIn(element: Element): Motion {
  if (reducedMotion()) return fade(element, 0, 1);
  return run(
    element,
    [
      // A rise, not a grow: the window's view lays out as it mounts.
      { transform: 'translateY(8px)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    {
      duration: DURATION.restore,
      easing: EASING.silk,
    }
  );
}
