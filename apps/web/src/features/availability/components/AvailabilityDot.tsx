import { cn } from '@ui';
import type { AvailabilityKind } from '../core/status';
import { toneOf } from '../core/status';

const FILL: Record<ReturnType<typeof toneOf>, string> = {
  success: 'bg-success',
  accent: 'bg-accent',
  warning: 'bg-warning',
  failure: 'bg-failure',
};

/**
 * One small mark for a person's availability. It is a dot, not a pill: it
 * sits beside a name in a sidebar row, where there is room for a mark and
 * not for a word, and the word is in its accessible name instead.
 */
export function AvailabilityDot(props: {
  kind: AvailabilityKind;
  /** The spoken label, e.g. "In focus · until 15:30". */
  label: string;
  class?: string;
}) {
  return (
    <span
      data-availability={props.kind}
      aria-label={props.label}
      role="img"
      class={cn(
        'inline-block size-2 shrink-0 rounded-full',
        FILL[toneOf(props.kind)],
        props.class
      )}
    />
  );
}
