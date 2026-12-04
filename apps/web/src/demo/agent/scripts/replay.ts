/**
 * What a chapter does when it is played again and an earlier run has left
 * the item it creates (an event, a message, a routine, a task): it creates
 * nothing twice. It looks first, the way a visitor would see the item on
 * the page, says in the bubble that the item is there from an earlier run,
 * and shows it. Resetting the demo brings the creating back.
 */
import { type AgentStep, type CallContext, call } from '../core/script';

/** The steps, left out while `condition` says no; their own conditions still hold. */
export function onlyWhen(
  steps: AgentStep[],
  condition: (screen: CallContext) => boolean
): AgentStep[] {
  return steps.map((step) => ({
    ...step,
    when: (screen: CallContext) =>
      condition(screen) && (step.when?.(screen) ?? true),
  }));
}

export type Replay = {
  /**
   * Looks whether an earlier run left the item. It goes before the steps
   * that create it, in the same scene: a scene that is started again (the
   * visitor stepped back, or resumed after taking over) looks again and
   * does not create a second one.
   */
  look: AgentStep;
  /** These steps play when nothing was found: the item is created. */
  first: (steps: AgentStep[]) => AgentStep[];
  /** These steps play when the item was found: it is shown, not created. */
  again: (steps: AgentStep[]) => AgentStep[];
};

/**
 * One item of a chapter. `exists` reads the loaded world or the page; what
 * it found holds for the rest of the run, also in later scenes.
 */
export function replayOf(exists: (screen: CallContext) => boolean): Replay {
  let found = false;
  return {
    look: call(
      (screen) => {
        found = exists(screen);
      },
      { label: 'look for what an earlier run left' }
    ),
    first: (steps) => onlyWhen(steps, () => !found),
    again: (steps) => onlyWhen(steps, () => found),
  };
}
