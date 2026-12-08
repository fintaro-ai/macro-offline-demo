import { describe, expect, it } from 'vitest';
import {
  finishProcess,
  type KitProcessStep,
  NO_PROGRESS,
  processPlay,
  shownSteps,
  startStep,
  stepState,
} from './process';

const step = (id: string, module: string): KitProcessStep => ({
  id,
  module,
  route: `/${module}`,
  icon: 'window',
  labelKey: 'demoVariants.wtProcessBook',
  hintKey: 'demoVariants.wtProcessBookHint',
  keywords: [],
});

const STEPS = [
  step('book', 'booking-links'),
  step('write', 'mail'),
  step('offer', 'documents'),
  step('contract', 'contracts'),
];

describe('process progress', () => {
  it('marks the step opened last and ticks the one before off', () => {
    let progress = startStep(NO_PROGRESS, 'book');
    expect(stepState(progress, 'book')).toBe('current');
    expect(stepState(progress, 'write')).toBe('todo');
    progress = startStep(progress, 'write');
    expect(stepState(progress, 'book')).toBe('done');
    expect(stepState(progress, 'write')).toBe('current');
    // Going back to a done step makes it current again.
    progress = startStep(progress, 'book');
    expect(progress).toEqual({ current: 'book', done: ['write'] });
  });

  it('keeps the same progress when the step in progress opens again', () => {
    const progress = startStep(NO_PROGRESS, 'offer');
    expect(startStep(progress, 'offer')).toBe(progress);
  });

  it('ticks the last step off when the process ends', () => {
    const progress = finishProcess(startStep(NO_PROGRESS, 'contract'));
    expect(progress).toEqual({ done: ['contract'] });
    expect(finishProcess(NO_PROGRESS)).toBe(NO_PROGRESS);
  });
});

describe('processPlay', () => {
  it('opens the second step beside the first, then the rest in turn', () => {
    const moves = processPlay(STEPS);
    expect(moves.map((move) => [move.step.id, move.beside])).toEqual([
      ['book', undefined],
      ['write', 'booking-links'],
      ['offer', undefined],
      ['contract', undefined],
    ]);
  });

  it('puts nothing beside a step of the same module', () => {
    const moves = processPlay([step('a', 'mail'), step('b', 'mail')]);
    expect(moves[1]?.beside).toBeUndefined();
  });
});

describe('shownSteps', () => {
  it('drops the steps whose screens the demo hides', () => {
    const shown = shownSteps(STEPS, (route) => route !== '/contracts');
    expect(shown.map((each) => each.id)).toEqual(['book', 'write', 'offer']);
  });
});
