import { cn } from '@ui';
import { type JSX, Show } from 'solid-js';

/**
 * A studio section's page: the scrolling column with its title, one-line
 * description and page actions, laid out like a settings page.
 */
export function StudioPage(props: {
  title: string;
  description?: string;
  actions?: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <div
      data-studio-page
      class="@container/studio h-full min-h-0 overflow-y-auto bg-panel [overflow-anchor:none]"
    >
      <div class="mx-auto flex w-full max-w-[1100px] flex-col gap-8 px-8 pt-6 pb-24 @max-[560px]/studio:px-4 touch:pt-[calc(var(--mobile-content-inset-top,0px)+1.5rem)] touch:pb-[calc(var(--mobile-content-inset-bottom,0px)+3rem)]">
        <header class="flex flex-wrap items-start justify-between gap-4">
          <div class="flex min-w-0 grow basis-64 flex-col gap-1.5">
            <h1 class="text-[26px]/tight font-medium tracking-[-0.025em] text-ink">
              {props.title}
            </h1>
            <Show when={props.description}>
              <p class="max-w-2xl text-sm leading-relaxed text-ink-muted">
                {props.description}
              </p>
            </Show>
          </div>
          <Show when={props.actions}>
            <div class="flex max-w-full shrink-0 flex-wrap items-center gap-2 pt-1">
              {props.actions}
            </div>
          </Show>
        </header>
        {props.children}
      </div>
    </div>
  );
}

/** A titled group on a studio page; the region is named by its title. */
export function StudioSection(props: {
  title: string;
  description?: string;
  actions?: JSX.Element;
  children?: JSX.Element;
  class?: string;
}) {
  return (
    <section
      aria-label={props.title}
      class={cn('flex flex-col gap-3', props.class)}
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex min-w-0 grow basis-64 flex-col gap-1">
          <h2 class="text-base font-medium text-ink">{props.title}</h2>
          <Show when={props.description}>
            <p class="max-w-2xl text-sm leading-relaxed text-ink-muted">
              {props.description}
            </p>
          </Show>
        </div>
        <Show when={props.actions}>
          <div class="flex max-w-full shrink-0 flex-wrap items-center gap-2">
            {props.actions}
          </div>
        </Show>
      </div>
      {props.children}
    </section>
  );
}

/** A notice above a section's controls (read-only Original, edited preset). */
export function StudioNotice(props: {
  children: JSX.Element;
  action?: JSX.Element;
}) {
  return (
    <div
      role="note"
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge-muted bg-inset px-4 py-3 text-sm text-ink-muted"
    >
      <span class="min-w-0 grow basis-64">{props.children}</span>
      <Show when={props.action}>{props.action}</Show>
    </div>
  );
}
