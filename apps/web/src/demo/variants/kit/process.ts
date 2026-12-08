/**
 * A business process a UI kit's assistant offers: steps through Macro's
 * modules (one customer's way from a booking to a signed contract), each
 * opening its module, as a window or a tab, at the step's route in the live
 * frame. Kit-agnostic and pure: the kit lists its steps and draws them, and
 * keeps the progress here.
 *
 * - **Progress.** The step opened last is in progress; a step is done once
 *   the next one starts (or the play-through ends), so the assistant's card
 *   reads as a checklist that ticks off as the person goes.
 * - **Play-through.** `processPlay` lays the whole process out step by
 *   step: the second step opens beside the first (halves, on a window
 *   desktop), then each further step comes forward in turn.
 */
import type { TranslationKey } from '@app/lib/i18n';

export type KitProcessStep<Icon extends string = string> = {
  id: string;
  /** The Macro module (its nav id) whose window or tab the step opens. */
  module: string;
  /** The Macro route it opens there. */
  route: string;
  icon: Icon;
  labelKey: TranslationKey;
  hintKey: TranslationKey;
  /** Words that find it in the palette, in German and English. */
  keywords: readonly string[];
};

/** How far the person has come: the step in progress and those done. */
export type ProcessProgress = {
  current?: string;
  done: readonly string[];
};

export const NO_PROGRESS: ProcessProgress = { done: [] };

export type ProcessStepState = 'done' | 'current' | 'todo';

/** The steps whose screens this demo shows (a hidden part drops its step). */
export function shownSteps<Step extends KitProcessStep>(
  steps: readonly Step[],
  routeShown: (route: string) => boolean
): Step[] {
  return steps.filter((step) => routeShown(step.route));
}

/** Step `id` starts: the one in progress before it is done. */
export function startStep(
  progress: ProcessProgress,
  id: string
): ProcessProgress {
  if (progress.current === id) return progress;
  const finished = progress.current;
  const done = progress.done.filter((each) => each !== id);
  return {
    current: id,
    done:
      finished && !done.includes(finished) ? [...done, finished] : [...done],
  };
}

/** The step in progress is done too (the play-through ended). */
export function finishProcess(progress: ProcessProgress): ProcessProgress {
  const finished = progress.current;
  if (!finished) return progress;
  return {
    done: progress.done.includes(finished)
      ? progress.done
      : [...progress.done, finished],
  };
}

export function stepState(
  progress: ProcessProgress,
  id: string
): ProcessStepState {
  if (progress.current === id) return 'current';
  return progress.done.includes(id) ? 'done' : 'todo';
}

/** One move of the play-through. */
export type ProcessMove<Step extends KitProcessStep = KitProcessStep> = {
  step: Step;
  /** The module whose window the step opens beside (left half, then right). */
  beside?: string;
};

/** How long each move of the play-through stays before the next. */
export const PROCESS_PLAY_MS = 2600;

/**
 * The whole process laid out: the first step, the second beside it, then
 * each further step on its own.
 */
export function processPlay<Step extends KitProcessStep>(
  steps: readonly Step[]
): ProcessMove<Step>[] {
  return steps.map((step, index) => {
    const first = steps[0];
    return index === 1 && first && first.module !== step.module
      ? { step, beside: first.module }
      : { step };
  });
}
