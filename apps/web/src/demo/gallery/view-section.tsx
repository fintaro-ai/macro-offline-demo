/**
 * One section of the overview or the gallery: a heading that folds the
 * section (a disclosure button with the section's card count), the section's
 * hint, and the cards. A folded section renders no cards at all, which keeps
 * a long view light. Its `data-view-section` is what the section chips and the
 * scroll spy (`scroll-spy.ts`) find it by.
 */
import CaretUpIcon from '@icon/system/regular/caret-up.svg';
import { Badge, cn } from '@ui';
import { type JSX, Show } from 'solid-js';

export function ViewSection(props: {
  id: string;
  /** Unique on the page; the heading's id. */
  headingId: string;
  title: string;
  hint: string;
  count: number;
  collapsed: boolean;
  /** The section the viewer is reading (the chips' selection). */
  active?: boolean;
  onToggle: () => void;
  /** The view's own data attributes (specs find sections by them). */
  attrs?: Record<string, string>;
  children: JSX.Element;
}) {
  return (
    <section
      {...props.attrs}
      data-view-section={props.id}
      data-collapsed={props.collapsed ? '' : undefined}
      aria-labelledby={props.headingId}
      class="flex scroll-mt-(--demo-view-bar,6rem) flex-col gap-3"
    >
      <div class="flex flex-col gap-0.5">
        <h3
          id={props.headingId}
          class="border-l-4 border-(--color-brand-accent,var(--color-accent)) pl-2 text-base font-semibold leading-6 text-ink"
        >
          <button
            type="button"
            data-view-section-toggle
            aria-expanded={!props.collapsed}
            class="-mx-1 flex w-full items-center gap-2 rounded-md px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-edge-focus touch:min-h-11 not-touch:hover:bg-hover"
            onClick={() => props.onToggle()}
          >
            <CaretUpIcon
              class={cn(
                'size-3.5 shrink-0 text-ink-muted transition-transform motion-reduce:transition-none',
                !props.collapsed && 'rotate-180'
              )}
            />
            <span class="min-w-0 truncate">{props.title}</span>
            <Badge
              variant="secondary"
              size="xs"
              data-view-section-count=""
              data-active={props.active ? '' : undefined}
              class="data-active:bg-(--color-brand-accent,var(--color-accent)) data-active:text-(--color-brand-on-accent,var(--color-accent-contrast))"
            >
              {props.count}
            </Badge>
          </button>
        </h3>
        <p class="text-sm leading-5 text-ink-muted">{props.hint}</p>
      </div>
      <Show when={!props.collapsed}>{props.children}</Show>
    </section>
  );
}
