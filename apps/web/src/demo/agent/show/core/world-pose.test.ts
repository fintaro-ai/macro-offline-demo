import { describe, expect, it } from 'vitest';
import {
  closerPose,
  FULL_POSE,
  mixPose,
  poseRadius,
  poseTransform,
  type Rect,
  STAGE_POSE,
  samePose,
} from './world-pose';

const VIEW = { width: 1280, height: 720 };

/** Where a box of the page shows on screen, for a pose without depth. */
function onScreen(rect: Rect, pose = FULL_POSE) {
  const x = (at: number) =>
    VIEW.width / 2 + pose.x * VIEW.width + (at - VIEW.width / 2) * pose.scale;
  const y = (at: number) =>
    VIEW.height / 2 +
    pose.y * VIEW.height +
    (at - VIEW.height / 2) * pose.scale;
  return {
    left: x(rect.left),
    right: x(rect.left + rect.width),
    top: y(rect.top),
    bottom: y(rect.top + rect.height),
  };
}

describe('closerPose', () => {
  const places: [string, Rect][] = [
    ['the middle', { left: 500, top: 300, width: 260, height: 60 }],
    ['the top left corner', { left: 8, top: 8, width: 120, height: 32 }],
    [
      'the bottom right corner',
      { left: 1150, top: 680, width: 120, height: 32 },
    ],
    ['a tall list', { left: 20, top: 60, width: 220, height: 620 }],
    ['the whole page', { left: 0, top: 0, width: 1280, height: 720 }],
  ];

  it.each(places)('shows %s left of the figure', (_, rect) => {
    const pose = closerPose(rect, VIEW, 1.5);
    const shown = onScreen(rect, pose);
    expect(shown.left).toBeGreaterThanOrEqual(-40);
    expect(shown.right).toBeLessThanOrEqual(VIEW.width * 0.86);
    expect(shown.top).toBeGreaterThanOrEqual(-40);
    // Above what the figure says.
    expect(shown.bottom).toBeLessThanOrEqual(VIEW.height * 0.8);
  });

  it('comes as close as asked when the target fits', () => {
    const small = { left: 500, top: 300, width: 200, height: 40 };
    expect(closerPose(small, VIEW, 1.6).scale).toBe(1.6);
  });

  it('never goes further away than the stage', () => {
    const page = { left: 0, top: 0, width: 1280, height: 720 };
    expect(closerPose(page, VIEW, 1.6).scale).toBe(STAGE_POSE.scale);
  });
});

describe('poseTransform', () => {
  it('leaves out the depth of a flat pose, so text stays sharp', () => {
    expect(poseTransform({ ...FULL_POSE, scale: 1.5 }, VIEW)).toBe(
      'translate(0.00px, 0.00px) scale(1.5000)'
    );
    expect(poseTransform(STAGE_POSE, VIEW)).toContain('perspective(');
  });
});

describe('mixPose', () => {
  it('starts and ends exactly at its poses', () => {
    expect(samePose(mixPose(FULL_POSE, STAGE_POSE, 0), FULL_POSE)).toBe(true);
    expect(samePose(mixPose(FULL_POSE, STAGE_POSE, 1), STAGE_POSE)).toBe(true);
  });

  it('rounds the corners of a lifted page only', () => {
    expect(poseRadius(FULL_POSE)).toBe(0);
    expect(poseRadius(STAGE_POSE)).toBeGreaterThan(0);
  });
});
