/**
 * "Jetzt du": the visitor does on the real page what the figure has just
 * shown, with a case of their own. A task ends when its result is there,
 * however it came about; nothing is blocked and nothing is called wrong. A
 * task gone around stays open among the steps, and the end may say so.
 * Help is a ladder the visitor climbs with one button: where it is in words,
 * a ring around it, and the figure doing it (`../ui/coach.tsx`).
 */
import { createStore } from 'solid-js/store';
import { stepTimeoutMs } from '../../core/runner';
import {
  type AgentStep,
  type CallContext,
  call,
  navigate,
} from '../../core/script';
import type { Target } from '../../core/target';
import { controlAround } from '../../lessons/describe';
import { nextFrame, prefersReducedMotion } from '../../runtime/stage';
import { findTargets, resolveLazy } from '../../runtime/targets';
import { finishLine, gesture, mark, showState, startLine } from '../state';
import { untilHeard } from '../steps';
import { isDone, isEarly, type TaskDone } from './done';

/** A line the figure says, with the id its recorded voice goes by. */
export type SpokenLine = { id: string; text: string };

/** Where to look: in words, and what the ring goes around. */
export type TurnHint = {
  where: string;
  at: Target;
  /** Counts only then and stands there unasked: what was done does not help. */
  when?: TaskDone;
  /** From then on the next hint counts. */
  until?: TaskDone;
};

/** One way a task can end well, and what the figure says to it. */
export type TurnEnd = { when: TaskDone; say: SpokenLine };

export type TurnTask = {
  id: string;
  /** A word or two, for the coach's line of steps. */
  name: string;
  ask: SpokenLine;
  /** Brought into view as the turn begins. */
  at?: Target;
  hints: readonly TurnHint[];
  /** How the figure does it; none: only the visitor can (a decision). */
  steps: readonly AgentStep[] | undefined;
  ends: readonly TurnEnd[];
};

/** What the figure says around a task, the same in every case. */
export type TurnWords = {
  helping: SpokenLine;
  offer: SpokenLine;
  ring: SpokenLine;
  elsewhere: SpokenLine;
};

/** How much a visitor was helped, from nothing to the figure doing it. */
export const HELP_LEVELS = ['none', 'words', 'ring', 'shown'] as const;
export type HelpLevel = (typeof HELP_LEVELS)[number];

/** What a task starts with; it fades from task to task, not by the clock. */
export type FirstHelp = Exclude<HelpLevel, 'shown'>;

/** Who has never done a case gets a ring, then words, then only the goal. */
export function firstHelp(casesDone: number, taskAt: number): FirstHelp {
  if (casesDone > 0) return 'none';
  return taskAt === 0 ? 'ring' : 'words';
}

type Phase =
  /** The visitor picks a case on the overview. */
  | 'choosing'
  /** The visitor works. */
  | 'doing'
  /** The figure does this one task. */
  | 'helping'
  /** The result stands until the visitor goes on. */
  | 'done';

export type TurnState = {
  /** The case being practised, from its card to its end. */
  caseId: string | undefined;
  /** Where the visitor can go from here, as scenes of the run. */
  overview: string | undefined;
  again: string | undefined;
  phase: Phase | undefined;
  /** The case's tasks by name, and which one is on. */
  names: readonly string[];
  at: number;
  /** Tasks the visitor went around: they stay open. */
  leftOut: readonly number[];
  ask: SpokenLine | undefined;
  canHelp: boolean;
  /** More than one way of doing it is right. */
  open: boolean;
  hint: TurnHint | undefined;
  /** How much of the hint is on screen. */
  words: boolean;
  ring: boolean;
  /** Counts how often the ring was asked for: it draws attention each time. */
  ringId: number;
  /** What the figure adds beside the task, until the next change. */
  aside: SpokenLine | undefined;
  /** The visitor is on another screen than the example. */
  away: boolean;
  /** Over all of a case's tasks. */
  help: HelpLevel;
  detours: number;
};

/** What the visitor asked for with a button; the running step reads it. */
type Wish = 'hint' | 'help' | 'back' | 'on';

