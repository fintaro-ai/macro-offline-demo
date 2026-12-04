import { describe, expect, it } from 'vitest';
import { type PoseSigns, poseOf, tagSide } from './pose';

const REST: PoseSigns = {
  moving: false,
  pressing: false,
  dragging: false,
  typing: false,
  thinking: false,
  waiting: false,
  aiming: false,
  done: false,
};

describe('poseOf', () => {
  it('is idle when nothing holds', () => {
    expect(poseOf(REST)).toBe('idle');
  });

  it('names each state by itself', () => {
    expect(poseOf({ ...REST, moving: true })).toBe('moving');
    expect(poseOf({ ...REST, aiming: true })).toBe('hover');
    expect(poseOf({ ...REST, pressing: true })).toBe('press');
    expect(poseOf({ ...REST, dragging: true })).toBe('drag');
    expect(poseOf({ ...REST, typing: true })).toBe('typing');
    expect(poseOf({ ...REST, thinking: true })).toBe('thinking');
    expect(poseOf({ ...REST, waiting: true })).toBe('waiting');
    expect(poseOf({ ...REST, done: true })).toBe('done');
  });

  it('shows the press on a target it aimed at', () => {
    expect(poseOf({ ...REST, aiming: true, pressing: true })).toBe('press');
  });

  it('keeps saying that it waits or thinks while its hand moves', () => {
    expect(poseOf({ ...REST, waiting: true, moving: true })).toBe('waiting');
    expect(poseOf({ ...REST, thinking: true, moving: true })).toBe('thinking');
  });

  it('flies to a target before it hovers it', () => {
    expect(poseOf({ ...REST, aiming: true, moving: true })).toBe('moving');
  });

  it('types where it clicked, whatever it aimed at', () => {
    expect(poseOf({ ...REST, aiming: true, typing: true })).toBe('typing');
  });

  it('is done only once nothing else goes on', () => {
    expect(poseOf({ ...REST, done: true, moving: true })).toBe('moving');
  });
});

describe('tagSide', () => {
  it('puts the tag right of the pointer where it fits', () => {
    expect(tagSide(100, 90, 390, 16)).toBe('right');
  });

  it('turns it to the left at the right edge, so it is never cut off', () => {
    expect(tagSide(360, 90, 390, 16)).toBe('left');
  });

  it('keeps it right when neither side has room', () => {
    expect(tagSide(60, 200, 240, 16)).toBe('right');
  });
});
