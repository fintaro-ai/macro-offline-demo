/**
 * The entries of one section of the overview (`ui/overview.tsx`) or the
 * gallery page (`gallery-page.tsx`), laid out as the view's size says
 * (`thumbLayout`): a grid of cards, or the list, plain rows with separators
 * in the look of Macro's lists (`Item` rows). A row shows a small thumbnail,
 * the title with its marks, a one-line hint and the same actions, with the
 * same keyboard order, as the entry's card.
 */
import { cn, Item, Tooltip } from '@ui';
import { type JSX, Show } from 'solid-js';
import type { ThumbLayout } from './view-state';

export function ViewGrid(props: {
  layout: ThumbLayout;
  /** The view's own data attributes (specs find the grid by them). */
  attrs?: Record<string, string>;
  children: JSX.Element;
}) {
  return (
    <div
      {...props.attrs}
      role={props.layout.list ? 'list' : undefined}
      class={cn('grid', !props.layout.list && 'gap-4')}
      style={{ 'grid-template-columns': props.layout.columns }}
    >
      {props.children}
    </div>
  );
}

/** The hint on one line; hovering it shows all of it when it is cut short. */
function RowHint(props: { hint: string }) {
  let hint: HTMLDivElement | undefined;
  return (
    <Tooltip.Root measureTarget={() => hint}>
      <Tooltip.Trigger as="div" class="min-w-0">
        <Item.Description
          ref={(element) => {
            hint = element;
          }}
          class="truncate"
        >
          {props.hint}
        </Item.Description>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content>
          <span class="text-xs">{props.hint}</span>
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/**
 * One entry of the list, its separator a bottom edge of its own: `Item`
 * renders inside a `display: contents` layer, so a `divide-y` on the list
 * would draw nothing. The row itself is no click target: its actions are
 * the card's buttons and links. Where the actions do not fit beside the text
 * (a phone, a narrow dock), they wrap under it, aligned to the right.
 */
export function ViewListRow(props: {
  /** The entry's data attributes, the same its card carries. */
  attrs?: Record<string, string | undefined>;
  /** The entry is what the screen shows (the overview's applied look). */
  current?: boolean;
  thumbnail: JSX.Element;
  /** The title and its marks. */
  title: JSX.Element;
  /** One line under the title; none leaves the title alone. */
  hint?: string;
  actions: JSX.Element;
}) {
  return (
    <Item
      {...props.attrs}
      role="listitem"
      size="sm"
      aria-current={props.current ? 'true' : undefined}
      class="flex-wrap rounded-none border-b-edge-muted not-touch:hover:bg-hover"
    >
      {props.thumbnail}
      <Item.Content class="basis-48 gap-0.5">
        <Item.Title>{props.title}</Item.Title>
        <Show when={props.hint}>{(hint) => <RowHint hint={hint()} />}</Show>
      </Item.Content>
      <Item.Actions class="ml-auto flex-wrap justify-end">
        {props.actions}
      </Item.Actions>
    </Item>
  );
}
