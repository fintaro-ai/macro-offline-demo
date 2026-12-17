import { cn } from '@ui';
import type { AvailabilityKind } from '../core/status';
import { toneOf } from '../core/status';

const FILL: Record<ReturnType<typeof toneOf>, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  failure: 'bg-failure',
  muted: 'bg-ink-extra-muted',
};

/**
 * One small mark for a person's availability. It is a dot, not a pill: it
 * rides the corner of that person's avatar, where there is room for a mark
 * and not for a word, and the word is in its accessible name instead.
 *
 * The ring cuts the dot out of the avatar in the colour of the row behind
 * it, which the row names in `--availability-ring` (as the notifications
 * inbox does with `--inbox-row-surface`); on its own it falls back to the
 * panel.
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
        'inline-block size-2 shrink-0 rounded-full ring-2',
        'ring-[var(--availability-ring,var(--color-panel))]',
        FILL[toneOf(props.kind)],
        props.class
      )}
    />
  );
}
