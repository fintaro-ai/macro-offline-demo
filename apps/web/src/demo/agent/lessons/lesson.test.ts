import { describe, expect, it } from 'vitest';
import {
  type Lesson,
  lessonScenes,
  lessonStepToAgentStep,
  MAX_LESSON_STEPS,
  readLesson,
  readLessons,
} from './lesson';

const LESSON: Lesson = {
  id: 'lesson-1',
  title: 'Write an offer',
  startRoute: '/mail',
  steps: [
    {
      kind: 'click',
      target: { by: 'role', role: 'button', name: 'Reply' },
      label: 'click Reply',
    },
    {
      kind: 'type',
      target: { by: 'role', role: 'textbox', name: 'Body' },
      text: 'Hello',
      label: 'type "Hello"',
    },
    { kind: 'press', key: 'Enter' },
  ],
  skipped: 0,
  recordedAt: '2026-12-02T10:00:00.000Z',
};

describe('reading lessons back from storage', () => {
  it('keeps a lesson that survived JSON', () => {
    expect(readLesson(JSON.parse(JSON.stringify(LESSON)))).toEqual(LESSON);
  });

  it('drops anything malformed', () => {
    expect(readLesson(null)).toBeUndefined();
    expect(readLesson({ id: 1 })).toBeUndefined();
    expect(readLesson({ ...LESSON, steps: 'x' })).toBeUndefined();
    expect(readLesson({ ...LESSON, steps: [] })).toBeUndefined();
    expect(readLessons('nope')).toEqual([]);
  });

  it('drops steps it does not know and keys it does not keep', () => {
    const lesson = readLesson({
      ...LESSON,
      steps: [
        { kind: 'eval', code: 'alert(1)' },
        { kind: 'press', key: 'F5' },
        { kind: 'click', target: { by: 'css', selector: 'a' }, label: 'x' },
        { kind: 'press', key: 'Escape' },
      ],
    });
    expect(lesson?.steps).toEqual([{ kind: 'press', key: 'Escape' }]);
  });

  it('caps the steps and the length of a typed text', () => {
    const many = Array.from({ length: MAX_LESSON_STEPS + 20 }, () => ({
      kind: 'press',
      key: 'Enter',
    }));
    expect(readLesson({ ...LESSON, steps: many })?.steps).toHaveLength(
      MAX_LESSON_STEPS
    );
    const long = readLesson({
      ...LESSON,
      steps: [{ kind: 'type', text: 'a'.repeat(5000), label: 'l' }],
    });
    expect(long?.steps[0]).toMatchObject({ kind: 'type' });
    expect(long?.steps[0]?.kind === 'type' && long.steps[0].text.length).toBe(
      2000
    );
  });
});

describe('repeating a lesson', () => {
  it('turns every kind of step into an agent step', () => {
    expect(
      LESSON.steps.map((step) => lessonStepToAgentStep(step).kind)
    ).toEqual(['click', 'type', 'press']);
    expect(
      lessonStepToAgentStep({ kind: 'navigate', route: '/tasks' }).kind
    ).toBe('navigate');
  });

  it('plays one scene: go back to the start, then each step, then wait for the page', () => {
    const scenes = lessonScenes(LESSON, {
      sceneTitle: 'Replay',
      intro: [],
      outro: [],
      steps: () => [],
    });
    expect(scenes).toHaveLength(1);
    const kinds = scenes[0]?.steps.map((step) => step.kind);
    expect(kinds).toEqual([
      'navigate',
      'click',
      'waitFor',
      'type',
      'waitFor',
      'press',
      'waitFor',
    ]);
  });
});
