/**
 * "Du bist dran": the controller of the keyboard practice. It asks for one
 * shortcut after the other (`session.ts`), listens for the person's own key
 * presses (`matcher.ts`) and keeps the screen tidy between two lessons. A
 * right press goes through to the app, so the real result shows; a wrong one
 * is held back, so nothing unexpected happens. Nothing is tracked or sent:
 * the lessons known by heart stay in this browser's localStorage under
 * `macro-demo:keyboard-practice` and nowhere else.
 *
 * One practice per page, like the agent's effects (`../fx/cues.ts`): the
 * agent's commands, the panel, the bar and the test hook all share it.
 */
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { createStore } from 'solid-js/store';
import { isAgentKey } from '../../agent-keys';
import { detach } from '../../runtime/timing';
import { createSequenceMatcher, hotkeyOf } from './matcher';
import { isMacPlatform } from './press';
import { REGISTRY_LOOKUP } from './registry';
import { isOwnUi, tidyScreen } from './screen';
import {
  advance,
  currentItem,
  EMPTY_PROGRESS,
  hintShown,
  markCorrect,
  markWrong,
  type Progress,
  readProgress,
  type Session,
  type SessionItem,
  type Summary,
  sessionIds,
  skip,
  startSession,
  summarize,
  updateProgress,
} from './session';
import {
  findLesson,
  type KeyLesson,
  practiceLessons,
  resolveLessons,
} from './shortcuts';

export const PRACTICE_STORAGE_KEY = 'macro-demo:keyboard-practice';

/** How long the result of a right press stays on screen before the next lesson. */
export const ANSWER_HOLD_MS = 1600;
/** How long a wrong press stays named in the feedback. */
const WRONG_HOLD_MS = 1800;

export type PracticeStart =
  /** The practice runs. */
  | 'started'
  /** A phone or tablet has no hardware keyboard to ask for. */
  | 'touch'
  /** The registry holds none of the lessons right now. */
  | 'empty';

export type PracticeState = {
  active: boolean;
  session: Session | undefined;
  /** Presses of the current sequence matched so far ("g" of "g, h"). */
  matched: number;
  /** The person asked for the answer. */
  hintRequested: boolean;
  /** Set while the last wrong press is named in the feedback. */
  wrongShown: boolean;
  /** The page is being tidied: presses are held back until the lesson shows. */
  settling: boolean;
  /** What a finished session ended with. */
  summary: Summary | undefined;
  progress: Progress;
};

function emptyState(progress: Progress): PracticeState {
  return {
    active: false,
    session: undefined,
    matched: 0,
    hintRequested: false,
    wrongShown: false,
    settling: false,
    summary: undefined,
    progress,
  };
}

/** The ids the progress may hold: every lesson that can be practised. */
function practiceIds(): string[] {
  return practiceLessons().map((lesson) => lesson.id);
}

/** What was kept in this browser; nothing when storage is empty or blocked. */
export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(PRACTICE_STORAGE_KEY);
    return raw ? readProgress(JSON.parse(raw), practiceIds()) : EMPTY_PROGRESS;
  } catch {
    return EMPTY_PROGRESS;
  }
}

function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage can be full or blocked: the progress then lasts until the reload.
  }
}

const [state, setState] = createStore<PracticeState>(
  emptyState(EMPTY_PROGRESS)
);

export const practiceState: PracticeState = state;

/** The lessons "Du bist dran" can ask for on this page right now. */
export function availablePracticeLessons(): KeyLesson[] {
  return resolveLessons(practiceLessons(), REGISTRY_LOOKUP);
}

/** The lesson of the item being asked for. */
export function currentLesson(): KeyLesson | undefined {
  const item = state.session ? currentItem(state.session) : undefined;
  return item ? findLesson(item.id) : undefined;
}

/** Whether the answer shows now: after two wrong presses or on request. */
export function hintVisible(): boolean {
  return state.session ? hintShown(state.session, state.hintRequested) : false;
}

let matcher = createSequenceMatcher([]);
let listening = false;
let answerTimer: ReturnType<typeof setTimeout> | undefined;
let wrongTimer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;

function clearTimers(): void {
  clearTimeout(answerTimer);
  clearTimeout(wrongTimer);
  answerTimer = undefined;
  wrongTimer = undefined;
}

/**
 * The screen every lesson starts from (`screen.ts`). No press counts while it
 * is being tidied.
 */
export async function resetScreen(): Promise<void> {
  setState('settling', true);
  try {
    await tidyScreen();
  } finally {
    setState('settling', false);
  }
}

/** Whether an untrusted-or-agent key must be left to the app, not read as a press. */
function isOwnKey(event: KeyboardEvent): boolean {
  return !event.isTrusted || isAgentKey(event);
}

/** The bar's keys (Tab to a button, Enter, Space) keep working for the keyboard. */
function isBarNavigation(event: KeyboardEvent): boolean {
  if (!(event.target instanceof Element) || !isOwnUi(event.target))
    return false;
  return ['Tab', 'Enter', ' '].includes(event.key);
}

