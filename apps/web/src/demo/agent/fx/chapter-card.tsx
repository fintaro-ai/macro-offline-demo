// The cards that open and close a chapter of the autopilot tour: what is
// about to be seen and how long it takes, then what happened and what comes
// next. A script step shows them (`steps.ts`), so they stay exactly as long
// as that step holds; the line at the bottom counts that time down.
import { formatLocale, t } from '@app/lib/i18n';
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import ClockIcon from '@icon/system/regular/clock.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import { For, Match, Show, Switch } from 'solid-js';
import type { ChapterCard, IntroCard, OutroCard } from './cues';

const SHORT_CHAPTER_MS = 50_000;
const MINUTE_MS = 60_000;

function durationText(durationMs: number): string {
  if (durationMs < SHORT_CHAPTER_MS) return t('demo.agentFxCardDurationShort');
  return t('demo.agentFxCardDuration', {
    count: Math.max(Math.round(durationMs / MINUTE_MS), 1),
  });
}

function Intro(props: { card: IntroCard; speed: number }) {
  const number = (index: number) =>
    new Intl.NumberFormat(formatLocale()).format(index + 1);

  return (
    <>
      <div class="flex items-center gap-2 text-sm font-medium text-accent">
        <CursorIcon class="size-4 shrink-0" />
        <Show when={props.card.count > 1} fallback={t('demo.agentName')}>
          {t('demo.agentFxCardChapterOf', {
            index: props.card.index,
            count: props.card.count,
          })}
        </Show>
      </div>
      <div class="flex flex-col gap-1.5">
        <h2 class="text-[32px] leading-10 font-semibold tracking-tight text-balance mobile:text-2xl">
          {props.card.title}
        </h2>
        <p class="text-base leading-6 text-ink-muted">{props.card.summary}</p>
      </div>
      <div class="flex flex-col gap-2">
        <h3 class="text-xs font-medium text-ink-muted">
          {t('demo.agentFxCardYouWillSee')}
        </h3>
        <ol class="flex flex-col gap-1.5">
          <For each={props.card.bullets}>
            {(bullet, index) => (
              <li
                class="demo-fx-rise flex items-center gap-2.5 text-lg leading-7 font-medium"
                style={{ 'animation-delay': `${220 + index() * 140}ms` }}
              >
                <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-bg text-xs font-semibold text-accent tabular-nums">
                  {number(index())}
                </span>
                {bullet}
              </li>
            )}
          </For>
        </ol>
      </div>
      <p class="flex items-center gap-1.5 text-sm text-ink-muted">
        <ClockIcon class="size-4 shrink-0" />
        {durationText(props.card.durationMs / Math.max(props.speed, 0.1))}
      </p>
    </>
  );
}

function Outro(props: { card: OutroCard }) {
  return (
    <>
      <div class="flex items-center gap-2 text-sm font-medium text-accent">
        <CheckCircleIcon class="size-4 shrink-0" />
        {t('demo.agentFxOutroDone')}
      </div>
      <h2 class="text-2xl leading-8 font-semibold tracking-tight text-balance">
        {props.card.title}
      </h2>
      <ul class="flex flex-col gap-1.5">
        <For each={props.card.recaps}>
          {(line, index) => (
            <li
              class="demo-fx-rise flex items-start gap-2 text-[15px] leading-6"
              style={{ 'animation-delay': `${180 + index() * 120}ms` }}
            >
              <CheckIcon class="mt-1 size-4 shrink-0 text-accent" />
              <span class="min-w-0">{line}</span>
            </li>
          )}
        </For>
      </ul>
      <p class="flex items-center gap-1.5 text-sm font-medium text-ink">
        <ArrowRightIcon class="size-4 shrink-0 text-accent" />
        {t('demo.agentFxOutroNext', { chapter: props.card.next })}
      </p>
    </>
  );
}

export function ChapterCardView(props: {
  card: ChapterCard | undefined;
  /**
   * The run's speed: the countdown takes the card's hold at that speed, and
   * the chapter's length is told at that speed.
   */
  speed: number;
  /** The run is paused: the countdown waits with it. */
  held: boolean;
}) {
  return (
    <Show when={props.card} keyed>
      {(card) => (
        <div
          data-demo-fx-card={card.kind}
          data-demo-fx-held={props.held ? '' : undefined}
          aria-hidden="true"
          class="pointer-events-none fixed inset-0 flex items-center justify-center p-4"
        >
          <div class="demo-fx-scrim absolute inset-0 bg-overlay" />
          <div class="demo-fx-card elevated-surface relative flex w-[min(34rem,100%)] flex-col gap-5 overflow-hidden rounded-2xl p-7 text-ink mobile:p-5">
            <Switch>
              <Match when={card.kind === 'intro' && card}>
                {(intro) => <Intro card={intro()} speed={props.speed} />}
              </Match>
              <Match when={card.kind === 'outro' && card}>
                {(outro) => <Outro card={outro()} />}
              </Match>
            </Switch>
            <span class="absolute inset-x-0 bottom-0 h-1 bg-edge">
              <span
                class="demo-fx-countdown block h-full bg-accent"
                style={{
                  'animation-duration': `${card.holdMs / props.speed}ms`,
                }}
              />
            </span>
          </div>
        </div>
      )}
    </Show>
  );
}