const POLL_MS = 150;
/** A press that leads on is taken up this soon: the page has to move at once. */
const PRESSED_MS = 40;
/** A task is never over by itself. */
const TURN_TIMEOUT_MS = 60 * 60 * 1000;
/** After the figure's own steps the app may still be working. */
const RESULT_TIMEOUT_MS = 30_000;
/** On another screen for this long is no passing glance. */
const AWAY_MS = 3000;
/** Nobody touched anything for this long: reading takes less. */
const STUCK_MS = 25_000;

const none = (): TurnState => ({
  caseId: undefined,
  overview: undefined,
  again: undefined,
  phase: undefined,
  names: [],
  at: 0,
  leftOut: [],
  ask: undefined,
  canHelp: false,
  open: false,
  hint: undefined,
  words: false,
  ring: false,
  ringId: 0,
  aside: undefined,
  away: false,
  help: 'none',
  detours: 0,
});

const [state, setState] = createStore<TurnState>(none());

export const turnState: TurnState = state;

let wish: Wish | undefined;

export function openTurns(
  caseId: string,
  names: readonly string[],
  again: string
): void {
  wish = undefined;
  setState({ ...none(), overview: state.overview, caseId, names, again });
}

/** The page is the figure's again; `overview` is the way back to all cases. */
export function closeTurns(overview?: string): void {
  wish = undefined;
  setState({ ...none(), overview });
}

/** Real input is the visitor's own work now: it does not take the run over. */
export function isPractising(): boolean {
  return state.caseId !== undefined || state.phase !== undefined;
}

/** "Tipp", "Kira macht das", "Zurück zum Beispiel". */
export function askFor(what: Exclude<Wish, 'on'>): void {
  wish = what;
}

/** The run stands still until the visitor goes on. */
function waitsForThem(): boolean {
  return state.phase === 'choosing' || state.phase === 'done';
}

/** Whether "Weiter" leads anywhere: not from a case that begins or is on. */
export function canGoOn(): boolean {
  return !isPractising() || waitsForThem();
}

/** "Weiter"; true while the run waits for the visitor and not for its steps. */
export function goOn(): boolean {
  if (waitsForThem()) {
    // The next card waits for the end of the line: who goes on has heard enough.
    finishLine();
    wish = 'on';
  }
  return isPractising();
}

function takeWish(): Wish | undefined {
  const taken = wish;
  wish = undefined;
  return taken;
}

function helped(help: HelpLevel): void {
  if (HELP_LEVELS.indexOf(help) > HELP_LEVELS.indexOf(state.help)) {
    setState({ help });
  }
}

function sayLine(line: SpokenLine): void {
  startLine(line.id, line.text);
}

/** Said beside the task, which stays on screen. */
function sayAside(line: SpokenLine): void {
  setState({ aside: line });
  sayLine(line);
}

function applies({ when }: TurnHint, screen: CallContext): boolean {
  return !when || isDone(when, screen);
}

/** The first hint that counts and whose place is on screen. */
function hintFrom(hints: readonly TurnHint[], screen: CallContext): number {
  return hints.findIndex(
    (hint) =>
      applies(hint, screen) &&
      !(hint.until && isDone(hint.until, screen)) &&
      screen.find(resolveLazy(hint.at)) !== undefined
  );
}

/** The hint on the card after `before`, which stays until another one counts. */
function nextHint(
  hints: readonly TurnHint[],
  before: number,
  found: number,
  screen: CallContext
): number {
  if (found !== -1) return found;
  const last = hints[before];
  return last && !applies(last, screen) ? firstPlace(hints) : before;
}

/** Where the task begins, as long as nothing went another way. */
function firstPlace(hints: readonly TurnHint[]): number {
  return hints.findIndex(({ when }) => when === undefined);
}

function belongsTo(control: Element, hints: readonly TurnHint[]): boolean {
  return hints
    .flatMap(({ at }) => findTargets(resolveLazy(at)))
    .some((target) => target.contains(control) || control.contains(target));
}

type Watch = { idleMs: () => number; stop: () => void };

