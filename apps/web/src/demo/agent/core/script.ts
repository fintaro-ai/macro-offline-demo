/**
 * What a live-agent script is made of. A chapter builds scenes; a scene is a
 * list of steps the agent performs on the real UI with its own cursor. This
 * module is pure: types and step builders only, so scripts, the runner and
 * their tests need no DOM.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { DemoStore } from '../../store/store';
import { type DemoLocale, isDemoLocale } from '../../store/types';
import type { TypingPace } from '../fx/human';
import type { AgentPersona } from '../persona/persona';
import type { Target, TargetSpec } from './target';

/** What the runner does when a step still fails after its retries. */
export type StepFailure = 'stop' | 'skip';

type StepBase = {
  /** Names the step in the log, in skip notes and in failure messages. */
  label?: string;
  /** How long the step may take; the default depends on its kind. */
  timeoutMs?: number;
  /** Further attempts after the first one failed (default 1). */
  retries?: number;
  /** `skip` shows a note and goes on; `stop` (default) ends the run with a message. */
  onFail?: StepFailure;
  /** Read when the step is due; false leaves it out (recorded as not needed). */
  when?: (context: CallContext) => boolean;
};

export type NavigateStep = StepBase & { kind: 'navigate'; route: string };

export type WaitForStep = StepBase & {
  kind: 'waitFor';
  /** Resolves once this target shows. */
  target?: Target;
  /** Resolves once this target is gone. */
  gone?: Target;
  /** Resolves once the hash route matches. */
  route?: string | RegExp;
  /** Resolves once the demo backend has been quiet. */
  idle?: boolean;
};

/**
 * A step that acts on an element may explain itself: a small bubble beside
 * the element says in one short line what the agent does there and why
 * ("Copy the link to share it in the chat"). The agent waits for it to be
 * read before it presses or types, at the run's speed (`fx/callout.tsx`).
 */
type Explained = {
  /** Already in the interface language (`context.t(...)`). */
  callout?: string;
};

export type MoveToStep = StepBase &
  Explained & { kind: 'moveTo'; target: Target };

export type ClickStep = StepBase &
  Explained & { kind: 'click'; target: Target };

export type TypeStep = StepBase &
  Explained & {
    kind: 'type';
    text: string | (() => string);
    /** Clicked first to focus it; without it the focused element is typed into. */
    target?: Target;
    /** Empties the field first: a draft or an earlier run may have filled it. */
    clear?: boolean;
    /**
     * `calm` types slower than the usual pace, with more pauses and no wrong
     * key, for a walkthrough the visitor reads along with; `quick` types a word
     * that opens a menu in one go; `swift` is for a show, where nobody waits
     * for the last word (`fx/human.ts`). All paces follow the run's speed.
     */
    pace?: TypingPace;
  };

export type PressStep = StepBase &
  Explained & {
    kind: 'press';
    /** A `KeyboardEvent.key`, with modifiers as in `Shift+Enter`. */
    key: string;
    target?: Target;
  };

export type SayStep = StepBase & {
  kind: 'say';
  /** Already in the interface language (`context.t(...)`). */
  text: string;
  /** How long the bubble stays before the next step; default by text length. */
  holdMs?: number;
};

export type PauseStep = StepBase & { kind: 'pause'; ms: number };

export type AssertStep = StepBase & {
  kind: 'assert';
  /** Must be shown. */
  target?: Target;
  /** Must not be shown. */
  absent?: Target;
  /** Must return true; a string is the failure detail. */
  check?: (context: CallContext) => boolean | string;
  /** Says what was expected when the assertion fails. */
  message: string;
};

export type CallStep = StepBase & {
  kind: 'call';
  /** Reads state or performs steps chosen at run time. */
  run: (context: CallContext) => void | Promise<void>;
};

export type AgentStep =
  | NavigateStep
  | WaitForStep
  | MoveToStep
  | ClickStep
  | TypeStep
  | PressStep
  | SayStep
  | PauseStep
  | AssertStep
  | CallStep;

export type StepKind = AgentStep['kind'];

/**
 * A part of a chapter the controls step through. A scene starts from a state
 * it reaches itself (a navigation, closed dialogs) and can be run again:
 * "previous" and a resume after the visitor took over restart it.
 */
export type AgentScene = {
  id: string;
  /** Shown in the controls, in the interface language. */
  title: string;
  steps: AgentStep[];
  /** Set by the tour: the chapter the scene belongs to. */
  chapterId?: string;
  chapterTitle?: string;
};

export type AgentScript = {
  id: string;
  title: string;
  scenes: AgentScene[];
  /** Runs once the scenes are over, however they ended; the run waits for it. */
  after?: () => void | Promise<void>;
};

/** What a chapter or command reads while it builds its scenes. */
export type ScriptContext = {
  locale: DemoLocale;
  /** A phone or tablet layout: the dock instead of the rail, sheets instead of popovers. */
  touch: boolean;
  /**
   * The interface language (`fr`, `ja`, …): captions, cards and the UI's
   * labels are in it, through `t`. The world (`locale`) is German or English.
   */
  language: string;
  /** The app's translator, for narration and for the UI's own labels. */
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  /**
   * A translated message the agent types as demo content (a mail, a post):
   * in the world's language, so French captions go with English data.
   */
  worldT: (
    key: TranslationKey,
    params?: Record<string, string | number>
  ) => string;
  /** Demo content in the world's language, like the seeds' `ctx.text`. */
  text: (choice: { de: string; en: string }) => string;
  /** The loaded world, for reading names and ids only. */
  store: DemoStore;
  /** The Branding Studio's kits and the one applied right now. */
  brands: BrandsSnapshot;
  now: () => Date;
  /** Who the agent is (name, avatar, tone); Fintaro unless a brand brings its own. */
  persona?: AgentPersona;
};

