import { guestHourCycle } from '@app/demo/booking/guest-defaults';
import { formatLocale, type TranslationKey, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { Button, cn } from '@ui';
import { createSignal, Show } from 'solid-js';
import { BookingAddToCalendar } from '../components/booking-add-to-calendar';
import { GuestPageState } from '../components/guest-page-state';
import { RescheduleForm } from '../components/reschedule-form';
import {
  formatTimeRange,
  minutesBetween,
  zoneLabel,
} from '../core/booking-display';
import { bookingAbandoned } from '../core/booking-list';
import type { Booking, BookingReceipt } from '../core/types';
import { useBookingQuickWins } from '../primitives/booking-quick-wins';

/** A location that is a link to open (a video meeting), not a place's name. */
function isWebAddress(location: string): boolean {
  return /^https?:\/\/\S+$/.test(location);
}

export function BookingReceiptView(props: {
  receipt?: BookingReceipt;
  unavailable: boolean;
  /** Resolves to the booking the cancellation returned. */
  cancel: () => Promise<Booking>;
  loadSlots: (
    date: string,
    timeZone: string
  ) => Promise<{ startsAt: string; endsAt: string }[]>;
  reschedule: (start: string) => Promise<void>;
  /** Refetches the receipt after a failed load. */
  onRetry?: () => void;
  /** Shown inside another Macro page, which already frames the receipt. */
  embedded?: boolean;
}) {
  const [confirm, setConfirm] = createSignal(false);
  const [rescheduling, setRescheduling] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const quickWins = useBookingQuickWins();
  // `english` documents the message at the call site; the English locale
  // holds the same text, so the receipt reads the same with the quick wins
  // off and follows the interface language either way.
  const say = (key: TranslationKey, _english: string) => t(key);
  const cancel = async () => {
    if (busy()) return;
    setError('');
    setBusy(true);
    try {
      const booking = await props.cancel();
      setRescheduling(false);
      setConfirm(false);
      if (bookingAbandoned(booking))
        setError(
          say(
            'bookingUx.receiptCancelNotSynced',
            'The cancellation didn’t reach your host’s calendar. Please try again later.'
          )
        );
    } catch {
      setError(
        say(
          'bookingUx.receiptCancelFailed',
          'Cancellation failed. Your booking has not been marked cancelled. Please try again.'
        )
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <main
      class={cn(
        'min-h-screen bg-panel px-4 text-ink',
        props.embedded ? 'py-4' : 'py-10 sm:py-16'
      )}
    >
      <div class="mx-auto max-w-xl rounded-2xl border border-edge-muted bg-surface-1 p-6 sm:p-9">
        <Show
          when={props.receipt}
          fallback={
            <Show
              when={quickWins()}
              fallback={
                <p>
                  {props.unavailable
                    ? say(
                        'bookingUx.receiptUnavailable',
                        'We could not load this booking. Keep this private link and try again before making another booking.'
                      )
                    : say('bookingUx.receiptLoading', 'Loading booking…')}
                </p>
              }
            >
              <GuestPageState
                bare
                kind={props.unavailable ? 'unavailable' : 'loading'}
                onRetry={props.onRetry}
              />
            </Show>
          }
        >
          {(r) => (
            <>
              <div
                aria-hidden="true"
                class="mb-5 flex size-12 items-center justify-center rounded-full bg-accent-bg text-xl text-accent"
              >
                {r().booking.status === 'confirmed'
                  ? '✓'
                  : r().booking.status === 'cancelled'
                    ? '−'
                    : bookingAbandoned(r().booking)
                      ? '!'
                      : '◷'}
              </div>
              <h1 class="text-2xl font-semibold tracking-tight">
                {r().booking.status === 'cancelled'
                  ? say('bookingUx.receiptCancelled', 'Booking cancelled')
                  : r().booking.status === 'pending'
                    ? say('bookingUx.receiptRequested', 'Booking requested')
                    : r().booking.status === 'confirmed'
                      ? say('bookingUx.receiptBooked', 'You’re booked')
                      : bookingAbandoned(r().booking)
                        ? say(
                            'bookingUx.receiptAbandoned',
                            'Not added to your host’s calendar'
                          )
                        : r().booking.status === 'failed'
                          ? say(
                              'bookingUx.receiptUpdating',
                              'We’re updating your booking'
                            )
                          : say(
                              'bookingUx.receiptFinishing',
                              'Finishing your booking'
                            )}
              </h1>
              <div class="mt-6 rounded-xl bg-surface-0 p-5">
                <h2 class="font-semibold">{r().booking.title}</h2>
                <dl class="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
                  <dt class="text-ink-muted">
                    {say('bookingUx.receiptWhen', 'When')}
                  </dt>
                  <dd>
                    <Show
                      when={quickWins()}
                      fallback={new Date(r().booking.startsAt).toLocaleString(
                        formatLocale(),
                        {
                          dateStyle: 'full',
                          timeStyle: 'short',
                          timeZone: r().booking.timeZone,
                          ...guestHourCycle(),
                        }
                      )}
                    >
                      <span class="block font-medium">
                        {new Intl.DateTimeFormat(formatLocale(), {
                          dateStyle: 'full',
                          timeZone: r().booking.timeZone,
                        }).format(new Date(r().booking.startsAt))}
                      </span>
                      <span class="block tabular-nums">
                        {formatTimeRange(
                          r().booking.startsAt,
                          r().booking.endsAt,
                          {
                            timeZone: r().booking.timeZone,
                            locale: formatLocale(),
                            hourCycle:
                              guestHourCycle().hourCycle === 'h23'
                                ? 'h23'
                                : undefined,
                          }
                        )}
                      </span>
                    </Show>
                  </dd>
                  <dt class="text-ink-muted">
                    {say('bookingUx.receiptTimeZone', 'Time zone')}
                  </dt>
                  <dd class="break-words">
                    {quickWins()
                      ? zoneLabel(
                          r().booking.timeZone,
                          formatLocale(),
                          new Date(r().booking.startsAt)
                        )
                      : r().booking.timeZone.replaceAll('_', ' ')}
                  </dd>
                  <Show when={quickWins()}>
                    <dt class="text-ink-muted">
                      {t('bookingUx.receiptDuration')}
                    </dt>
                    <dd>
                      {t('bookingUx.receiptDurationValue', {
                        count: minutesBetween(
                          r().booking.startsAt,
                          r().booking.endsAt
                        ),
                      })}
                    </dd>
                  </Show>
                  <Show when={r().booking.location}>
                    <dt class="text-ink-muted">
                      {say('bookingUx.receiptWhere', 'Where')}
                    </dt>
                    <dd class="break-words">
                      <Show
                        when={quickWins() && isWebAddress(r().booking.location)}
                        fallback={r().booking.location}
                      >
                        <a
                          href={r().booking.location}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="underline underline-offset-2"
                        >
                          {t('bookingUx.receiptJoinLink')}
                        </a>
                      </Show>
                    </dd>
                  </Show>
                  <dt class="text-ink-muted">
                    {say('bookingUx.receiptGuest', 'Guest')}
                  </dt>
                  <dd class="min-w-0 break-words">
                    {r().booking.name}
                    <span class="mt-1 block text-xs text-ink-muted">
                      {r().booking.email}
                    </span>
                  </dd>
                </dl>
              </div>
              <Show
                when={
                  quickWins() &&
                  (r().booking.status === 'confirmed' ||
                    r().booking.status === 'pending')
                }
              >
                <BookingAddToCalendar booking={r().booking} />
              </Show>
              <p class="mt-5 text-sm text-ink-muted">
                {r().booking.status === 'pending'
                  ? say(
                      'bookingUx.receiptPendingHint',
                      'Your host will confirm this meeting. The time is held while they review it.'
                    )
                  : r().booking.status === 'confirmed'
                    ? say(
                        'bookingUx.receiptConfirmedHint',
                        'A calendar invitation has been sent to your email.'
                      )
                    : bookingAbandoned(r().booking)
                      ? say(
                          'bookingUx.receiptAbandonedHint',
                          'This booking isn’t confirmed. Cancel it to free the time.'
                        )
                      : r().booking.status === 'failed'
                        ? say(
                            'bookingUx.receiptFailedHint',
                            'Your time is reserved. We’re retrying the calendar update automatically; keep this page to check its status and avoid making another booking.'
                          )
                        : r().booking.status === 'processing'
                          ? say(
                              'bookingUx.receiptProcessingHint',
                              'Your time is reserved. We’re updating your host’s calendar, and this page updates by itself.'
                            )
                          : ''}
              </p>
              <p class="mt-4 text-xs leading-relaxed text-ink-muted">
                {bookingAbandoned(r().booking)
                  ? say(
                      'bookingUx.receiptKeepLinkCancel',
                      'Keep this private link to cancel your booking.'
                    )
                  : say(
                      'bookingUx.receiptKeepLink',
                      'Keep this private link to reschedule or cancel your booking.'
                    )}
              </p>
              <Show
                when={
                  r().booking.status === 'confirmed' ||
                  r().booking.status === 'pending' ||
                  bookingAbandoned(r().booking)
                }
              >
                <div class="mt-6 flex flex-wrap gap-2 border-t border-edge-muted pt-6">
                  <Show when={r().booking.status !== 'failed'}>
                    <Button
                      variant="secondary"
                      disabled={busy()}
                      onClick={() => {
                        setConfirm(false);
                        setRescheduling(true);
                      }}
                    >
                      {say('bookingUx.receiptReschedule', 'Reschedule')}
                    </Button>
                  </Show>
                  <Button
                    variant="secondary"
                    disabled={busy()}
                    onClick={() => {
                      setRescheduling(false);
                      setConfirm(true);
                    }}
                  >
                    {say('bookingUx.receiptCancel', 'Cancel booking')}
                  </Button>
                  <Show when={confirm()}>
                    <Button
                      variant="secondary"
                      disabled={busy()}
                      onClick={() => fireAndForget(cancel(), 'scheduling')}
                    >
                      {busy()
                        ? say('bookingUx.receiptCancelling', 'Cancelling…')
                        : say(
                            'bookingUx.receiptConfirmCancel',
                            'Confirm cancellation'
                          )}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy()}
                      onClick={() => setConfirm(false)}
                    >
                      {say('bookingUx.receiptKeep', 'Keep booking')}
                    </Button>
                  </Show>
                </div>
              </Show>
              <Show
                when={
                  rescheduling() &&
                  (r().booking.status === 'pending' ||
                    r().booking.status === 'confirmed')
                }
              >
                <div
                  ref={(form) => {
                    // The form opens below the buttons, often past the fold
                    // on a phone; bring it into view.
                    if (quickWins())
                      queueMicrotask(() =>
                        form.scrollIntoView?.({
                          block: 'nearest',
                          behavior: 'smooth',
                        })
                      );
                  }}
                >
                  <RescheduleForm
                    load={props.loadSlots}
                    submit={async (start) => {
                      setError('');
                      setBusy(true);
                      try {
                        await props.reschedule(start);
                        setRescheduling(false);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    onCancel={() => setRescheduling(false)}
                  />
                </div>
              </Show>
              <Show when={error() && r().booking.status !== 'cancelled'}>
                <p role="alert" class="mt-4 text-sm text-failure">
                  {error()}
                </p>
              </Show>
            </>
          )}
        </Show>
      </div>
      <p class="mt-7 text-center text-xs text-ink-muted">
        {t('schedulingGuest.poweredBy')}
      </p>
    </main>
  );
}
