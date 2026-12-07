/**
 * The steps of one shortcut in the keyboard chapter: the keys are shown large
 * in the app's hotkey style, the agent says what they do, presses them as real
 * key events (`press.ts`) and checks that the app did what the shortcut is
 * for. On a phone there is no keyboard: the keys are shown and explained, and
 * nothing is pressed.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { RunResult } from '../core/runner';
import {
  type AgentStep,
  assert,
  type CallContext,
  call,
  navigate,
  pause,
  type ScriptContext,
  say,
  waitFor,
} from '../core/script';
import { hideKeys, pressKeysCue, showKeys } from '../fx/cues';
import { openLayer } from '../runtime/driver';
import { pressKey } from '../runtime/events';
import { pressHotkey } from './press';
import { REGISTRY_LOOKUP } from './registry';
import {
  clearFocus,
  closeLayers,
  closeSecondPane,
  SPLIT_MARK,
  showNavigation,
  wait,
} from './screen';
import { type KeyLesson, lessonAvailable } from './shortcuts';

/** How long a key stays down in the cue, and the gap between two presses of a sequence. */
const KEY_DOWN_MS = 220;
const SEQUENCE_GAP_MS = 380;
/** How long the result stays on screen before the next shortcut. */
const RESULT_HOLD_MS = 1500;

/**
 * What the last show did, for the end-to-end check: the lessons whose keys
 * were pressed (the first key of each press), and those whose keys were shown
 * large. A phone shows and presses nothing.
 */
const shown: { pressed: string[]; explained: string[] } = {
  pressed: [],
  explained: [],
};

export function shownLessons(): { pressed: string[]; explained: string[] } {
  return { pressed: [...shown.pressed], explained: [...shown.explained] };
}

/**
 * What a show stopped half-way may have left: `pressed` once the agent
 * pressed a key of the app, `inLesson` while a lesson's keys are shown (its
 * result, a menu or a dialog, may still be open).
 */
const showState = { pressed: false, inLesson: false };

/** Starts a show with an empty log. */
export function resetShownLessons(): AgentStep {
  return call(
    () => {
      shown.pressed = [];
      shown.explained = [];
      showState.pressed = false;
      showState.inLesson = false;
    },
    { label: 'start the shortcut log' }
  );
}

/**
 * Ends any run's part in a show, called once per run with how it ended. A
 * show that was stopped or failed half-way gets the page put back: the
 * navigation shown again, a second pane closed and, when a lesson was cut
 * off, its menu or dialog closed. A show that ran to its end tidied the page
 * itself, so only its state is forgotten; otherwise a later run of another
 * chapter that is stopped would act on it and close a second pane or show a
 * navigation the person chose. A page the show never pressed a key on is
 * left alone. Synchronous, so a run started right after it cannot interleave.
 */
export function settleShow(status: RunResult['status']): void {
  const { pressed, inLesson } = showState;
  showState.pressed = false;
  showState.inLesson = false;
  if (status === 'done' || !pressed) return;
  showNavigation();
  closeSecondPane();
  if (inLesson && openLayer()) pressKey('Escape');
}

/** What shows that a lesson's shortcut did its work. */
export type Outcome = {
  check: (screen: CallContext) => boolean;
  /** Says what was expected when it did not happen (for the run log). */
  message: string;
};

const ROUTE_OUTCOME = (prefix: string): Outcome => ({
  check: (screen) => {
    const route = screen.route();
    return route === prefix || route.startsWith(`${prefix}/`);
  },
  message: `the ${prefix} view`,
});

const LAYER_OUTCOME: Outcome = {
  check: () => openLayer() !== undefined,
  message: 'a dialog or menu open',
};

/** Lessons whose result is a view that is not the start page. */
const LEAVES_HOME = new Set(['search', 'settings']);

/** The result of each lesson, as the real app shows it. */
export const OUTCOMES: Readonly<Record<string, Outcome>> = {
  'command-menu': LAYER_OUTCOME,
  search: ROUTE_OUTCOME('/search'),
  create: LAYER_OUTCOME,
  'go-home': ROUTE_OUTCOME('/home'),
  'go-tasks': ROUTE_OUTCOME('/tasks'),
  'go-mail': ROUTE_OUTCOME('/mail'),
  'go-calendar': ROUTE_OUTCOME('/calendar'),
  'go-channels': ROUTE_OUTCOME('/channels'),
  'go-files': ROUTE_OUTCOME('/drive'),
  'toggle-navigation': {
    check: () =>
      document.querySelector('[data-view-sidebar-toggle="expand"]') !== null,
    message: 'the navigation hidden',
  },
  shortcuts: LAYER_OUTCOME,
  settings: ROUTE_OUTCOME('/settings'),
  'new-pane': {
    check: () => location.hash.includes(SPLIT_MARK),
    message: 'a second pane',
  },
  'close-pane': {
    check: () => !location.hash.includes(SPLIT_MARK),
    message: 'the second pane closed',
  },
};

