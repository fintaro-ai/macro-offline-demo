// The „Demo-Leitfaden“: the chapters as a side sheet on desktop (it stays
// open beside the app while you present) and as a sheet on touch.
import { t } from '@app/lib/i18n';
import { MobileDrawer } from '@components/app/mobile/MobileDrawer';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import BookOpenIcon from '@icon/system/regular/book-open.svg';
import CaretDownIcon from '@icon/system/regular/caret-down.svg';
import CheckIcon from '@icon/system/regular/check.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button, cn } from '@ui';
import { createSignal, createUniqueId, For, onMount, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { bootPersona } from '../agent/persona/current';
import { personaParams } from '../agent/persona/persona';
import type { GuideChapterAction } from './chapters';
import { GUIDE_CHAPTERS, type GuideChapter } from './chapters';

export type GuideSheetProps = {
  open: boolean;
  /** The chapter shown expanded when the sheet opens. */
  initialChapter?: string;
  seen: readonly string[];
  busy: boolean;
  onClose: () => void;
  onShow: (chapterId: string) => void;
  onAction: (action: GuideChapterAction) => void;
  onStartOver: () => void;
};

function firstUnseen(seen: readonly string[]): string | undefined {
  return (
    GUIDE_CHAPTERS.find((chapter) => !seen.includes(chapter.id))?.id ??
    GUIDE_CHAPTERS[0]?.id
  );
}

function ChapterItem(props: {
  chapter: GuideChapter;
  number: number;
  expanded: boolean;
  seen: boolean;
  busy: boolean;
  onToggle: () => void;
  onShow: () => void;
  onAction: (action: GuideChapterAction) => void;
}) {
  const storyId = createUniqueId();
  return (
    <li
      data-demo-guide-chapter={props.chapter.id}
      class={cn(
        'rounded-xl border border-transparent',
        props.expanded && 'border-edge-muted bg-ink/3'
      )}
    >
      <button
        type="button"
        class="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left not-touch:hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent"
        aria-expanded={props.expanded}
        aria-controls={storyId}
        onClick={() => props.onToggle()}
      >
        <span
          class={cn(
            'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums',
            props.seen
              ? 'border-accent bg-accent text-button-accent-ink'
              : 'border-edge text-ink-muted'
          )}
        >
          <Show when={props.seen} fallback={props.number}>
            <CheckIcon class="size-3.5" aria-label={t('demo.guideSeen')} />
          </Show>
        </span>
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="text-sm font-medium text-ink">
            {t(props.chapter.titleKey, personaParams(bootPersona()))}
          </span>
          <span class="text-xs text-ink-muted">
            {t(props.chapter.summaryKey, personaParams(bootPersona()))}
          </span>
        </span>
        <CaretDownIcon
          class={cn(
            'mt-1 size-3.5 shrink-0 text-ink-extra-muted transition-transform motion-reduce:transition-none',
            props.expanded && 'rotate-180'
          )}
        />
      </button>
      <Show when={props.expanded}>
        <div id={storyId} class="flex flex-col gap-3 px-3 pb-3 pl-12">
          <p class="text-sm leading-6 text-ink">{t(props.chapter.storyKey)}</p>
          <div class="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={props.busy}
              onClick={() => props.onShow()}
            >
              {t('demo.guideShow')}
            </Button>
            <Show when={props.chapter.action}>
              {(action) => (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={props.busy}
                  onClick={() => props.onAction(action().kind)}
                >
                  {t(action().labelKey)}
                </Button>
              )}
            </Show>
          </div>
        </div>
      </Show>
    </li>
  );
}

function ChapterList(props: GuideSheetProps) {
  const [expanded, setExpanded] = createSignal<string | undefined>(
    props.initialChapter ?? firstUnseen(props.seen)
  );
  return (
    <ol class="flex flex-col gap-1">
      <For each={GUIDE_CHAPTERS}>
        {(chapter, index) => (
          <ChapterItem
            chapter={chapter}
            number={index() + 1}
            expanded={expanded() === chapter.id}
            seen={props.seen.includes(chapter.id)}
            busy={props.busy}
            onToggle={() =>
              setExpanded((current) =>
                current === chapter.id ? undefined : chapter.id
              )
            }
            onShow={() => props.onShow(chapter.id)}
            onAction={props.onAction}
          />
        )}
      </For>
    </ol>
  );
}

function Progress(props: { seen: readonly string[] }) {
  const seen = () =>
    GUIDE_CHAPTERS.filter((chapter) => props.seen.includes(chapter.id)).length;
  return (
    <span class="text-xs text-ink-muted">
      {t('demo.guideProgress', {
        count: GUIDE_CHAPTERS.length,
        seen: seen(),
      })}
    </span>
  );
}

function StartOver(props: GuideSheetProps) {
  return (
    <Show when={props.seen.length > 0}>
      <Button variant="ghost" size="sm" onClick={() => props.onStartOver()}>
        <ArrowCounterClockwiseIcon class="size-3.5 shrink-0" />
        {t('demo.guideStartOver')}
      </Button>
    </Show>
  );
}

/** A non-modal sheet at the right edge: the app stays usable beside it. */
function DesktopGuideSheet(props: GuideSheetProps) {
  const titleId = createUniqueId();
  let sheet: HTMLElement | undefined;
  onMount(() => sheet?.focus());
  return (
    <Portal>
      <aside
        ref={sheet}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        tabindex="-1"
        data-demo-guide-sheet
        class="elevated-surface fixed top-3 right-3 bottom-3 z-float flex w-100 max-w-[calc(100vw-24px)] flex-col overflow-hidden outline-none"
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          props.onClose();
        }}
      >
        <header class="flex items-start gap-3 border-b border-edge-divider px-5 pt-4 pb-3">
          <BookOpenIcon class="mt-1 size-4 shrink-0 text-accent" />
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2
              id={titleId}
              class="text-base font-semibold tracking-tight text-ink"
            >
              {t('demo.guideTitle')}
            </h2>
            <Progress seen={props.seen} />
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('demo.guideClose')}
            tooltip={t('demo.guideClose')}
            onClick={() => props.onClose()}
          >
            <XIcon class="size-3.5 shrink-0" />
          </Button>
        </header>
        <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
          <p class="px-2 text-sm leading-6 text-ink-muted">
            {t('demo.guideDescription')}
          </p>
          <ChapterList {...props} />
        </div>
        <footer class="flex min-h-12 items-center justify-end border-t border-edge-divider px-4 py-2 empty:hidden">
          <StartOver {...props} />
        </footer>
      </aside>
    </Portal>
  );
}

