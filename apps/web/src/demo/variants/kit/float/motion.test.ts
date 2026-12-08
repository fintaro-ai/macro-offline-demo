/**
 * Window motion: the FLIP and fly transforms, the keyframes each motion
 * runs, leaving motions holding their end, and reduced motion fading.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  closeOut,
  DURATION,
  flip,
  flipTransform,
  flyFrom,
  flyTo,
  flyTransform,
  moveBetween,
  popIn,
  reducedMotion,
  revealAfter,
  setReducedMotion,
} from './motion';

type Call = { keyframes: Keyframe[]; options: KeyframeAnimationOptions };

function animated() {
  const element = document.createElement('div');
  const calls: Call[] = [];
  const cancels: ReturnType<typeof vi.fn>[] = [];
  element.animate = vi.fn((keyframes, options) => {
    calls.push({
      keyframes: keyframes as Keyframe[],
      options: options as KeyframeAnimationOptions,
    });
    const animation = {
      onfinish: null as null | (() => void),
      oncancel: null as null | (() => void),
      cancel: vi.fn(() => animation.oncancel?.()),
    };
    cancels.push(animation.cancel);
    return animation as unknown as Animation;
  }) as typeof element.animate;
  return { element, calls, cancels };
}

const AT = { left: 100, top: 50, width: 800, height: 600 };
const ITEM = { left: -40, top: 300, width: 40, height: 40 };

afterEach(() => {
  setReducedMotion(undefined);
  vi.unstubAllGlobals();
});

describe('transforms', () => {
  it('draws a box laid out at `after` where `before` is', () => {
    expect(
      flipTransform({ left: 0, top: 0, width: 400, height: 300 }, AT)
    ).toBe('translate(-100px, -50px) scale(0.5, 0.5)');
  });

  it('shrinks a window into the middle of its launcher entry', () => {
    // Scale 40/800; the 40x30 box centres on (-20, 320).
    expect(flyTransform(ITEM, AT)).toBe('translate(-140px, 255px) scale(0.05)');
  });
});

describe('motions', () => {
  it('flies in from the launcher, fading in over its start, without a fill', () => {
    setReducedMotion(false);
    const { element, calls } = animated();
    flyFrom(element, ITEM, AT);
    const [call] = calls;
    expect(call?.options.duration).toBe(DURATION.open);
    expect(call?.options.fill ?? 'none').toBe('none');
    expect(call?.keyframes[0]).toMatchObject({
      transform: flyTransform(ITEM, AT),
      opacity: 0,
    });
    expect(call?.keyframes[1]?.offset).toBeCloseTo(
      DURATION.fadeIn / DURATION.open
    );
    expect(call?.keyframes.at(-1)).toMatchObject({ transform: 'none' });
  });

  it('holds a leaving motion at its end until it is cancelled', async () => {
    setReducedMotion(false);
    const { element, calls, cancels } = animated();
    const motion = flyTo(element, AT, ITEM);
    expect(calls[0]?.options.fill).toBe('forwards');
    expect(calls[0]?.keyframes.at(-1)).toMatchObject({ opacity: 0 });
    closeOut(element);
    expect(calls[1]?.options).toMatchObject({
      duration: DURATION.close,
      fill: 'forwards',
    });
    motion.cancel();
    expect(cancels[0]).toHaveBeenCalled();
    await expect(motion.finished).resolves.toBeUndefined();
  });

  it('keeps a window unseen while its stand-in flies, then fades it in', () => {
    setReducedMotion(false);
    const { element, calls } = animated();
    revealAfter(element, 200);
    const [call] = calls;
    expect(call?.options.duration).toBe(200 + DURATION.fadeIn);
    expect(call?.keyframes.map((frame) => frame.opacity)).toEqual([0, 0, 1]);
    expect(call?.keyframes[1]?.offset).toBeCloseTo(
      200 / (200 + DURATION.fadeIn)
    );
    // A view lays out as the window shows: nothing scales it.
    popIn(element);
    for (const { keyframes } of calls)
      for (const frame of keyframes)
        expect(String(frame.transform ?? '')).not.toMatch(/scale/);
  });

  it('FLIPs from the old box to the new one', () => {
    setReducedMotion(false);
    const { element, calls } = animated();
    const before = { left: 0, top: 0, width: 400, height: 300 };
    flip(element, before, AT, { duration: DURATION.drop });
    expect(calls[0]?.options.duration).toBe(DURATION.drop);
    expect(calls[0]?.keyframes[0]?.transform).toBe(flipTransform(before, AT));
    expect(calls[0]?.keyframes[1]?.transform).toBe('none');
  });

  it('fades for 120 ms instead under reduced motion', () => {
    setReducedMotion(true);
    const { element, calls } = animated();
    flyFrom(element, ITEM, AT);
    flip(element, ITEM, AT);
    closeOut(element);
    moveBetween(element, 'none', 'translate(10px, 0px)');
    for (const call of calls.slice(0, 3)) {
      expect(call.options.duration).toBe(DURATION.reduced);
      expect(call.keyframes.some((frame) => 'transform' in frame)).toBe(false);
    }
    // A move without a fade has nothing to show under reduced motion.
    expect(calls).toHaveLength(3);
    expect(calls[2]?.options.fill).toBe('forwards');
  });

  it('is done at once where Web Animations are missing', async () => {
    setReducedMotion(false);
    const element = document.createElement('div');
    Object.defineProperty(element, 'animate', { value: undefined });
    await expect(flyFrom(element, ITEM, AT).finished).resolves.toBeUndefined();
  });
});

describe('reducedMotion', () => {
  it('follows the system setting unless forced', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
    );
    expect(reducedMotion()).toBe(true);
    setReducedMotion(false);
    expect(reducedMotion()).toBe(false);
  });
});
