/**
 * One pointer gesture on a floating window: a title-bar drag or a resize
 * from an edge. The gesture starts once the pointer moved `threshold`
 * pixels (a press without a move stays a click or a double-click), then
 * captures the pointer, so a drag that leaves the frame over the page's
 * launcher keeps coming here; the caller clamps. Moves reach the caller at
 * most once an animation frame. Escape, a cancelled pointer and a lost
 * capture cancel; a mouse that reaches a move with its button already up
 * (released outside the window) ends the gesture there. Kit-agnostic, like
 * the rest of `kit/float/`.
 */
import type { Point } from './geometry';

/** A drag starts after the pointer moved this far. */
export const DRAG_THRESHOLD = 4;

export type Gesture = {
  /** The pointer moved past the threshold: the gesture is on. */
  start?: (event: PointerEvent) => void;
  /** The pointer is `delta` from where it went down; once a frame. */
  move: (delta: Point, event: PointerEvent) => void;
  /** Released after the gesture started, at `delta`. */
  end: (delta: Point, event: PointerEvent) => void;
  /** Escape, a cancelled pointer or `stop` after the gesture started. */
  cancel: () => void;
};

export type TrackOptions = {
  threshold?: number;
  /** Runs `run` with the next frame; returns a cancel. */
  schedule?: (run: () => void) => () => void;
};

/** Gestures past their threshold and not yet ended, in this document. */
let activeGestures = 0;

/**
 * Whether a window is being dragged or resized right now: Escape then
 * belongs to the gesture, and nothing else should act on it.
 */
export function gestureActive(): boolean {
  return activeGestures > 0;
}

function nextFrame(run: () => void): () => void {
  const id = requestAnimationFrame(run);
  return () => cancelAnimationFrame(id);
}

/**
 * Follows the pointer that went down in `down` until it is released or the
 * gesture is cancelled. `target` takes the pointer capture. Returns a stop
 * that ends the tracking (and cancels a started gesture).
 */
export function trackPointer(
  down: PointerEvent,
  target: Element,
  gesture: Gesture,
  options: TrackOptions = {}
): () => void {
  const threshold = options.threshold ?? DRAG_THRESHOLD;
  const schedule = options.schedule ?? nextFrame;
  const origin = { x: down.clientX, y: down.clientY };
  let started = false;
  let done = false;
  let latest: PointerEvent | undefined;
  let cancelFrame: (() => void) | undefined;

  const deltaOf = (event: PointerEvent): Point => ({
    x: event.clientX - origin.x,
    y: event.clientY - origin.y,
  });
  const flush = () => {
    cancelFrame?.();
    cancelFrame = undefined;
    const event = latest;
    latest = undefined;
    if (event && started && !done) gesture.move(deltaOf(event), event);
  };
  const finish = () => {
    done = true;
    if (started) activeGestures -= 1;
    cancelFrame?.();
    cancelFrame = undefined;
    target.removeEventListener('lostpointercapture', onLost);
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onCancel, true);
    window.removeEventListener('keydown', onKey, true);
    try {
      if (target.hasPointerCapture?.(down.pointerId))
        target.releasePointerCapture(down.pointerId);
    } catch {
      // The pointer is gone already.
    }
  };
  const cancel = () => {
    if (done) return;
    const wasStarted = started;
    finish();
    if (wasStarted) gesture.cancel();
  };

  function onMove(event: PointerEvent) {
    if (event.pointerId !== down.pointerId || done) return;
    if (!started) {
      const delta = deltaOf(event);
      if (Math.hypot(delta.x, delta.y) < threshold) return;
      started = true;
      activeGestures += 1;
      try {
        target.setPointerCapture?.(down.pointerId);
        // Losing the capture (the window blurs, a dialog takes focus, the
        // title node is replaced) sends no pointercancel for a mouse.
        target.addEventListener('lostpointercapture', onLost);
      } catch {
        // A synthetic or finished pointer cannot be captured.
      }
      gesture.start?.(event);
    } else if (event.pointerType === 'mouse' && (event.buttons & 1) === 0) {
      // The button came up where no pointerup reached us.
      onUp(event);
      return;
    }
    latest = event;
    if (!cancelFrame) cancelFrame = schedule(flush);
  }
  function onUp(event: PointerEvent) {
    if (event.pointerId !== down.pointerId || done) return;
    if (!started) {
      finish();
      return;
    }
    latest = event;
    flush();
    finish();
    gesture.end(deltaOf(event), event);
  }
  function onCancel(event: PointerEvent) {
    if (event.pointerId === down.pointerId) cancel();
  }
  // `Element` types no pointer events; the capture target is any element.
  function onLost(event: Event) {
    if ((event as PointerEvent).pointerId === down.pointerId) cancel();
  }
  function onKey(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !started) return;
    // Escape belongs to the drag: no overview or sheet closes under it.
    event.preventDefault();
    event.stopPropagation();
    cancel();
  }

  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onCancel, true);
  window.addEventListener('keydown', onKey, true);
  return cancel;
}
