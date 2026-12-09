import { t } from '@app/lib/i18n';
import WarningCircle from '@icon/system/regular/warning-circle.svg';
import { Button } from '@ui';
import { Show } from 'solid-js';

/**
 * What a guest sees while a booking page loads, or when it cannot load:
 * a card at the loaded page's width, so nothing jumps when content arrives.
 */
export function GuestPageState(props: {
  kind: 'loading' | 'unavailable' | 'closed';
  /** Only the state itself, for a page that already draws its own frame. */
  bare?: boolean;
  /** Offered with the unavailable state; refetches the page. */
  onRetry?: () => void;
  /** Offered with the closed state; opens the host's other events. */
  onShowEvents?: () => void;
}) {
  const content = () => (
    <Show
      when={props.kind !== 'loading'}
      fallback={
        <div
          role="status"
          aria-label={t('bookingUx.pageLoadingLabel')}
          class="flex flex-col gap-4"
        >
          <div class="skeleton-shimmer h-3 w-24 rounded-full bg-skeleton" />
          <div class="skeleton-shimmer h-7 w-2/3 rounded-full bg-skeleton" />
          <div class="skeleton-shimmer h-3 w-1/2 rounded-full bg-skeleton" />
          <div class="skeleton-shimmer mt-4 h-56 rounded-xl bg-skeleton" />
        </div>
      }
    >
      <div role="alert" class="flex flex-col items-start gap-3">
        <WarningCircle class="size-8 text-ink-muted" aria-hidden="true" />
        <h1 class="text-xl font-semibold tracking-tight">
          {props.kind === 'closed'
            ? t('bookingUx.pageClosedTitle')
            : t('bookingUx.pageUnavailableTitle')}
        </h1>
        <p class="max-w-prose text-sm text-ink-muted">
          {props.kind === 'closed'
            ? t('bookingUx.pageClosedHint')
            : t('bookingUx.pageUnavailableHint')}
        </p>
        <Show when={props.kind === 'closed' && props.onShowEvents}>
          {(showEvents) => (
            <Button variant="secondary" onClick={() => showEvents()()}>
              {t('bookingUx.pageShowEvents')}
            </Button>
          )}
        </Show>
        <Show when={props.kind === 'unavailable' && props.onRetry}>
          {(retry) => (
            <Button variant="secondary" onClick={() => retry()()}>
              {t('bookingUx.pageRetry')}
            </Button>
          )}
        </Show>
      </div>
    </Show>
  );
  return (
    <Show when={!props.bare} fallback={content()}>
      <main class="min-h-screen bg-panel px-4 py-10 text-ink sm:py-16">
        <div class="mx-auto max-w-3xl rounded-2xl border border-edge-muted bg-surface-1 p-6 sm:p-9">
          {content()}
        </div>
      </main>
    </Show>
  );
}
