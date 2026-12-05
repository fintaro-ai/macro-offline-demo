/**
 * `window.__MACRO_DEMO__.agent.keyboard`: what tests drive (src/demo/README.md).
 * The lessons and the practice, without touching the bar's UI. The practice
 * itself is pressed with real keys (Playwright's keyboard), not through here.
 */
import { unwrap } from 'solid-js/store';
import type { MacroDemoAgentApi } from '../runtime/agent';
import {
  availablePracticeLessons,
  currentLesson,
  forgetProgress,
  type PracticeStart,
  practiceState,
  restartPractice,
  skipLesson,
  startPractice,
  stopPractice,
  toggleHint,
} from './practice';
import { KEY_LESSONS } from './shortcuts';
import { shownLessons } from './steps';

export type KeyboardTestApi = {
  /** Every lesson of the show. */
  lessons: () => { id: string; keys: string[]; practice: boolean }[];
  /** What the last show pressed and what it only showed (a phone presses nothing). */
  shown: () => { pressed: string[]; explained: string[] };
  /** The ids of the lessons the practice can ask for on this page right now. */
  available: () => string[];
  startPractice: (options?: { all?: boolean }) => Promise<PracticeStart>;
  restartPractice: () => Promise<PracticeStart>;
  skip: () => void;
  hint: () => void;
  stop: () => void;
  /** The practice as the bar shows it: lesson asked for, phase, counts. */
  state: () => {
    active: boolean;
    phase: string | undefined;
    lessonId: string | undefined;
    keys: string[];
    done: number;
    total: number;
    wrong: number;
    matched: number;
    known: string[];
    summary: unknown;
  };
  forgetProgress: () => void;
};

/** Adds `keyboard` to the agent's test hook; returns the function that takes it away. */
export function exposeKeyboardApi(): () => void {
  const api: MacroDemoAgentApi | undefined = window.__MACRO_DEMO__?.agent;
  if (!api) return () => undefined;

  const hook: KeyboardTestApi = {
    lessons: () =>
      KEY_LESSONS.map((lesson) => ({
        id: lesson.id,
        keys: [...lesson.keys],
        practice: lesson.practice,
      })),
    shown: shownLessons,
    available: () => availablePracticeLessons().map((lesson) => lesson.id),
    startPractice,
    restartPractice,
    skip: skipLesson,
    hint: toggleHint,
    stop: stopPractice,
    state: () => {
      const session = practiceState.session;
      const item = session?.items[session.index];
      const lesson = currentLesson();
      return {
        active: practiceState.active,
        // The page is being tidied between two lessons: no press counts yet.
        phase: practiceState.settling ? 'settling' : session?.phase,
        lessonId: lesson?.id,
        keys: lesson ? [...lesson.keys] : [],
        done: session
          ? session.index + (session.phase === 'asking' ? 0 : 1)
          : 0,
        total: session?.items.length ?? 0,
        wrong: item?.wrong ?? 0,
        matched: practiceState.matched,
        known: [...practiceState.progress.known],
        summary: structuredClone(unwrap(practiceState.summary)),
      };
    },
    forgetProgress,
  };
  api.keyboard = hook;
  return () => {
    if (api.keyboard === hook) api.keyboard = undefined;
  };
}
