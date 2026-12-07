// A guide chapter on screen: the app's Tour primitive points at the chapter's
// controls (the targets the view tours register) with the chapter's text,
// in the interface language.
import { t } from '@app/lib/i18n';
import XIcon from '@icon/system/regular/x.svg';
import { Button } from '@ui';
import { Tour, type TourStep, useTour } from '@ui/components/Tour';
import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { bootPersona } from '../agent/persona/current';
import { personaParams } from '../agent/persona/persona';
import { GUIDE_CHAPTERS, type GuideChapter } from './chapters';
import './guide.css';

type SpotlightStep = TourStep & { missingHint?: string };

/** While a chapter runs, the view's own tour waits out of sight (guide.css). */
const ACTIVE_ATTRIBUTE = 'data-demo-guide';

function SpotlightCard(props: {
  chapter: GuideChapter;
  onAllChapters: () => void;
}) {
  const tour = useTour<SpotlightStep>();
  const index = () =>
    GUIDE_CHAPTERS.findIndex((chapter) => chapter.id === props.chapter.id);
  const isLastChapter = () => index() === GUIDE_CHAPTERS.length - 1;
  // A step whose control is nowhere on screen says how to get there; one
  // pointing at a stand-in (the list's pane) needs no excuse.
  const missing = () =>
    tour.status() === 'floating' && tour.current().target
      ? tour.current().missingHint
      : undefined;

  return (
    <div data-demo-guide-card class="flex flex-col gap-3">
      <div class="flex items-start gap-2">
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="text-xs font-medium text-ink-muted">
            {t('demo.guideChapterOf', {
              index: index() + 1,
              count: GUIDE_CHAPTERS.length,
            })}
          </span>
          <span class="truncate text-xs text-ink-extra-muted">
            {t(props.chapter.titleKey, personaParams(bootPersona()))}
          </span>
        </div>
        <Tour.Close
          aria-label={t('demo.guideStepClose')}
          tooltip={t('demo.guideStepClose')}
        >
          <XIcon class="pointer-events-none size-3.5 shrink-0" />
        </Tour.Close>
      </div>
      <div aria-live="polite" class="flex flex-col gap-1.5">
        <Tour.Title class="text-base font-semibold tracking-tight text-ink" />
        <Tour.Description class="text-sm leading-6 text-ink-muted" />
      </div>
      <Show when={missing()}>
        {(hint) => (
          <p class="text-xs leading-5 text-ink-extra-muted">{hint()}</p>
        )}
      </Show>
      <div class="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => props.onAllChapters()}>
          {t('demo.guideAllChapters')}
        </Button>
        <span class="ml-auto text-xs tabular-nums text-ink-muted">
          {tour.index() + 1} / {tour.steps().length}
        </span>
        <Show when={!tour.isFirst()}>
          <Button variant="ghost" size="sm" onClick={() => tour.previous()}>
            {t('demo.guideStepBack')}
          </Button>
        </Show>
        <Button variant="primary" size="sm" onClick={() => tour.next()}>
          <Show when={tour.isLast()} fallback={t('demo.guideStepNext')}>
            {isLastChapter()
              ? t('demo.guideStepDone')
              : t('demo.guideNextChapter')}
          </Show>
        </Button>
      </div>
    </div>
  );
}

/** What to press to continue, beside the marked control while a step waits. */
function SpotlightHint() {
  const tour = useTour<SpotlightStep>();
  return (
    <div class="flex flex-col gap-2">
      <span class="text-xs font-medium text-ink-muted">
        {t('demo.guideWaiting')}
      </span>
      <p class="text-sm leading-5 text-ink">
        {tour.current().entryLabel ?? tour.current().title}
      </p>
      <div>
        <Button variant="secondary" size="sm" onClick={() => tour.next()}>
          {t('demo.guideStepNext')}
        </Button>
      </div>
    </div>
  );
}

export function GuideSpotlight(props: {
  chapter: GuideChapter;
  /** The chapter's last step went on: the next chapter, or the end. */
  onComplete: () => void;
  onClose: () => void;
  onAllChapters: () => void;
}) {
  const [step, setStep] = createSignal(0);
  createEffect(
    on(
      () => props.chapter.id,
      () => setStep(0)
    )
  );

  const steps = createMemo<SpotlightStep[]>(() =>
    props.chapter.steps.map((definition) => ({
      target: definition.target,
      entry: definition.entry,
      placement: definition.placement,
      title: t(definition.titleKey, personaParams(bootPersona())),
      description: t(definition.bodyKey),
      entryLabel: definition.entryKey ? t(definition.entryKey) : undefined,
      missingHint: t('demo.guideStepMissing'),
    }))
  );

  onMount(() => {
    document.documentElement.setAttribute(ACTIVE_ATTRIBUTE, '');
    onCleanup(() => document.documentElement.removeAttribute(ACTIVE_ATTRIBUTE));
  });

  return (
    <Tour.Root
      steps={steps()}
      step={step()}
      onStepChange={setStep}
      onDismiss={() => props.onClose()}
      onComplete={() => props.onComplete()}
    >
      <Tour.Highlight class="demo-guide-highlight" />
      <Tour.Beacon class="demo-guide-beacon" />
      <Tour.Hint class="demo-guide-card w-64 rounded-xl border border-edge bg-dialog p-3 text-ink">
        <SpotlightHint />
      </Tour.Hint>
      <Tour.Popover
        class="demo-guide-card w-80 overflow-y-auto rounded-2xl border border-edge bg-dialog p-4 text-ink"
        gutter={14}
      >
        <SpotlightCard
          chapter={props.chapter}
          onAllChapters={props.onAllChapters}
        />
      </Tour.Popover>
    </Tour.Root>
  );
}
