/**
 * How long a plan takes in script milliseconds at speed 1, worked out from
 * the plan alone (waits plus the keystrokes the cadence plans for each typed
 * step). The agent team uses it to line one agent's moves up with another's:
 * the task list ticks an item shortly after the agent that wrote it is done.
 * The session seeds each run's typing differently, so a real run drifts by a
 * few percent; the plan keeps a margin for that.
 */
import { createRng, planTyping, scriptMsOf } from '../../cadence';
import { type PlanStep, pickText } from '../../types';

export function nominalDurationMs(
  steps: readonly PlanStep[],
  seed = 'nominal'
): number {
  const rng = createRng(seed);
  let ms = 0;
  for (const step of steps) {
    if (step.kind === 'wait') ms += step.ms;
    else if (step.kind === 'type') {
      ms += scriptMsOf(
        planTyping(pickText(step.text, 'en'), {
          rng,
          pace: step.pace,
          slips: step.slips,
        })
      );
    }
  }
  return ms;
}

/** A group of steps that should begin at `at` script milliseconds after the scene starts. */
export type Timed = { at: number; steps: readonly PlanStep[] };

/**
 * The plan that does each group at its time: a wait is put in front of a group
 * that would start too early, and a group that runs late just starts late.
 */
export function scheduled(
  groups: readonly Timed[],
  startDelayMs = 0
): PlanStep[] {
  const plan: PlanStep[] = [];
  let elapsed = startDelayMs;
  for (const group of groups) {
    if (group.at > elapsed) {
      plan.push({ kind: 'wait', ms: group.at - elapsed });
      elapsed = group.at;
    }
    plan.push(...group.steps);
    elapsed += nominalDurationMs(group.steps);
  }
  return plan;
}

/** The longest a wait is stretched to, so a plan with few waits does not freeze. */
const MAX_STRETCH = 6;

/**
 * The plan with its waits lengthened (never shortened) so that it takes about
 * `targetMs` at speed 1: the typing stays at human cadence and the agent
 * takes more time between its steps, as one does who is reading and checking.
 */
export function stretchWaits(
  steps: readonly PlanStep[],
  targetMs: number,
  seed: string
): PlanStep[] {
  const total = nominalDurationMs(steps, seed);
  const waits = steps.reduce(
    (sum, step) => sum + (step.kind === 'wait' ? step.ms : 0),
    0
  );
  if (waits <= 0 || total >= targetMs) return [...steps];
  const factor = Math.min(MAX_STRETCH, 1 + (targetMs - total) / waits);
  return steps.map((step) =>
    step.kind === 'wait' ? { ...step, ms: Math.round(step.ms * factor) } : step
  );
}