function TouchGuideSheet(props: GuideSheetProps) {
  return (
    <MobileDrawer
      side="bottom"
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
      restoreFocus
    >
      <MobileDrawer.Portal>
        <MobileDrawer.Overlay />
        <MobileDrawer.Content data-demo-guide-sheet targetHeight={90}>
          <MobileDrawer.Handle />
          <div class="flex items-start gap-3 px-5 pb-3">
            <BookOpenIcon class="mt-1 size-5 shrink-0 text-accent" />
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              <MobileDrawer.Title class="text-base font-semibold text-ink">
                {t('demo.guideTitle')}
              </MobileDrawer.Title>
              <Progress seen={props.seen} />
            </div>
          </div>
          <MobileDrawer.ScrollBody class="gap-3 px-3">
            <MobileDrawer.Description class="px-2 text-sm leading-6 text-ink-muted">
              {t('demo.guideDescription')}
            </MobileDrawer.Description>
            <ChapterList {...props} />
            <div class="flex justify-end px-2">
              <StartOver {...props} />
            </div>
          </MobileDrawer.ScrollBody>
        </MobileDrawer.Content>
      </MobileDrawer.Portal>
    </MobileDrawer>
  );
}

export function GuideSheet(props: GuideSheetProps) {
  return (
    <Show
      when={isTouchDevice()}
      fallback={
        <Show when={props.open}>
          <DesktopGuideSheet {...props} />
        </Show>
      }
    >
      <TouchGuideSheet {...props} />
    </Show>
  );
}
