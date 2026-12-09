import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { useLocation, useNavigate } from '@solidjs/router';
import { Show, Suspense } from 'solid-js';
import { GuestPageState } from './components/guest-page-state';
import { useBookingQuickWins } from './primitives/booking-quick-wins';
import {
  createBookingReceiptSource,
  createPublicBookingSource,
  usePublicProfileQuery,
} from './queries/public';
import { BookingReceiptView } from './views/booking-receipt-view';
import { PublicBookingView } from './views/public-booking-view';

type BookingPageParams = { profile: string; slug?: string };

// The website opens these pages in its booking dialog. No other site can frame
// them: the booking paths allow same-origin framing only.
const isEmbedded = () => window.parent !== window;

/** Tells the page around a framed booking page that a booking was made. */
const BOOKING_MADE = 'macro:booking-made';

/** What a guest sees until the profile loads, or when it cannot. */
function PageState(props: { failed: boolean; onRetry: () => void }) {
  const quickWins = useBookingQuickWins();
  return (
    <Show
      when={quickWins()}
      fallback={
        <div class="p-12 text-center text-ink-muted">
          {props.failed
            ? t('schedulingGuest.pageUnavailable')
            : t('schedulingGuest.pageLoading')}
        </div>
      }
    >
      <GuestPageState
        kind={props.failed ? 'unavailable' : 'loading'}
        onRetry={props.onRetry}
      />
    </Show>
  );
}

/** What a guest sees on a link to an event the host closed or that never existed. */
function ClosedEvent(props: { onShowEvents: () => void }) {
  const quickWins = useBookingQuickWins();
  return (
    <Show
      when={quickWins()}
      fallback={
        <p class="p-12 text-center">{t('schedulingGuest.eventClosed')}</p>
      }
    >
      <GuestPageState kind="closed" onShowEvents={props.onShowEvents} />
    </Show>
  );
}

function BookingPageContent(params: BookingPageParams) {
  const navigate = useNavigate();
  const profile = usePublicProfileQuery(() => params.profile);
  const source = createPublicBookingSource();
  return (
    <Show
      when={profile.isSuccess ? profile.data : undefined}
      fallback={
        <PageState
          failed={profile.isError}
          onRetry={() => {
            fireAndForget(profile.refetch(), 'scheduling');
          }}
        />
      }
    >
      {(p) => (
        <Show
          when={
            !params.slug || p().eventTypes.some((e) => e.slug === params.slug)
          }
          fallback={
            <ClosedEvent
              onShowEvents={() => navigate(`/book/${params.profile}`)}
            />
          }
        >
          <PublicBookingView
            profile={p()}
            event={p().eventTypes.find((e) => e.slug === params.slug)}
            source={source}
            embedded={isEmbedded()}
            onEvent={(slug) => navigate(`/book/${params.profile}/${slug}`)}
            onReceipt={(r) => {
              // The website records the booking in its own analytics; it
              // cannot see into the frame.
              if (isEmbedded())
                window.parent.postMessage(
                  { type: BOOKING_MADE },
                  window.location.origin
                );
              navigate(`/booking/${r.booking.id}#${r.token}`);
            }}
          />
        </Show>
      )}
    </Show>
  );
}
export function PublicBookingPage(props: BookingPageParams) {
  return (
    <Suspense fallback={<p class="p-12">{t('schedulingGuest.loading')}</p>}>
      <BookingPageContent profile={props.profile} slug={props.slug} />
    </Suspense>
  );
}

function ReceiptContent(params: { id: string }) {
  const location = useLocation();
  const token = () => location.hash.slice(1);
  const source = createBookingReceiptSource(() => params.id, token);
  return (
    <BookingReceiptView
      onRetry={() => {
        fireAndForget(source.receipt.refetch(), 'scheduling');
      }}
      receipt={source.receipt.isPending ? undefined : source.receipt.data}
      unavailable={source.receipt.isError}
      cancel={source.cancel}
      loadSlots={source.replacementSlots}
      reschedule={source.reschedule}
      embedded={isEmbedded()}
    />
  );
}

export function BookingReceiptPage(props: { id: string }) {
  return (
    <Suspense fallback={<p class="p-12">{t('schedulingGuest.loading')}</p>}>
      <ReceiptContent id={props.id} />
    </Suspense>
  );
}
