/**
 * Small builders the records scenes (form, database, mail composer, channel)
 * share, so a scene reads as what the agents do and not as step plumbing.
 * Pure data: nothing here touches a page. Texts are `LiveText`, content in the
 * world's language; the ops each adapter takes are written next to the adapter
 * (`adapters/*.ts`).
 */
import type { EditOp, LiveText, PlanStep, TypingPace } from '../../types';

/** A text in both languages. */
export function text(de: string, en: string): LiveText {
  return { de, en };
}

/** What the chip says the agent is doing. */
export function status(de: string, en: string): PlanStep {
  return { kind: 'status', text: text(de, en) };
}

export function pause(ms: number): PlanStep {
  return { kind: 'wait', ms };
}

/** An atomic edit of the adapter's kind. */
export function op(
  kind: string,
  fields: Record<string, unknown> = {}
): PlanStep {
  return { kind: 'op', op: { kind, ...fields } as EditOp };
}

/** Types into `target` at human cadence. `exact` types without slips (addresses, data). */
export function typed(
  target: string,
  words: LiveText,
  options: { pace?: TypingPace; exact?: boolean } = {}
): PlanStep {
  return {
    kind: 'type',
    target,
    text: words,
    ...(options.pace ? { pace: options.pace } : {}),
    ...(options.exact ? { slips: false } : {}),
  };
}

/** Every step of a timeline that is an `op`, with its op. */
export function opsOf(steps: readonly PlanStep[]): EditOp[] {
  return steps.flatMap((step) => (step.kind === 'op' ? [step.op] : []));
}

/** Every `type` step of a timeline. */
export function typedStepsOf(
  steps: readonly PlanStep[]
): Extract<PlanStep, { kind: 'type' }>[] {
  return steps.flatMap((step) => (step.kind === 'type' ? [step] : []));
}
