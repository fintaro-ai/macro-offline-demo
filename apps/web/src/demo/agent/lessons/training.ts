/**
 * "Train Fintaro": the visitor shows a task once, the agent keeps it as a
 * lesson and repeats it with its own cursor. This holds the reactive state
 * the panel and the recorder bar show (recording or not, how many steps, the
 * saved lessons) and keeps the lessons in this browser's localStorage under
 * `macro-demo:fintaro-lessons`. Everything stays on the page.
 */
import { createStore } from 'solid-js/store';
import {
  type Lesson,
  MAX_LESSONS,
  readLessons,
} from './lesson';
import { type Recorder, startRecording } from './recorder';

export const LESSONS_STORAGE_KEY = 'macro-demo:fintaro-lessons';

export type TrainingState = {
  recording: boolean;
  /** The name given when the recording began; empty for the default. */
  name: string;
  stepCount: number;
  lessons: Lesson[];
  /** The id of the lesson just saved, for the panel to point at. */
  lastSavedId: string | undefined;
  /** The recording had actions the recorder could not name. */
  lastSkipped: number;
  /** The id of the lesson whose last repeat failed, for the panel to say so. */
  stuckId: string | undefined;
};

export type Training = {
  state: TrainingState;
  start: (name?: string) => void;
  /** Saves what was shown; undefined when nothing was recorded. */
  finish: (defaultName: string) => Lesson | undefined;
  cancel: () => void;
  forget: (lessonId: string) => void;
  find: (lessonId: string) => Lesson | undefined;
  /** Notes that a repeat of this lesson failed; undefined clears the note. */
  setStuck: (lessonId: string | undefined) => void;
};

/** The lessons kept in this browser (the commands read them without a store). */
export function loadLessons(): Lesson[] {
  try {
    const raw = localStorage.getItem(LESSONS_STORAGE_KEY);
    return raw ? readLessons(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function save(lessons: readonly Lesson[]): void {
  try {
    localStorage.setItem(LESSONS_STORAGE_KEY, JSON.stringify(lessons));
  } catch {
    // Storage can be full or blocked: the lessons then last until the reload.
  }
}

export function createTraining(): Training {
  const [state, setState] = createStore<TrainingState>({
    recording: false,
    name: '',
    stepCount: 0,
    lessons: loadLessons(),
    lastSavedId: undefined,
    lastSkipped: 0,
    stuckId: undefined,
  });
  let recorder: Recorder | undefined;

  const end = () => {
    recorder?.cancel();
    recorder = undefined;
    setState({ recording: false, stepCount: 0, name: '' });
  };

  return {
    state,
    start: (name = '') => {
      recorder?.cancel();
      setState({
        recording: true,
        name: name.trim(),
        stepCount: 0,
        lastSavedId: undefined,
        lastSkipped: 0,
        stuckId: undefined,
      });
      recorder = startRecording((count) => setState('stepCount', count));
    },
    finish: (defaultName) => {
      if (!recorder) return undefined;
      const recording = recorder.stop();
      const name = state.name || defaultName;
      recorder = undefined;
      setState({ recording: false, stepCount: 0, name: '' });
      if (recording.steps.length === 0) {
        setState('lastSkipped', recording.skipped);
        return undefined;
      }

      const now = new Date();
      const lesson: Lesson = {
        id: `lesson-${now.getTime().toString(36)}`,
        title: name,
        startRoute: recording.startRoute,
        steps: recording.steps,
        skipped: recording.skipped,
        recordedAt: now.toISOString(),
      };
      const lessons = [lesson, ...state.lessons].slice(0, MAX_LESSONS);
      setState({
        lessons,
        lastSavedId: lesson.id,
        lastSkipped: recording.skipped,
      });
      save(lessons);
      return lesson;
    },
    cancel: end,
    forget: (lessonId) => {
      const lessons = state.lessons.filter((entry) => entry.id !== lessonId);
      setState('lessons', lessons);
      if (state.stuckId === lessonId) setState('stuckId', undefined);
      save(lessons);
    },
    find: (lessonId) => state.lessons.find((entry) => entry.id === lessonId),
    setStuck: (lessonId) => setState('stuckId', lessonId),
  };
}