/** Layers closed, no field focused, the page as a shortcut expects it. */
export function prepareScreen(): AgentStep {
  return call(
    async () => {
      clearFocus();
      await closeLayers();
      showNavigation();
      clearFocus();
    },
    { label: 'clear the page for the shortcut' }
  );
}

/**
 * The agent presses the lesson's keys, lighting each one in the cue. The
 * gaps are real time, not the run's speed: the app's leader key ("g", then a
 * letter) needs a moment to take the first press in, and a view that has just
 * loaded needs it longest.
 */
export function pressLessonSteps(lesson: KeyLesson): AgentStep[] {
  return lesson.keys.map((key, index) =>
    call(
      async () => {
        showState.pressed = true;
        if (index === 0) shown.pressed.push(lesson.id);
        else await wait(SEQUENCE_GAP_MS);
        pressKeysCue(index);
        pressHotkey(key);
        await wait(KEY_DOWN_MS);
        pressKeysCue(-1);
      },
      { label: `press ${key}` }
    )
  );
}

/** Shows the keys large; they stay until `hideKeysStep`. */
export function showKeysStep(
  context: ScriptContext,
  lesson: KeyLesson
): AgentStep {
  return call(
    () => {
      shown.explained.push(lesson.id);
      showState.inLesson = true;
      showKeys(lesson.keys, context.t(lesson.promptKey));
    },
    { label: `show the keys of ${lesson.id}` }
  );
}

export function hideKeysStep(): AgentStep {
  return call(
    () => {
      showState.inLesson = false;
      hideKeys();
    },
    { label: 'hide the keys' }
  );
}

/** The navigation shown again, after `cmd+.` hid it. */
export const NAVIGATION_SHOWN: Outcome = {
  check: () =>
    document.querySelector('[data-view-sidebar-toggle="expand"]') === null,
  message: 'the navigation shown',
};

export type LessonOptions = {
  /** What the agent says instead of the lesson's own sentence. */
  showKey?: TranslationKey;
  /** What shows that it worked, instead of the lesson's own result. */
  outcome?: Outcome;
  /** False leaves the page as it is (a second press of the same shortcut). */
  prepare?: boolean;
};

/**
 * One shortcut, start to end: keys shown, said, pressed, the result checked
 * and held for a moment. A phone shows and explains the keys only. On a
 * desktop a shortcut the app's registry no longer holds is left out whole,
 * so the show never presses a key that does nothing. Whether it is held is
 * read once, as the lesson starts: a registration that comes or goes while
 * it runs (the go-to links register again as flags load) never cuts it in
 * half.
 */
export function lessonSteps(
  context: ScriptContext,
  lesson: KeyLesson,
  options: LessonOptions = {}
): AgentStep[] {
  const narration = say(context.t(options.showKey ?? lesson.showKey));
  if (context.touch) {
    return [
      showKeysStep(context, lesson),
      narration,
      pause(RESULT_HOLD_MS),
      hideKeysStep(),
    ];
  }

  const outcome = options.outcome ?? OUTCOMES[lesson.id];
  const steps: AgentStep[] = [
    ...(options.prepare === false ? [] : [prepareScreen()]),
    waitFor({ idle: true }),
    showKeysStep(context, lesson),
    narration,
    ...pressLessonSteps(lesson),
    ...(outcome
      ? [
          assert({
            check: outcome.check,
            message: outcome.message,
            retries: 3,
          }),
        ]
      : []),
    pause(RESULT_HOLD_MS),
    hideKeysStep(),
    // The search and the settings are views of their own: back to the start.
    ...(LEAVES_HOME.has(lesson.id) ? [navigate('/home')] : []),
  ];
  let available: boolean | undefined;
  const read = () => lessonAvailable(lesson, REGISTRY_LOOKUP);
  return steps.map((step, index) => ({
    ...step,
    when:
      index === 0
        ? () => {
            available = read();
            return available;
          }
        : () => {
            available ??= read();
            return available;
          },
  }));
}