/** Follows the visitor's real input: how long none came, and where it went. */
function watchInput(hints: readonly TurnHint[]): Watch {
  const listening = new AbortController();
  let last = performance.now();
  const options = { capture: true, passive: true, signal: listening.signal };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) {
    window.addEventListener(
      type,
      (event) => {
        if (event.isTrusted) last = performance.now();
      },
      options
    );
  }
  window.addEventListener(
    'click',
    (event) => {
      const control = event.isTrusted ? controlAround(event.target) : undefined;
      if (!control || belongsTo(control, hints)) return;
      setState('detours', (count) => count + 1);
    },
    options
  );
  return {
    idleMs: () => performance.now() - last,
    stop: () => listening.abort(),
  };
}

const pathOf = (route: string) => route.split('?')[0];

/** On another screen than the example, where none of the hints leads on. */
function isElsewhere(hint: number, home: string, screen: CallContext): boolean {
  return hint === -1 && pathOf(screen.route()) !== pathOf(home);
}

function isReached({ ends }: TurnTask, screen: CallContext): boolean {
  return ends.some(({ when }) => isDone(when, screen));
}

/**
 * The end reached by the last of these tasks that is done. Without a task
 * before it, an end that says so comes first.
 */
function endOf(
  tasks: readonly TurnTask[],
  screen: CallContext
): TurnEnd | undefined {
  const at = tasks.findLastIndex((task) => isReached(task, screen));
  const ends = tasks[at]?.ends.filter(({ when }) => isDone(when, screen)) ?? [];
  const early =
    state.leftOut.length > 0 ||
    tasks.slice(0, at).some((task) => !isReached(task, screen));
  return ends.find(({ when }) => isEarly(when) === early) ?? ends[0];
}

