import { describe, expect, it } from 'vitest';
import {
  arrivingPose,
  leavingPose,
  partOf,
  TRANSITIONS,
  type TransitionKind,
  transitionTimes,
} from './transitions';
import {
  poseTransform,
  STAGE_POSE,
  samePose,
  type WorldPose,
} from './world-pose';

/** Off the screen, on its edge, faded, or (iris) under the closed light. */
function outOfSight(kind: TransitionKind, pose: WorldPose): boolean {
  if (kind === 'iris') return true;
  return (
    pose.opacity === 0 ||
    Math.abs(pose.turn) >= 89.9 ||
    Math.abs(pose.x) >= 1.1 ||
    Math.abs(pose.y) >= 1.1
  );
}

describe.each(TRANSITIONS)('the %s', (kind) => {
  it('takes the app from where it stands until it is out of sight', () => {
    const from = { ...STAGE_POSE, scale: 1.3, turn: 0 };
    expect(samePose(leavingPose(kind, 0, from), from)).toBe(true);
    expect(outOfSight(kind, leavingPose(kind, 1, from))).toBe(true);
  });

  it('brings it back onto the stage from out of sight', () => {
    expect(outOfSight(kind, arrivingPose(kind, 0, STAGE_POSE))).toBe(true);
    expect(arrivingPose(kind, 1, STAGE_POSE)).toEqual(STAGE_POSE);
  });

  it('gives a transform in every frame', () => {
    const view = { width: 1280, height: 720 };
    for (let p = 0; p <= 1; p += 0.05) {
      const poses = [
        leavingPose(kind, p, STAGE_POSE),
        arrivingPose(kind, p, STAGE_POSE),
      ];
      for (const pose of poses) {
        expect(poseTransform(pose, view)).not.toContain('NaN');
        expect(pose.opacity).toBeGreaterThanOrEqual(0);
        expect(pose.opacity).toBeLessThanOrEqual(1);
      }
    }
  });

  it('has its card on before the app is needed, and the app back after it', () => {
    const times = transitionTimes(kind);
    expect(times.cardInAt).toBeLessThanOrEqual(times.leave);
    expect(times.arriveAt).toBeLessThanOrEqual(times.cardOut);
  });
});

it('partOf runs from 0 to 1 within its part', () => {
  expect([
    partOf(0, 100, 200),
    partOf(200, 100, 200),
    partOf(900, 100, 200),
  ]).toEqual([0, 0.5, 1]);
});
