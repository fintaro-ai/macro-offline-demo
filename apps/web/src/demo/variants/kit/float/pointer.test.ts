/**
 * A pointer gesture: nothing until the threshold, moves batched per frame,
 * the end at the release point, and Escape or a lost pointer cancelling.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gestureActive, trackPointer } from './pointer';

function pointer(
  type: string,
  x: number,
  y: number,
  id = 1,
  mouse?: { buttons: number }
) {
  const event = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    bubbles: true,
    buttons: mouse?.buttons ?? 0,
  });
  Object.defineProperty(event, 'pointerId', { value: id });
  if (mouse) Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  return event as PointerEvent;
}

/** Every tracker a test started, stopped after it. */
const stops: (() => void)[] = [];

function setup(threshold?: number) {
  const target = document.createElement('div');
  target.setPointerCapture = vi.fn();
  target.releasePointerCapture = vi.fn();
  target.hasPointerCapture = vi.fn(() => true);
  document.body.append(target);
  const frames: (() => void)[] = [];
  const gesture = {
    start: vi.fn(),
    move: vi.fn(),
    end: vi.fn(),
    cancel: vi.fn(),
  };
  const stop = trackPointer(pointer('pointerdown', 100, 100), target, gesture, {
    threshold,
    schedule: (run) => {
      frames.push(run);
      return () => {
        const index = frames.indexOf(run);
        if (index >= 0) frames.splice(index, 1);
      };
    },
  });
  stops.push(stop);
  const flush = () => {
    for (const run of frames.splice(0)) run();
  };
  return { target, gesture, stop, flush };
}

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

describe('trackPointer', () => {
  it('stays a click below the threshold', () => {
    const { gesture, target } = setup();
    window.dispatchEvent(pointer('pointermove', 102, 101));
    window.dispatchEvent(pointer('pointerup', 102, 101));
    expect(gesture.start).not.toHaveBeenCalled();
    expect(gesture.end).not.toHaveBeenCalled();
    expect(target.setPointerCapture).not.toHaveBeenCalled();
  });

  it('starts past the threshold, captures, and moves once a frame', () => {
    const { gesture, target, flush } = setup();
    window.dispatchEvent(pointer('pointermove', 110, 100));
    window.dispatchEvent(pointer('pointermove', 120, 105));
    expect(gesture.start).toHaveBeenCalledTimes(1);
    expect(target.setPointerCapture).toHaveBeenCalledWith(1);
    expect(gesture.move).not.toHaveBeenCalled();
    flush();
    expect(gesture.move).toHaveBeenCalledTimes(1);
    expect(gesture.move.mock.calls[0]?.[0]).toEqual({ x: 20, y: 5 });
    window.dispatchEvent(pointer('pointerup', 130, 90));
    expect(gesture.end.mock.calls[0]?.[0]).toEqual({ x: 30, y: -10 });
    expect(gesture.move.mock.calls.at(-1)?.[0]).toEqual({ x: 30, y: -10 });
    expect(target.releasePointerCapture).toHaveBeenCalledWith(1);
  });

  it('ignores other pointers', () => {
    const { gesture } = setup(0);
    window.dispatchEvent(pointer('pointermove', 150, 150, 2));
    window.dispatchEvent(pointer('pointerup', 150, 150, 2));
    expect(gesture.start).not.toHaveBeenCalled();
    expect(gesture.end).not.toHaveBeenCalled();
  });

  it('cancels on Escape and keeps the key from anything else', () => {
    const { gesture, flush } = setup();
    window.dispatchEvent(pointer('pointermove', 120, 100));
    const other = vi.fn();
    document.addEventListener('keydown', other);
    const escapeKey = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(escapeKey);
    expect(gesture.cancel).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(escapeKey.defaultPrevented).toBe(true);
    window.dispatchEvent(pointer('pointerup', 130, 100));
    flush();
    expect(gesture.end).not.toHaveBeenCalled();
    document.removeEventListener('keydown', other);
  });

  it('leaves Escape alone before the gesture starts', () => {
    const { gesture } = setup();
    const escapeKey = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true,
    });
    window.dispatchEvent(escapeKey);
    expect(escapeKey.defaultPrevented).toBe(false);
    expect(gesture.cancel).not.toHaveBeenCalled();
  });

  it('cancels on a cancelled pointer and on stop', () => {
    const first = setup();
    window.dispatchEvent(pointer('pointermove', 120, 100));
    window.dispatchEvent(pointer('pointercancel', 120, 100));
    expect(first.gesture.cancel).toHaveBeenCalledTimes(1);
    const second = setup();
    window.dispatchEvent(pointer('pointermove', 120, 100));
    second.stop();
    second.stop();
    expect(second.gesture.cancel).toHaveBeenCalledTimes(1);
  });

  it('cancels when the pointer capture is lost', () => {
    const { gesture, target, flush } = setup();
    window.dispatchEvent(pointer('pointermove', 120, 100));
    expect(gestureActive()).toBe(true);
    target.dispatchEvent(pointer('lostpointercapture', 120, 100));
    expect(gesture.cancel).toHaveBeenCalledTimes(1);
    expect(gestureActive()).toBe(false);
    window.dispatchEvent(pointer('pointermove', 160, 140));
    flush();
    expect(gesture.move).not.toHaveBeenCalled();
  });

  it('ends a mouse gesture whose button came up unseen', () => {
    const { gesture } = setup();
    window.dispatchEvent(pointer('pointermove', 120, 100, 1, { buttons: 1 }));
    window.dispatchEvent(pointer('pointermove', 140, 110, 1, { buttons: 0 }));
    expect(gesture.end).toHaveBeenCalledTimes(1);
    expect(gesture.end.mock.calls[0]?.[0]).toEqual({ x: 40, y: 10 });
    expect(gesture.cancel).not.toHaveBeenCalled();
    expect(gestureActive()).toBe(false);
  });

  it('counts a gesture as active only past its threshold', () => {
    const { stop } = setup();
    window.dispatchEvent(pointer('pointermove', 101, 100));
    expect(gestureActive()).toBe(false);
    window.dispatchEvent(pointer('pointermove', 120, 100));
    expect(gestureActive()).toBe(true);
    stop();
    expect(gestureActive()).toBe(false);
  });
});