/** Where the work is, in the middle of the page. */
function show(target: Target | undefined, screen: CallContext): void {
  if (!target) return;
  screen.find(resolveLazy(target))?.scrollIntoView({
    block: 'center',
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
}

/** The figure does the task, from wherever the visitor has got to. */
async function doIt(
  screen: CallContext,
  task: TurnTask,
  words: TurnWords,
  home: string
): Promise<void> {
  const { id, hints, steps } = task;
  const reached = () => isReached(task, screen);
  setState({ phase: 'helping', ring: false, away: false });
  helped('shown');
  gesture('nod');
  sayAside(words.helping);
  try {
    const away = isElsewhere(hintFrom(hints, screen), home, screen);
    const way = [...(away ? [navigate(home)] : []), ...(steps ?? [])];
    for (const step of way) {
      if (reached()) break;
      // The turn itself has all the time in the world: without a limit, a
      // step would look for a button that is not there until the visitor goes.
      const timeoutMs = stepTimeoutMs(step, 1);
      await screen.perform({ ...step, timeoutMs });
    }
    let left = RESULT_TIMEOUT_MS;
    while (left > 0 && !reached()) {
      await screen.animate(POLL_MS);
      left -= POLL_MS;
    }
    await untilHeard(screen);
  } catch (error) {
    // Rejects when the run was stopped or sent elsewhere. Else the page was
    // not as the script knows it: the visitor sees where it is.
    await screen.animate(POLL_MS);
    console.warn('[demo] the figure could not do a task:', id, error);
    setState({ words: true, ring: true });
  } finally {
    setState({ phase: 'doing', aside: undefined });
  }
}

/** One step up the ladder: where it is in words, then the ring around it. */
function climb(words: TurnWords): void {
  if (!state.words) {
    setState({ words: true, aside: undefined });
    helped('words');
    return;
  }
  setState({ ring: true, ringId: state.ringId + 1, aside: undefined });
  helped('ring');
  sayLine(words.ring);
}

/**
 * The visitor's own task. `later` are the case's tasks after it: who has done
 * one of them already need not come back to this one.
 */
export function yourTurn(
  task: TurnTask,
  later: readonly TurnTask[],
  words: TurnWords,
  help: () => FirstHelp
): AgentStep {
  return call(
    async (screen) => {
      const tasks = [task, ...later];
      const { hints } = task;
      const starts = help();
      wish = undefined;
      const home = screen.route();
      const at = Math.max(state.names.length - tasks.length, 0);
      let hintAt = hintFrom(hints, screen);
      if (hintAt === -1) hintAt = firstPlace(hints);
      let offered = false;
      let awayMs = 0;
      setState({
        phase: 'doing',
        at,
        ask: task.ask,
        canHelp: task.steps !== undefined,
        open: task.ends.filter(({ when }) => !isEarly(when)).length > 1,
        hint: hints[hintAt],
        words: starts !== 'none',
        ring: starts === 'ring',
        aside: undefined,
        away: false,
      });
      const watch = watchInput(hints);
      try {
        if (!endOf(tasks, screen)) {
          await untilHeard(screen);
          show(task.at, screen);
          gesture('point');
          sayLine(task.ask);
        }
        while (!endOf(tasks, screen)) {
          const wished = takeWish();
          if (wished === 'help') {
            await doIt(screen, task, words, home);
            continue;
          }
          if (wished === 'hint') climb(words);
          if (wished === 'back') await screen.perform(navigate(home));

          const found = hintFrom(hints, screen);
          const now = nextHint(hints, hintAt, found, screen);
          if (now !== hintAt) {
            hintAt = now;
            setState({ hint: hints[now] });
            if (hints[now]?.when) {
              setState({ aside: undefined });
              gesture('point');
            }
          }

          const was = awayMs;
          awayMs = isElsewhere(found, home, screen) ? awayMs + POLL_MS : 0;
          if (was < AWAY_MS && awayMs >= AWAY_MS) {
            setState({ away: true });
            sayAside(words.elsewhere);
          } else if (awayMs === 0 && state.away) {
            setState({ away: false, aside: undefined });
          }

          const helps = state.ring || state.hint?.when !== undefined;
          if (!offered && !helps && watch.idleMs() > STUCK_MS) {
            offered = true;
            sayAside(words.offer);
          }
          await screen.animate(POLL_MS);
          // `animate` does not wait while the run skips ahead.
          await nextFrame();
        }
        const end = endOf(tasks, screen);
        if (!isReached(task, screen)) {
          setState('leftOut', (tasksBefore) => [...tasksBefore, at]);
        }
        // Whoever has done it needs to hear no more of what to do.
        finishLine();
        setState({
          ring: false,
          words: false,
          away: false,
          aside: undefined,
          ask: end?.say,
        });
      } catch (error) {
        // Sent to another scene: the page is not the visitor's any more.
        setState({ phase: undefined });
        throw error;
      } finally {
        watch.stop();
      }
      if (later.length > 0 && !endOf(later, screen) && state.ask) {
        gesture('nod');
        sayLine(state.ask);
      }
    },
    { label: `your turn: ${task.id}`, timeoutMs: TURN_TIMEOUT_MS, retries: 0 }
  );
}

/** Waits until the visitor goes on; a press may also lead elsewhere. */
async function untilGoOn(screen: CallContext, phase: Phase): Promise<void> {
  wish = undefined;
  setState({ phase, aside: undefined });
  try {
    while (takeWish() !== 'on') {
      await screen.animate(PRESSED_MS);
      await nextFrame();
    }
  } finally {
    setState({ phase: undefined });
  }
}

/** The overview stays until the visitor has chosen. */
export function untilChosen(screen: CallContext): Promise<void> {
  return untilGoOn(screen, 'choosing');
}

/** What came out stands until the visitor goes on. */
export function yourResult(finished: () => void): AgentStep {
  return call(
    async (screen) => {
      finished();
      setState({ at: state.names.length, hint: undefined });
      await untilHeard(screen);
      // Cheers are for the whole way.
      gesture(state.leftOut.length > 0 ? 'nod' : 'cheer');
      mark('tick', showState.act?.id ?? '');
      if (state.ask) sayLine(state.ask);
      await untilGoOn(screen, 'done');
    },
    { label: 'your result', timeoutMs: TURN_TIMEOUT_MS, retries: 0 }
  );
}
