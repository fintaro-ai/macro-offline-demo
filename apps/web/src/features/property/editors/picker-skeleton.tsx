import { ListSkeleton } from '@app/components/view-shell/ListSkeleton';
import { For } from 'solid-js';

const ROW_WIDTHS = ['w-28', 'w-20', 'w-32', 'w-24', 'w-16'] as const;

/** A picker's rows while they load: one name bar per row. */
export function PickerRowsSkeleton(props: { label: string; count?: number }) {
  return (
    <ListSkeleton.Root label={props.label} class="flex flex-col p-1">
      <For each={ROW_WIDTHS.slice(0, props.count ?? 5)}>
        {(width) => (
          <ListSkeleton.Row class="h-8 items-center gap-2 px-2">
            <ListSkeleton.Bar class={width} />
          </ListSkeleton.Row>
        )}
      </For>
    </ListSkeleton.Root>
  );
}