export type BrandChoice = {
  id: string;
  name: string;
  /** One of the kits the start dialog offers (the proposals and the original). */
  featured: boolean;
};

export type BrandsSnapshot = { activeId: string; kits: readonly BrandChoice[] };

/** What `when`, `assert.check` and `call.run` get while the script runs. */
export type CallContext = ScriptContext & {
  /** The element a target resolves to right now, if it is shown. */
  find: (target: TargetSpec) => Element | undefined;
  /** Performs another step now, e.g. one chosen by what is on screen. */
  perform: (step: AgentStep) => Promise<void>;
  /** The hash route on screen, e.g. `/tasks`. */
  route: () => string;
  /**
   * Runs `frame` with 0 to 1 for `ms` of script time, once per painted
   * frame: held while paused, faster at a higher speed, at its end at once
   * while skipping ahead. Without `frame` it only waits.
   */
  animate: (ms: number, frame?: (p: number) => void) => Promise<void>;
  /** The mark around what the cursor pointed at goes: the page moves away. */
  unmark: () => void;
};

/** A chapter of the autopilot tour. */
export type AgentChapter = {
  id: string;
  titleKey: TranslationKey;
  summaryKey: TranslationKey;
  /** False hides the chapter on touch layouts, where it cannot work. */
  touch: boolean;
  /** What requests call the chapter beside its title (see `Choice.names`). */
  names?: readonly string[];
  /**
   * False keeps the chapter out of the whole tour: it is played on its own,
   * when it is chosen or asked for (a second pass over areas the tour shows).
   */
  inTour?: boolean;
  /** The world pack the chapter tells of (`../../seed/world`); none: any. */
  world?: string;
  /** It opens and closes itself: no chapter card before and after it. */
  ownCards?: boolean;
  build: (context: ScriptContext) => AgentScene[];
  /** Runs once it was played, however it ended. */
  after?: (context: ScriptContext) => void | Promise<void>;
  /** The chapter as a tutorial, to see and then to do (`../show/practice`). */
  lesson?: (
    context: ScriptContext
  ) => Pick<AgentScript, 'scenes' | 'after'> | undefined;
};

type Options<Step extends AgentStep> = Omit<Step, 'kind'>;

export const navigate = (
  route: string,
  options: Partial<Options<NavigateStep>> = {}
): NavigateStep => ({ kind: 'navigate', route, ...options });

export const waitFor = (options: Options<WaitForStep>): WaitForStep => ({
  kind: 'waitFor',
  ...options,
});

export const moveTo = (
  target: Target,
  options: Partial<Options<MoveToStep>> = {}
): MoveToStep => ({ kind: 'moveTo', target, ...options });

export const click = (
  target: Target,
  options: Partial<Options<ClickStep>> = {}
): ClickStep => ({ kind: 'click', target, ...options });

export const type = (
  text: string | (() => string),
  options: Partial<Options<TypeStep>> = {}
): TypeStep => ({ kind: 'type', text, ...options });

export const press = (
  key: string,
  options: Partial<Options<PressStep>> = {}
): PressStep => ({ kind: 'press', key, ...options });

export const say = (
  text: string,
  options: Partial<Options<SayStep>> = {}
): SayStep => ({ kind: 'say', text, ...options });

export const pause = (ms: number): PauseStep => ({ kind: 'pause', ms });

export const assert = (options: Options<AssertStep>): AssertStep => ({
  kind: 'assert',
  ...options,
});

export const call = (
  run: CallStep['run'],
  options: Partial<Options<CallStep>> = {}
): CallStep => ({ kind: 'call', run, ...options });

/**
 * The steps with every `type` among them at the calm pace. Steps a `call`
 * performs at run time keep their own pace.
 */
export function calmly(steps: readonly AgentStep[]): AgentStep[] {
  return steps.map((step) =>
    step.kind === 'type' ? { ...step, pace: 'calm' } : step
  );
}

/** The steps that act on an element and can carry a callout. */
export type ExplainableStep = MoveToStep | ClickStep | TypeStep | PressStep;

export function isExplainable(step: AgentStep): step is ExplainableStep {
  return (
    step.kind === 'moveTo' ||
    step.kind === 'click' ||
    step.kind === 'type' ||
    step.kind === 'press'
  );
}

/**
 * The steps with a callout on the first explainable step of each label in
 * `callouts`, for steps a shared builder made: `{ send: t('…') }` explains
 * the step labelled `send`. A label no step has changes nothing.
 */
export function explainSteps(
  steps: readonly AgentStep[],
  callouts: Readonly<Record<string, string>>
): AgentStep[] {
  const left = new Map(Object.entries(callouts));
  return steps.map((step) => {
    const text = step.label === undefined ? undefined : left.get(step.label);
    if (text === undefined || !isExplainable(step)) return step;
    left.delete(step.label ?? '');
    return { ...step, callout: text };
  });
}

export const scene = (
  id: string,
  title: string,
  steps: AgentStep[]
): AgentScene => ({ id, title, steps });

/**
 * The language of the persona's own lines (a kit writes them in German and
 * English): the interface language when it is one of those, else none, and
 * the translated default line is said instead.
 */
export function personaLocale(context: ScriptContext): DemoLocale | undefined {
  return isDemoLocale(context.language) ? context.language : undefined;
}
