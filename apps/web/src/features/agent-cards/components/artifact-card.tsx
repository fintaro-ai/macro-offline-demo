import { ArtifactFrame } from '@app/features/block-artifact/components/artifact-frame';
import {
  CHAT_MAX_HEIGHT,
  fitEmbedHeight,
} from '@app/features/block-artifact/core/embed-height';
import { createArtifactFrame } from '@app/features/block-artifact/primitives/create-artifact-frame';
import { useArtifactViewUrlQuery } from '@app/features/block-artifact/queries/artifact';
import { liveThemeMode } from '@app/features/theme/signals/themeSignals';
import { t } from '@app/lib/i18n';
import {
  beginInteraction,
  TraceFlow,
  usePending,
} from '@app/observability/flow';
import { useSplitLayout } from '@components/app/split-layout/layout';
import { EntityIcon } from '@core/component/EntityIcon';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { createNearViewport } from '@core/util/nearViewport';
import ArrowsOutSimple from '@icon/system/regular/arrows-out-simple.svg';
import CaretDown from '@icon/system/regular/caret-down.svg';
import { Button, cn } from '@ui';
import { Spinner } from '@ui/components/Spinner';
import { createEffect, createSignal, on, Show } from 'solid-js';
import { Card } from './kit/card';
import { useReferenceItem } from './reference-card';

/**
 * One live mount of the page as a flow: from the frame mounting (the card
 * scrolled near, or was shown again) until the page is ready. `mount` counts
 * the card's mounts, so a page scrolled back to reads as a remount.
 */
function LivePage(props: {
  documentId: string;
  name: string;
  mount: number;
  interactive: boolean;
  onContentHeight: (height: number) => void;
}) {
  return (
    <TraceFlow
      name="artifact.chat"
      attributes={{
        'document.id': props.documentId,
        'artifact.chat.mount': props.mount,
      }}
    >
      <LivePageContent {...props} />
    </TraceFlow>
  );
}

/** The page's view URL and frame, read as the artifact view reads them. */
function LivePageContent(props: {
  documentId: string;
  name: string;
  interactive: boolean;
  onContentHeight: (height: number) => void;
}) {
  const viewUrl = useArtifactViewUrlQuery(
    () => ({ documentId: props.documentId }),
    liveThemeMode
  );
  usePending('artifact.view_url', () => viewUrl.isLoading);

  const url = () => (viewUrl.isSuccess ? viewUrl.data.url : undefined);
  const frame = createArtifactFrame({
    url,
    origin: () => (viewUrl.isSuccess ? viewUrl.data.origin : undefined),
    theme: liveThemeMode,
  });
  usePending('artifact.frame', () => viewUrl.isSuccess && !frame.loaded());

  createEffect(
    on(frame.height, (height) => {
      if (height !== undefined) props.onContentHeight(height);
    })
  );

  return (
    <div
      class="relative size-full overflow-hidden bg-surface"
      classList={{ 'pointer-events-none': !props.interactive }}
    >
      <Show when={url()}>
        {(src) => (
          <ArtifactFrame
            url={src()}
            title={t('artifacts.frameTitle', { name: props.name })}
            loaded={frame.loaded()}
            ref={frame.setElement}
            onLoad={frame.onLoad}
          />
        )}
      </Show>
      <Show when={viewUrl.isError}>
        <div class="flex size-full items-center justify-center p-4 text-sm text-ink-muted">
          {t('artifacts.unavailable')}
        </div>
      </Show>
      <Show when={!viewUrl.isError && !frame.loaded()}>
        <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Spinner label={t('artifacts.loadingArtifact')} />
        </div>
      </Show>
    </div>
  );
}

/**
 * An artifact an agent presented, shown in the conversation as its live
 * page: a header with its name and its meta, controls to open it beside the
 * conversation and to hide the page; under it the page itself, as tall as its
 * content up to `CHAT_MAX_HEIGHT`.
 *
 * Only a card in or near view runs its page: one scrolled far away unmounts
 * its frame and keeps its height. On touch the page takes no input, so the
 * conversation scrolls over it, and a tap opens the artifact.
 */
export function ArtifactCard(props: { id: string }) {
  const item = useReferenceItem(() => ({
    type: 'document',
    id: props.id,
    fileType: 'artifact',
  }));
  const { openWithSplit } = useSplitLayout();
  const touch = isTouchDevice();
  const [shown, setShown] = createSignal(true);
  const [contentHeight, setContentHeight] = createSignal<number>();
  const [observe, near] = createNearViewport();
  let mounts = 0;

  const open = () => {
    const interaction = beginInteraction('artifact.chat.open', {
      attributes: { 'document.id': props.id },
    });
    try {
      // A new split on desktop; touch opens it in place, full screen.
      openWithSplit(
        { type: 'artifact', id: props.id },
        { preferNewSplit: true, activate: true }
      );
    } finally {
      interaction.end();
    }
  };

  const openOnKey = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    open();
  };

  return (
    <section
      class="flex w-full max-w-2xl min-w-0 flex-col gap-1"
      aria-label={item.title()}
      data-artifact-card
    >
      <header class="flex min-w-0 items-center gap-1.5 text-sm">
        <EntityIcon targetType={item.icon()} size="sm" />
        <span class="min-w-0 shrink-0 truncate font-medium text-ink">
          {item.title()}
        </span>
        <span class="min-w-0 flex-1 truncate text-ink-extra-muted">
          {item.meta()}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          class="shrink-0 text-ink-muted"
          aria-label={
            touch ? t('artifacts.chatOpen') : t('artifacts.chatExpand')
          }
          tooltip={{ content: t('artifacts.chatExpand') }}
          onClick={open}
        >
          <ArrowsOutSimple class="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          class="shrink-0 text-ink-muted"
          aria-expanded={shown()}
          aria-label={
            shown() ? t('artifacts.chatHide') : t('artifacts.chatShow')
          }
          tooltip={{
            content: shown()
              ? t('artifacts.chatHide')
              : t('artifacts.chatShow'),
          }}
          onClick={() => setShown(!shown())}
        >
          <CaretDown
            class={cn('size-4 transition-transform', !shown() && 'rotate-180')}
          />
        </Button>
      </header>
      <Show when={shown()}>
        <Card width="wide" data-agent-card="artifact">
          {/* A frame is interactive content, which a <button> may not hold. */}
          <div
            ref={observe}
            class="relative w-full"
            style={{
              height: `${fitEmbedHeight(contentHeight(), CHAT_MAX_HEIGHT)}px`,
            }}
            role={touch ? 'button' : undefined}
            tabIndex={touch ? 0 : undefined}
            aria-label={
              touch
                ? t('artifacts.embedOpen', { name: item.title() })
                : undefined
            }
            onClick={touch ? open : undefined}
            onKeyDown={touch ? openOnKey : undefined}
          >
            <Show when={near()}>
              {(_) => {
                // Runs once each time the page mounts.
                mounts += 1;
                return (
                  <LivePage
                    documentId={props.id}
                    name={item.title()}
                    mount={mounts}
                    interactive={!touch}
                    onContentHeight={setContentHeight}
                  />
                );
              }}
            </Show>
          </div>
        </Card>
      </Show>
    </section>
  );
}
