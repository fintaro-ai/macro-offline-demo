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
import { GO_TO_COMMAND_SCOPE } from '@app/constants/hotkeys';
import { activeScope, clearPressedKeys } from '@core/hotkey/state';
import { activateClosestDOMScope } from '@core/hotkey/utils';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { createStore } from 'solid-js/store';
import { isAgentKey } from '../../agent-keys';
import { detach } from '../../runtime/timing';
import { createSequenceMatcher, hotkeyOf, layoutAlias } from './matcher';
import { isMacPlatform, pressHotkey } from './press';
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
 * Where a lesson starts when the home view would hide its result: "go home"
 * from the home view changes nothing on screen.
 */
const START_ROUTES: Readonly<Record<string, string>> = { 'go-home': '/tasks' };

/** The route the lesson asked for next starts from. */
export function startRouteOf(session: Session | undefined): string {
  const item = session ? currentItem(session) : undefined;
  return (item && START_ROUTES[item.id]) ?? '/home';
}

/**
 * The screen every lesson starts from (`screen.ts`). No press counts while it
 * is being tidied.
 */
export async function resetScreen(route?: string): Promise<void> {
  setState('settling', true);
  try {
    await tidyScreen(route);
  } finally {
    setState('settling', false);
  }
}

/** Whether an untrusted-or-agent key must be left to the app, not read as a press. */
function isOwnKey(event: KeyboardEvent): boolean {
  return !event.isTrusted || isAgentKey(event);
}

/**
 * Keys meant for the practice's or the agent's own UI: Tab, Enter and Space
 * on the bar, and anything typed into a field of the agent (a request).
 */
function isOwnUiKey(event: KeyboardEvent): boolean {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !isOwnUi(target)) return false;
  if (target.isContentEditable || target.matches('input, textarea, select'))
    return true;
  return ['Tab', 'Enter', ' '].includes(event.key);
}

/**
 * Takes the app out of the "go to" scope its leader key ("g") opened, the
 * way the app leaves it itself (`go-to-leader.ts`). The practice holds a
 * wrong second key back, so the app would otherwise wait there for two
 * seconds and read the next try's "g" as the end of the first.
 */
function leaveLeaderScope(): void {
  if (activeScope() !== GO_TO_COMMAND_SCOPE) return;
  clearPressedKeys();
  activateClosestDOMScope();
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
  // The summary asks for nothing: the person's keys reach the app again.
  unlisten();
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
  if (next.phase !== 'finished') await resetScreen(startRouteOf(next));
  if (token !== generation || !state.active) return;
  enterLesson(next);
  if (next.phase === 'finished') await resetScreen();
}

/** What one key press asks of the practice; exported for the tests. */
export function handlePracticeKey(event: KeyboardEvent): void {
  if (!state.active || !state.session || isOwnKey(event)) return;
  if (event.repeat || isOwnUiKey(event)) return;
  // The summary asks for nothing.
  if (state.session.phase === 'finished') return;
  if (state.settling) {
    holdBack(event);
    return;
  }

  const mac = isMacPlatform();
  const typed = hotkeyOf(event, mac);
  // A modifier on its own is no answer, and the app has nothing to do with it.
  if (typed === undefined) return;

  // Escape closes what is open, as in the app; it is no answer and no mistake.
  if (typed === 'escape') {
    matcher.reset();
    setState('matched', 0);
    return;
  }

  const session = state.session;
  if (session.phase !== 'asking') {
    // The result of a right press is showing; keep the page as it is.
    holdBack(event);
    return;
  }

  // A layout that needs Shift for a key's character (`/` is Shift+7 on a
  // German keyboard) typed that key: the Shift is the layout's, not the
  // person's. The app would read it with the Shift (`shift+/`, which it
  // leaves alone unless the key is a real `?`), so a right one is replayed.
  const alias = layoutAlias(event, mac);
  const hotkey = alias ?? typed;

  const before = matcher.matched();
  const feed = matcher.feed(hotkey, event.timeStamp);
  setState('matched', matcher.matched());
  // A sequence broken off half-way: the app leaves its leader scope too, so
  // a new first key starts it over there as well.
  if (before > 0 && (feed === 'wrong' || matcher.matched() === 1)) {
    leaveLeaderScope();
  }

  if (feed !== 'wrong' && alias !== undefined) {
    // The app gets the key that was asked for, as the agent presses keys.
    holdBack(event);
    pressHotkey(hotkey);
  }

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
  // Named as the key cap reads: `/` on a German keyboard, not `?`.
  const wrong = markWrong(session, hotkey);
  setState({ session: wrong, wrongShown: true, matched: 0 });
  clearTimeout(wrongTimer);
  wrongTimer = setTimeout(() => setState('wrongShown', false), WRONG_HOLD_MS);
}

function listen(): void {
  if (listening) return;
  // Capture on the window: wrong keys are held back before any app handler.
  window.addEventListener('keydown', handlePracticeKey, true);
  listening = true;
}

function unlisten(): void {
  if (!listening) return;
  window.removeEventListener('keydown', handlePracticeKey, true);
  listening = false;
}

/** Starts a session; `all` asks for every lesson, otherwise for those not known yet. */
export async function startPractice(
  options: { all?: boolean } = {}
): Promise<PracticeStart> {
  if (isTouchDevice()) return 'touch';

  // The screen is tidied below; a practice running is only ended.
  halt();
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
  const session = startSession(ids);
  const route = startRouteOf(session);
  if (route !== '/home') {
    await resetScreen(route);
    if (token !== generation) return 'started';
  }
  listen();
  enterLesson(session);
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
      if (skipped.phase !== 'finished')
        await resetScreen(startRouteOf(skipped));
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

/** Ends the practice at once; returns whether one was running. */
function halt(): boolean {
  const wasActive = state.active;
  generation += 1;
  clearTimers();
  unlisten();
  matcher = createSequenceMatcher([]);
  setState({ ...emptyState(state.progress), progress: state.progress });
  return wasActive;
}

/**
 * Ends the practice (a finished one included) and resolves once the screen
 * is tidy, so whatever comes next (an agent run) starts from it.
 */
export async function endPractice(): Promise<void> {
  if (halt()) await resetScreen();
}

/** Ends the practice and leaves the screen tidy (the bar's Stop). */
export function stopPractice(): void {
  detach(endPractice(), 'the keyboard practice');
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
