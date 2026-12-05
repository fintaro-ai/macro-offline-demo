// The caption bar: what the agent is saying, in large type, with the
// chapter's steps as a rail of dots above it and a chip that recaps what
// just happened. When the run is over it sums up what was shown. It takes no
// pointer events: the controls stay in `ui/controls.tsx`.
import { t } from '@app/lib/i18n';
import CheckIcon from '@icon/system/regular/check.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import { cn } from '@ui';
import { For, type JSX, Show } from 'solid-js';
import type { Recap } from './cues';
import type { CaptionSide } from './geometry';
import type { RunSummary } from './summary';

export type RailStep = { id: string; title: string };

/** The chapter's steps: done, the one playing with its progress, to come. */
function Rail(props: {
  steps: readonly RailStep[];
  current: number;
  progress: number;
}) {
  const fill = (index: number) => {
    if (index < props.current) return 1;
    return index === props.current ? props.progress : 0;
  };

  return (
    <ol data-demo-fx-rail class="flex items-center gap-1.5">
      <For each={props.steps}>
        {(_step, index) => (
          <li class="flex min-w-0 flex-1 items-center gap-1.5">
            <span class="relative flex size-2.5 shrink-0">
              <Show when={index() === props.current}>
                <span class="demo-fx-rail-now absolute inset-0 rounded-full bg-accent" />
              </Show>
              <span
                class={cn(
                  'relative size-2.5 rounded-full',
                  index() <= props.current ? 'bg-accent' : 'bg-edge'
                )}
              />
            </span>
            <span class="h-0.5 min-w-0 flex-1 overflow-hidden rounded-full bg-edge">
              <span
                class="demo-fx-rail-fill block h-full bg-accent"
                style={{ transform: `scaleX(${fill(index())})` }}
              />
            </span>
          </li>
        )}
      </For>
    </ol>
  );
}

function RecapChip(props: { recap: Recap | undefined; side: CaptionSide }) {
  const newest = () => (props.recap ? [props.recap] : []);

  return (
    <For each={newest()}>
      {(recap) => (
        <div
          data-demo-fx-recap
          class={cn(
            'absolute inset-x-0 flex justify-center',
            props.side === 'bottom' ? 'bottom-full pb-2' : 'top-full pt-2'
          )}
        >
          <div class="demo-fx-recap menu-surface flex max-w-full items-center gap-2 rounded-full py-1.5 pr-4 pl-2.5 text-ink">
            <CheckCircleIcon class="size-5 shrink-0 text-accent" />
            <span class="flex min-w-0 flex-col leading-tight">
              <span class="text-[11px] text-ink-muted">
                {t('demo.agentFxRecapLabel')}
              </span>
              <span class="truncate text-sm font-semibold">{recap.text}</span>
            </span>
          </div>
        </div>
      )}
    </For>
  );
}

/** The run's numbers in one line, as the summary and the folded bar show them. */
export function summaryCounts(summary: RunSummary): string[] {
  return [
    t('demo.agentFxSummarySteps', { count: summary.steps }),
    t('demo.agentFxSummaryClicks', { count: summary.clicks }),
    t('demo.agentFxSummarySeconds', { count: summary.seconds }),
  ];
}

/**
 * What the run did, complete from its first frame: nothing counts up or
 * fades in line by line, so the card can be read (and photographed) the
 * moment the run ends.
 */
function Summary(props: { summary: RunSummary }) {
  return (
    <div data-demo-fx-summary class="demo-fx-settle flex flex-col gap-2">
      <p class="text-base leading-6 font-semibold tracking-tight">
        {t('demo.agentFxSummaryTitle')}
      </p>
      <ul class="flex flex-col gap-1">
        <For each={props.summary.lines}>
          {(line) => (
            <li class="flex items-start gap-2 text-sm leading-5">
              <CheckIcon class="mt-0.5 size-4 shrink-0 text-accent" />
              <span class="min-w-0">{line}</span>
            </li>
          )}
        </For>
      </ul>
      <p class="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-muted tabular-nums">
        <For each={summaryCounts(props.summary)}>
          {(count) => <span>{count}</span>}
        </For>
      </p>
    </div>
  );
}

export function CaptionBar(props: {
  ref: (element: HTMLElement) => void;
  side: CaptionSide;
  /** How far from that side of the window, in pixels. */
  inset: number;
  /** The steps of the chapter that plays; none hides the rail. */
  steps: readonly RailStep[];
  current: number;
  /** How far the current step has come, from 0 to 1. */
  progress: number;
  /** What the agent says. */
  text: string | undefined;
  /** A short remark under it, e.g. a skipped step. */
  note: string | undefined;
  recap: Recap | undefined;
  /** Set while the finished run's summary is open: the bar then shows it. */
  summary: RunSummary | undefined;
  /**
   * False leaves the narration to the bubble beside the cursor (a request
   * the agent carries out): only the recap chip shows, where the bar would be.
   */
  narrated: boolean;
  /** What floats against the bar, on the side it leaves free (the keys shown). */
  children?: JSX.Element;
}) {
  return (
    <For each={[props.side]}>
      {(side) => (
        <div
          ref={props.ref}
          data-demo-fx-caption={side}
          aria-hidden="true"
          class={cn(
            'demo-fx-caption pointer-events-none fixed inset-x-0 mx-auto',
            // The summary is a small card beside the bar: it covers little.
            props.summary
              ? 'w-[min(28rem,calc(100vw-16px))]'
              : 'w-[min(44rem,calc(100vw-16px))]'
          )}
          style={{
            top: side === 'top' ? `${props.inset}px` : 'auto',
            bottom: side === 'bottom' ? `${props.inset}px` : 'auto',
          }}
        >
          <Show when={!props.summary}>
            <RecapChip recap={props.recap} side={side} />
          </Show>
          {props.children}
          <Show when={props.narrated}>
            <div class="menu-surface flex flex-col gap-2.5 rounded-2xl px-5 py-3.5 text-ink mobile:px-4 mobile:py-3">
              <Show
                when={props.summary}
                fallback={
                  <>
                    <Show when={props.steps.length > 1}>
                      <Rail
                        steps={props.steps}
                        current={props.current}
                        progress={props.progress}
                      />
                    </Show>
                    <For each={[props.text ?? '']}>
                      {(text) => (
                        <p
                          data-demo-fx-caption-text
                          class="demo-fx-rise min-h-[60px] text-[22px] leading-[30px] font-medium tracking-tight text-balance mobile:min-h-12 mobile:text-[17px] mobile:leading-6"
                        >
                          {text}
                        </p>
                      )}
                    </For>
                    <Show when={props.note}>
                      {(note) => <p class="text-xs text-ink-muted">{note()}</p>}
                    </Show>
                  </>
                }
              >
                {(summary) => <Summary summary={summary()} />}
              </Show>
            </div>
          </Show>
        </div>
      )}
    </For>
  );
}