function holdBack(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopImmediatePropagation();
}

function finishIfOver(): void {
  const session = state.session;
  if (!session || session.phase !== 'finished') return;
  const progress = updateProgress(state.progress, session);
  saveProgress(progress);
  setState({ summary: summarize(session), progress, matched: 0 });
}

function enterLesson(next: Session): void {
  const item = currentItem(next);
  const lesson = item ? findLesson(item.id) : undefined;
  matcher = createSequenceMatcher(lesson?.keys ?? []);
  setState({
    session: next,
    matched: 0,
    hintRequested: false,
    wrongShown: false,
  });
  finishIfOver();
}

/** Resets the screen, then asks for the next lesson (or ends the session). */
async function moveOn(from: Session, token: number): Promise<void> {
  const next = advance(from);
  if (next.phase !== 'finished') await resetScreen();
  if (token !== generation || !state.active) return;
  enterLesson(next);
  if (next.phase === 'finished') await resetScreen();
}

function onKeyDown(event: KeyboardEvent): void {
  if (!state.active || !state.session || isOwnKey(event)) return;
  if (event.repeat || isBarNavigation(event)) return;
  if (state.settling) {
    holdBack(event);
    return;
  }

  const hotkey = hotkeyOf(event, isMacPlatform());
  // A modifier on its own is no answer, and the app has nothing to do with it.
  if (hotkey === undefined) return;

  const session = state.session;
  if (session.phase !== 'asking') {
    // The result of a right press is showing; keep the page as it is.
    holdBack(event);
    return;
  }

  const feed = matcher.feed(hotkey, event.timeStamp);
  setState('matched', matcher.matched());

  if (feed === 'progress') return;
  if (feed === 'match') {
    // The press reaches the app: the person sees the real result.
    const answered = markCorrect(session);
    setState({ session: answered, hintRequested: false, wrongShown: false });
    clearTimers();
    const token = generation;
    answerTimer = setTimeout(
      () => detach(moveOn(answered, token), 'the keyboard practice'),
      ANSWER_HOLD_MS
    );
    return;
  }

  holdBack(event);
  const wrong = markWrong(session, hotkey);
  setState({ session: wrong, wrongShown: true, matched: 0 });
  clearTimeout(wrongTimer);
  wrongTimer = setTimeout(() => setState('wrongShown', false), WRONG_HOLD_MS);
}

function listen(): void {
  if (listening) return;
  // Capture on the window: wrong keys are held back before any app handler.
  window.addEventListener('keydown', onKeyDown, true);
  listening = true;
}

function unlisten(): void {
  if (!listening) return;
  window.removeEventListener('keydown', onKeyDown, true);
  listening = false;
}

/** Starts a session; `all` asks for every lesson, otherwise for those not known yet. */
export async function startPractice(
  options: { all?: boolean } = {}
): Promise<PracticeStart> {
  if (isTouchDevice()) return 'touch';

  stopPractice();
  generation += 1;
  const token = generation;
  const progress = loadProgress();
  setState({ ...emptyState(progress), active: true });
  await resetScreen();
  if (token !== generation) return 'started';

  const lessons = availablePracticeLessons();
  if (lessons.length === 0) {
    setState({ active: false });
    return 'empty';
  }
  const ids = sessionIds(
    lessons.map((lesson) => lesson.id),
    progress,
    options.all ?? false
  );
  listen();
  enterLesson(startSession(ids));
  return 'started';
}

/** The person gave this lesson up: it counts as skipped and the next one comes. */
export function skipLesson(): void {
  const session = state.session;
  if (!state.active || !session || session.phase !== 'asking') return;
  clearTimers();
  const skipped = skip(session);
  const token = generation;
  setState({ session: skipped, wrongShown: false, matched: 0 });
  // `skip` already moved on: show the next lesson from a clean screen.
  detach(
    (async () => {
      if (skipped.phase !== 'finished') await resetScreen();
      if (token !== generation || !state.active) return;
      enterLesson(skipped);
      if (skipped.phase === 'finished') await resetScreen();
    })(),
    'the keyboard practice'
  );
}

/** Shows or hides the answer on request. */
export function toggleHint(): void {
  setState('hintRequested', (requested) => !requested);
}

/** Ends the practice (a finished one included) and leaves the screen tidy. */
export function stopPractice(): void {
  const wasActive = state.active;
  generation += 1;
  clearTimers();
  unlisten();
  matcher = createSequenceMatcher([]);
  setState({ ...emptyState(state.progress), progress: state.progress });
  if (wasActive) detach(resetScreen(), 'the keyboard practice');
}

/** The practice again, over every lesson. */
export function restartPractice(): Promise<PracticeStart> {
  return startPractice({ all: true });
}

/** Forgets the lessons known by heart (the test hook and the panel's reset). */
export function forgetProgress(): void {
  saveProgress(EMPTY_PROGRESS);
  setState('progress', EMPTY_PROGRESS);
}

/** The item being asked for, for the bar. */
export function currentSessionItem(): SessionItem | undefined {
  return state.session ? currentItem(state.session) : undefined;
}
