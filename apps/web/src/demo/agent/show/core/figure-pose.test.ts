import { describe, expect, it } from 'vitest';
import {
  aimedPose,
  type FigureInput,
  type FigurePose,
  followPose,
  GESTURES,
  STILL_POSE,
} from './figure-pose';

const INPUT: FigureInput = {
  time: 1.2,
  gesture: 'idle',
  since: 0.4,
  speaking: false,
  mouth: 0,
  look: { x: 0, y: 0 },
  reach: { x: -1, y: 0 },
  drift: { x: 0, y: 0 },
};

const numbers = (pose: FigurePose): number[] => Object.values(pose).flat();

describe('aimedPose', () => {
  it.each(GESTURES)('holds itself within reach for %s', (gesture) => {
    for (let time = 0; time < 6; time += 0.13) {
      const pose = aimedPose({ ...INPUT, gesture, time, since: time });
      for (const value of numbers(pose)) {
        expect(Number.isFinite(value)).toBe(true);
        expect(Math.abs(value)).toBeLessThanOrEqual(1.25);
      }
      expect(pose.blink).toBeGreaterThanOrEqual(0);
    }
  });

  it('points with the hand on the side of the work', () => {
    const left = aimedPose({
      ...INPUT,
      gesture: 'point',
      reach: { x: -1, y: 0 },
    });
    const right = aimedPose({
      ...INPUT,
      gesture: 'point',
      reach: { x: 1, y: 0 },
    });
    expect([left.pointLeft, left.pointRight]).toEqual([1, 0]);
    expect([right.pointLeft, right.pointRight]).toEqual([0, 1]);
  });

  it('opens its mouth only while it speaks', () => {
    const open = { ...INPUT, mouth: 0.8 };
    expect(aimedPose({ ...open, speaking: true }).mouth).toBe(0.8);
    expect(aimedPose({ ...open, speaking: false }).mouth).toBe(0);
  });

  it('leans into its own flight', () => {
    expect(aimedPose({ ...INPUT, drift: { x: 1, y: 0 } }).lean).toBeGreaterThan(
      0
    );
    expect(aimedPose({ ...INPUT, drift: { x: -1, y: 0 } }).lean).toBeLessThan(
      0
    );
  });
});

describe('followPose', () => {
  const aim = aimedPose({ ...INPUT, gesture: 'wave' });

  it('gets to the pose, the same way at any frame rate', () => {
    let coarse = STILL_POSE;
    let fine = STILL_POSE;
    for (let at = 0; at < 10; at += 1) coarse = followPose(coarse, aim, 0.1);
    for (let at = 0; at < 100; at += 1) fine = followPose(fine, aim, 0.01);
    expect(fine.right[1]).toBeCloseTo(coarse.right[1], 4);
    expect(fine.right[1]).toBeCloseTo(aim.right[1], 2);
  });

  it('stays where it is when no time passes', () => {
    expect(followPose(STILL_POSE, aim, 0).right).toEqual(STILL_POSE.right);
  });
});
