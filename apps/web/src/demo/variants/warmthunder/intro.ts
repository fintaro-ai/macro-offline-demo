/**
 * Warmthunder's introduction ("Einstieg") and its focus option, as plain
 * functions the shell drives and the tests check.
 *
 * The introduction runs once when the kit opens fresh: the desktop starts
 * calm and empty, then the windows of the current space appear one by one,
 * each with a short caption, and a last card points at the second space.
 * It changes nothing that is saved: the shell lays out `introView(…)`
 * instead of the space while it runs, so finishing or skipping it leaves
 * the arrangement as it was.
 *
 * Link parameters (before the hash, or in the hash's own query):
 * - `wt-intro=1` runs it now, `wt-intro=0` never on this load;
 * - `wt-reveal=1|0` builds the desktop up step by step, or not;
 * - `wt-focus=1|0` turns the focus blur on or off.
 * `wt-reveal` and `wt-focus` are written into the kit's settings. The
 * demo-wide focus mode (`introFromFocusMode`) applies for the load only,
 * and a `wt-*` parameter wins over it.
 */
import type { DemoFocusMode } from '../../focus/mode';
import type { TargetType } from './layout';
import type { WtSpace } from './state';

export const INTRO_PARAM = 'wt-intro';
export const REVEAL_PARAM = 'wt-reveal';
export const FOCUS_PARAM = 'wt-focus';

export type IntroStep =
  | { kind: 'calm' }
  | { kind: 'window'; id: string }
  | { kind: 'spaces' };

/** How long a step stays before the next one; the last waits for a click. */
export const INTRO_CALM_MS = 2400;
export const INTRO_WINDOW_MS = 3400;

/** The calm desktop, every shown window of the space in order, the spaces. */
export function introSteps(space: WtSpace): IntroStep[] {
  return [
    { kind: 'calm' },
    ...space.windows
      .filter((win) => !win.closed && !win.minimized)
      .map((win): IntroStep => ({ kind: 'window', id: win.id })),
    { kind: 'spaces' },
  ];
}

/** A running introduction: its steps, fixed when it starts, and where it is. */
export type IntroRun = { steps: IntroStep[]; index: number };

export function startIntroRun(space: WtSpace): IntroRun {
  return { steps: introSteps(space), index: 0 };
}

/** The next step, or `undefined` once the last one is done. */
export function advanceIntroRun(run: IntroRun): IntroRun | undefined {
  return run.index + 1 < run.steps.length
    ? { ...run, index: run.index + 1 }
    : undefined;
}

/** Milliseconds until the step moves on by itself; `undefined` waits. */
export function introDelay(step: IntroStep | undefined): number | undefined {
  if (!step || step.kind === 'spaces') return undefined;
  return step.kind === 'calm' ? INTRO_CALM_MS : INTRO_WINDOW_MS;
}

/**
 * The space the shell lays out at step `index`: the windows reached so far
 * (all of them without `reveal`) in focus mode with the step's window in
 * front. On the calm step nothing shows with `reveal`; without it every
 * window waits on the stage. The last step is the space itself.
 */
export function introView(
  space: WtSpace,
  steps: readonly IntroStep[],
  index: number,
  reveal: boolean
): WtSpace {
  const step = steps[index];
  if (!step || step.kind === 'spaces') return space;
  const reached = new Set(
    steps
      .slice(0, index + 1)
      .flatMap((entry) => (entry.kind === 'window' ? [entry.id] : []))
  );
  return {
    ...space,
    mode: 'stage',
    view: 'normal',
    desktop: step.kind === 'calm' && !reveal,
    active: step.kind === 'window' ? step.id : space.active,
    windows: space.windows.map((win) =>
      reveal && !reached.has(win.id) ? { ...win, closed: true } : win
    ),
  };
}

export type IntroLink = {
  intro?: boolean;
  reveal?: boolean;
  focusBlur?: boolean;
};

function flag(value: string | null): boolean | undefined {
  if (value === null) return undefined;
  if (['0', 'false', 'off', 'no'].includes(value.toLowerCase())) return false;
  return true;
}

/**
 * What the demo-wide focus mode (`?demo-focus`, stored by `demo/focus`)
 * asks of the kit for this load: focus and stage turn the blur on, reveal
 * builds the desktop up step by step. Classic and quiet ask nothing, so the
 * kit's own settings apply. Nothing of this is saved into the kit.
 */
export function introFromFocusMode(mode: DemoFocusMode): IntroLink {
  if (mode === 'focus' || mode === 'stage') return { focusBlur: true };
  if (mode === 'reveal') return { reveal: true };
  return {};
}

/** What the link asks for, from the search and the hash's query. */
export function readIntroLink(search: string, hash = ''): IntroLink {
  const params = new URLSearchParams(search);
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?')) : '';
  for (const [key, value] of new URLSearchParams(hashQuery)) {
    if (!params.has(key)) params.set(key, value);
  }
  return {
    intro: flag(params.get(INTRO_PARAM)),
    reveal: flag(params.get(REVEAL_PARAM)),
    focusBlur: flag(params.get(FOCUS_PARAM)),
  };
}

/**
 * Whether the introduction runs as the kit opens: when the link asks, else
 * once per browser. Automated browsers see the kit as it is unless the
 * link asks, so other suites are not held up by it.
 */
export function shouldRunIntro(options: {
  link: IntroLink;
  introSeen: boolean;
  automated: boolean;
}): boolean {
  if (options.link.intro !== undefined) return options.link.intro;
  return !options.introSeen && !options.automated;
}

/**
 * A window steps back (soft blur, dimmed) when focus blur is on and it is
 * shown but not the one in focus: waiting on the stage, or the other
 * windows of duo and free. The overview shows every window alike.
 */
export function frameDepth(
  type: TargetType,
  overview: boolean,
  focusBlur: boolean
): 'back' | undefined {
  if (!focusBlur || overview) return undefined;
  return type === 'stage' || type === 'free' ? 'back' : undefined;
}
