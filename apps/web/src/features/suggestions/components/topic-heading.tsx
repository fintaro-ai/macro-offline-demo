import { cn } from '@ui';
import { Show } from 'solid-js';
import { Cut } from './cut';

/**
 * A group of rows' heading: its name, then how many of its rows wait, or
 * when there is one, why its topic matters now.
 */
export function TopicHeading(props: {
  id: string;
  name: string;
  reason?: string;
  /** How many of its rows wait on the person, or run; none is not shown. */
  waiting?: number;
  class?: string;
}) {
  return (
    <div
      class={cn('flex min-w-0 items-baseline gap-2.5 px-4 pb-1.5', props.class)}
    >
      <h2
        id={props.id}
        class="max-w-full shrink-0 truncate text-[15px] leading-6 font-semibold"
      >
        {props.name}
      </h2>
      <Show when={props.waiting}>
        {(waiting) => (
          <span
            class="font-medium text-[13px] leading-[18px] text-ink-disabled"
            data-suggestion-waiting
          >
            {waiting()}
          </span>
        )}
      </Show>
      <Show when={props.reason}>
        {(reason) => (
          <Cut>
            <span
              class="truncate text-[13px] leading-[18px] text-ink-placeholder"
              data-topic-reason
            >
              {reason()}
            </span>
          </Cut>
        )}
      </Show>
    </div>
  );
}
