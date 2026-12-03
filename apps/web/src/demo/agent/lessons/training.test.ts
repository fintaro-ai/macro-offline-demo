import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Lesson, type LessonStep, MAX_LESSONS } from './lesson';
import type { Recording } from './recorder';
import {
  createTraining,
  LESSONS_STORAGE_KEY,
  loadLessons,
} from './training';

/** What the next recording "saw"; the real recorder needs trusted events. */
let seen: Recording = { startRoute: '/mail', steps: [], skipped: 0 };
const cancelled = vi.fn();

vi.mock('./recorder', () => ({
  startRecording: (onChange: (count: number) => void) => {
    onChange(seen.steps.length);
    return { stop: () => seen, cancel: cancelled };
  },
}));

const CLICK: LessonStep = {
  kind: 'click',
  target: { by: 'role', role: 'button', name: 'Sent' },
  label: 'click Sent',
};

function stored(): Lesson[] {
  return JSON.parse(localStorage.getItem(LESSONS_STORAGE_KEY) ?? '[]');
}

beforeEach(() => {
  localStorage.clear();
  cancelled.mockClear();
  seen = { startRoute: '/mail', steps: [CLICK], skipped: 0 };
});

describe('training the agent', () => {
  it('saves what was shown under the given name, in this browser', () => {
    const training = createTraining();
    training.start('  Show folders ');
    expect(training.state.recording).toBe(true);
    expect(training.state.stepCount).toBe(1);

    const lesson = training.finish('Task 1');
    expect(lesson).toMatchObject({
      title: 'Show folders',
      startRoute: '/mail',
      steps: [CLICK],
    });
    expect(training.state.recording).toBe(false);
    expect(training.state.lastSavedId).toBe(lesson?.id);
    expect(training.state.lessons).toHaveLength(1);
    expect(stored().map((entry) => entry.title)).toEqual(['Show folders']);
  });

  it('uses the default name when none was given', () => {
    const training = createTraining();
    training.start();
    expect(training.finish('Task 1')?.title).toBe('Task 1');
  });

  it('keeps nothing when nothing was seen, and says how much it could not name', () => {
    seen = { startRoute: '/mail', steps: [], skipped: 2 };
    const training = createTraining();
    training.start('Empty');
    expect(training.finish('Task 1')).toBeUndefined();
    expect(training.state.lessons).toHaveLength(0);
    expect(training.state.lastSkipped).toBe(2);
    expect(localStorage.getItem(LESSONS_STORAGE_KEY)).toBeNull();
  });

  it('does not finish what was never started', () => {
    expect(createTraining().finish('Task 1')).toBeUndefined();
  });

  it('forgets a cancelled recording', () => {
    const training = createTraining();
    training.start('Cancelled');
    training.cancel();
    expect(cancelled).toHaveBeenCalled();
    expect(training.state.recording).toBe(false);
    expect(training.finish('Task 1')).toBeUndefined();
    expect(training.state.lessons).toHaveLength(0);
  });

  it('lists the newest lesson first and keeps a limited number', () => {
    const training = createTraining();
    for (let index = 0; index < MAX_LESSONS + 3; index += 1) {
      training.start(`Lesson ${index}`);
      training.finish('Task');
    }
    expect(training.state.lessons).toHaveLength(MAX_LESSONS);
    expect(training.state.lessons[0]?.title).toBe(`Lesson ${MAX_LESSONS + 2}`);
    expect(stored()).toHaveLength(MAX_LESSONS);
  });

  it('reads the lessons of an earlier visit and drops what is malformed', () => {
    const kept: Lesson = {
      id: 'lesson-kept',
      title: 'Kept',
      startRoute: '/tasks',
      steps: [CLICK],
      skipped: 0,
      recordedAt: '2026-12-02T10:00:00.000Z',
    };
    localStorage.setItem(
      LESSONS_STORAGE_KEY,
      JSON.stringify([kept, { id: 'broken' }, 'nonsense'])
    );
    expect(loadLessons()).toEqual([kept]);
    expect(createTraining().find('lesson-kept')).toEqual(kept);

    localStorage.setItem(LESSONS_STORAGE_KEY, '{not json');
    expect(loadLessons()).toEqual([]);
  });

  it('forgets a lesson here and in the browser', () => {
    const training = createTraining();
    training.start('Forget me');
    const lesson = training.finish('Task 1');
    training.forget(lesson?.id ?? '');
    expect(training.state.lessons).toHaveLength(0);
    expect(stored()).toEqual([]);
  });

  it('notes the lesson a repeat failed at until it is shown or forgotten again', () => {
    const training = createTraining();
    training.start('Stuck');
    const id = training.finish('Task 1')?.id ?? '';

    training.setStuck(id);
    expect(training.state.stuckId).toBe(id);
    training.start('Another');
    expect(training.state.stuckId).toBeUndefined();
    training.finish('Task 2');

    training.setStuck(id);
    training.forget(id);
    expect(training.state.stuckId).toBeUndefined();
  });
});
