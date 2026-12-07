import {
  defaultGuestTimeZone,
  guestHourCycle,
  guestWeekStart,
} from '@app/demo/booking/guest-defaults';
import { formatLocale, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { Button, Spinner } from '@ui';
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  Show,
} from 'solid-js';
import { match } from 'ts-pattern';
import {
  availabilityMonth,
  shiftAvailabilityMonth,
} from '../core/availability-month';
import { monthGrid } from '../core/booking-slots';
import {
  type BookingReceipt,
  meetingPlaceLabel,
  type PublicEvent,
  type PublicProfile,
  weekdayName,
} from '../core/types';
import {
  type BookingSource,
  createBookingFlow,
  type FinishState,
} from '../primitives/booking-flow';
import { Field, TextArea, TextInput, TimeZoneInput } from './fields';

function finishTitle(state: FinishState) {
  return match(state)
    .with('resending', () => t('schedulingGuest.finishingTitle'))
    .with('slow', () => t('schedulingGuest.slowTitle'))
    .with('paused', () => t('schedulingGuest.pausedTitle'))
    .exhaustive();
}

function finishHint(state: FinishState) {
  return match(state)
    .with('resending', () => t('schedulingGuest.finishingHint'))
    .with('slow', () => t('schedulingGuest.slowHint'))
    .with('paused', () => t('schedulingGuest.pausedHint'))
    .exhaustive();
}

/** Guest-local calendar day, zero-padded, without shifting across time zones. */
function zonedDay(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function dayLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(formatLocale(), {
    timeZone: 'UTC',
    dateStyle: 'full',
  });
}

function monthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(formatLocale(), {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Books one event: date and time selection, attendee details, and submission.
 * Sized by its own container, so it fits a page card or a form column.
 */
export function BookingPicker(props: {
  profile: PublicProfile;
  event: PublicEvent;
  source: BookingSource;
  onReceipt: (receipt: BookingReceipt) => void;
  /** Shows real availability but never books: an author's preview. */
  preview?: boolean;
  /** Prefills the attendee's details, e.g. for a signed-in guest. */
  guest?: { email?: string };
}) {
  const flow = createBookingFlow(props.source, props.profile.id);
  // An in-flight or finishing request stays on its own event until resolved,
  // so a retry never books an event other than the one on screen.
  const [held, setHeld] = createSignal<PublicEvent>();
  const event = () => held() ?? props.event;
  // Memoized so a refetched copy of the same event keeps the selection.
  const eventId = createMemo(() => event().id);
  const locked = () => flow.submitting() || flow.finishing();
  const [date, setDate] = createSignal('');
  const [zone, setZone] = createSignal(defaultGuestTimeZone());
  const [name, setName] = createSignal('');
  const [email, setEmail] = createSignal(props.guest?.email ?? '');
  const [answers, setAnswers] = createSignal<Record<string, string>>({});
  createEffect(
    on(
      eventId,
      () => {
        setDate('');
        setAnswers({});
        flow.reset();
      },
      { defer: true }
    )
  );
  const today = () => zonedDay(zone());
  const currentMonth = () => today().slice(0, 7);
  const [month, setMonth] = createSignal(currentMonth());
  const shiftMonth = (by: number) =>
    setMonth(shiftAvailabilityMonth(`${month()}-01`, by).slice(0, 7));
  // Complete weeks, including the neighboring month, so a week that crosses
  // the boundary stays selectable.
  // The demo's weeks start on Monday (`guestWeekStart`), Macro's on Sunday.
  const weekStart = guestWeekStart();
  const days = () =>
    weekStart === 0
      ? availabilityMonth(`${month()}-01`)
      : monthGrid(`${month()}-01`, weekStart);
  const choose = (value: string) => {
    setDate(value);
    fireAndForget(flow.chooseDate(event().id, value, zone()), 'scheduling');
  };
  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (props.preview) return;
    const booking = event();
    setHeld(booking);
    await flow.submit(booking.id, {
      name: name(),
      email: email(),
      answers: answers(),
      timeZone: zone(),
    });
    const receipt = flow.receipt();
    if (receipt) props.onReceipt(receipt);
    if (!flow.finishing()) setHeld(undefined);
  };
  return (
    <section class="@container overflow-hidden rounded-2xl border border-edge-muted bg-surface-1 text-ink">
      <div class="grid @3xl:grid-cols-[260px_minmax(0,1fr)]">
        <aside class="border-b border-edge-muted bg-surface-0 p-5 @md:p-7 @3xl:border-r @3xl:border-b-0">
          <p class="text-sm text-ink-muted">{props.profile.name}</p>
          <h2 class="mt-2 text-2xl font-semibold tracking-tight">
            {event().title}
          </h2>
          <div class="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-muted @3xl:flex-col">
            <p>
              {t('scheduling.amountMinutes', {
                count: event().durationMinutes,
              })}
            </p>
            <p>{meetingPlaceLabel(event())}</p>
          </div>
          <Show when={event().description}>
            <p class="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-ink-muted">
              {event().description}
            </p>
          </Show>
          <Show when={flow.selected()}>
            {(selected) => (
              <div class="mt-6 rounded-lg bg-accent-bg p-3 text-sm">
                <p class="text-xs font-medium text-ink-muted">
                  {t('schedulingGuest.selectedTime')}
                </p>
                <p class="mt-2 font-medium">
                  {new Date(selected()).toLocaleString(formatLocale(), {
                    timeZone: zone(),
                    dateStyle: 'full',
                    timeStyle: 'short',
                    ...guestHourCycle(),
                  })}
                </p>
              </div>
            )}
          </Show>
          <div class="mt-6">
            <Field label={t('schedulingGuest.yourTimeZone')}>
              <TimeZoneInput
                value={zone()}
                disabled={locked()}
                onChange={(value) => {
                  setZone(value);
                  setMonth(currentMonth());
                  setDate('');
                  flow.reset();
                }}
              />
            </Field>
          </div>
        </aside>
        <div class="min-w-0">
          <ol
            aria-label={t('schedulingGuest.bookingProgress')}
            class="flex items-center gap-5 border-b border-edge-muted px-5 py-4 text-xs @md:px-7"
          >
            <li
              aria-current={!flow.selected() ? 'step' : undefined}
              class={
                flow.selected() ? 'text-ink-muted' : 'font-medium text-ink'
              }
            >
              <span aria-hidden="true" class="mr-2">
                1.
              </span>
              {t('schedulingGuest.stepDateTime')}
            </li>
            <li
              aria-current={flow.selected() ? 'step' : undefined}
              class={
                flow.selected() ? 'font-medium text-ink' : 'text-ink-muted'
              }
            >
              <span aria-hidden="true" class="mr-2">
                2.
              </span>
              {t('schedulingGuest.yourDetails')}
            </li>
          </ol>
          <div class="@container/booking-content p-5 @md:p-7">
            <Show when={flow.error()}>
              <p
                role="alert"
                class="mb-5 rounded-lg bg-surface-0 p-3 text-sm text-failure"
              >
                {flow.error()}
              </p>
            </Show>
            <Show when={flow.finishState()}>
              {(state) => (
                <div
                  role="status"
                  class="mb-5 flex items-start gap-3 rounded-lg bg-surface-0 p-3 text-sm"
                >
                  <Show when={state() !== 'paused'}>
                    <Spinner decorative size="sm" class="mt-0.5" />
                  </Show>
                  <div>
                    <p class="font-medium">{finishTitle(state())}</p>
                    <p class="mt-1 text-ink-muted">{finishHint(state())}</p>
                  </div>
                </div>
              )}
            </Show>
            <Show
              when={!flow.selected()}
              fallback={
                <form
                  class="mx-auto flex max-w-lg flex-col gap-5"
                  onSubmit={(e) => fireAndForget(submit(e), 'scheduling')}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    class="self-start"
                    onClick={flow.back}
                    disabled={locked()}
                  >
                    {t('schedulingGuest.chooseAnotherTime')}
                  </Button>
                  <div>
                    <h3 class="text-lg font-semibold">
                      {t('schedulingGuest.yourDetails')}
                    </h3>
                    <p class="mt-1 text-sm text-ink-muted">
                      {t('schedulingGuest.tellHost')}
                    </p>
                  </div>
                  <Field label={t('schedulingGuest.name')}>
                    <TextInput
                      required
                      disabled={locked()}
                      autocomplete="name"
                      value={name()}
                      onInput={(e) => setName(e.currentTarget.value)}
                    />
                  </Field>
                  <Field label={t('schedulingGuest.emailAddress')}>
                    <TextInput
                      type="email"
                      disabled={locked()}
                      required
                      autocomplete="email"
                      value={email()}
                      onInput={(e) => setEmail(e.currentTarget.value)}
                    />
                  </Field>
                  <For each={event().questions}>
                    {(q) => (
                      <Field label={`${q.label}${q.required ? ' *' : ''}`}>
                        <TextArea
                          disabled={locked()}
                          required={q.required}
                          value={answers()[q.id] ?? ''}
                          onInput={(e) =>
                            setAnswers({
                              ...answers(),
                              [q.id]: e.currentTarget.value,
                            })
                          }
                        />
                      </Field>
                    )}
                  </For>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={
                      (locked() && flow.finishState() !== 'paused') ||
                      props.preview
                    }
                  >
                    {props.preview
                      ? t('schedulingGuest.previewOff')
                      : flow.finishState() === 'paused'
                        ? t('schedulingGuest.tryAgain')
                        : flow.finishing()
                          ? t('schedulingGuest.finishingBooking')
                          : flow.submitting()
                            ? t('schedulingGuest.booking')
                            : event().requiresConfirmation
                              ? t('schedulingGuest.requestBooking')
                              : t('schedulingGuest.confirmBooking')}
                  </Button>
                  <p class="text-xs leading-relaxed text-ink-muted">
                    {t('schedulingGuest.sharedWithHosts')}
                  </p>
                </form>
              }
            >
              <h3 class="text-lg font-semibold">
                {t('schedulingGuest.selectDateTime')}
              </h3>
              <p class="mt-1 text-sm text-ink-muted">
                {t('schedulingGuest.timesInYourZone')}
              </p>
              <div class="mt-6 grid gap-6 @lg/booking-content:grid-cols-[minmax(220px,1fr)_160px]">
                <div class="min-w-0">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-sm font-medium">
                      {monthLabel(month())}
                    </span>
                    <div class="flex gap-1">
                      <Button
                        aria-label={t('schedulingGuest.previousMonth')}
                        tooltip={t('schedulingGuest.previousMonth')}
                        type="button"
                        variant="ghost"
                        disabled={month() <= currentMonth()}
                        onClick={() => shiftMonth(-1)}
                      >
                        ‹
                      </Button>
                      <Button
                        aria-label={t('schedulingGuest.nextMonth')}
                        tooltip={t('schedulingGuest.nextMonth')}
                        type="button"
                        variant="ghost"
                        onClick={() => shiftMonth(1)}
                      >
                        ›
                      </Button>
                    </div>
                  </div>
                  <div class="mt-3 grid grid-cols-7 gap-1">
                    <For
                      each={[0, 1, 2, 3, 4, 5, 6].map(
                        (index) => (index + weekStart) % 7
                      )}
                    >
                      {(day) => (
                        <span class="py-2 text-center text-xs text-ink-muted">
                          {weekdayName(day, 'narrow')}
                        </span>
                      )}
                    </For>
                    <For each={days()}>
                      {(day) => (
                        <Button
                          type="button"
                          variant={date() === day ? 'secondary' : 'ghost'}
                          class="h-auto w-full aspect-square"
                          aria-pressed={date() === day}
                          disabled={day < today()}
                          aria-label={dayLabel(day)}
                          onClick={() => choose(day)}
                        >
                          {Number(day.slice(8))}
                        </Button>
                      )}
                    </For>
                  </div>
                </div>
                <div class="border-t border-edge-muted pt-5 @lg/booking-content:border-t-0 @lg/booking-content:border-l @lg/booking-content:pl-5 @lg/booking-content:pt-0">
                  <Show
                    when={date()}
                    fallback={
                      <p class="text-sm leading-relaxed text-ink-muted">
                        {t('schedulingGuest.chooseDateForTimes')}
                      </p>
                    }
                  >
                    <div class="mb-3 flex items-center justify-between gap-1">
                      <h4 class="text-sm font-medium">
                        {t('schedulingGuest.availableTimes')}
                      </h4>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => choose(date())}
                      >
                        {t('schedulingGuest.refresh')}
                      </Button>
                    </div>
                    <Show
                      when={!flow.loading()}
                      fallback={
                        <p role="status" class="text-sm text-ink-muted">
                          {t('schedulingGuest.checkingCalendars')}
                        </p>
                      }
                    >
                      <div class="grid grid-cols-2 gap-2 @lg/booking-content:grid-cols-1">
                        <For
                          each={flow.slots()}
                          fallback={
                            <Show when={!flow.error()}>
                              <p class="col-span-full text-sm leading-relaxed text-ink-muted">
                                {t('schedulingGuest.noTimesChooseAnother')}
                              </p>
                            </Show>
                          }
                        >
                          {(slot) => (
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() => flow.select(slot.startsAt)}
                            >
                              {new Date(slot.startsAt).toLocaleTimeString(
                                formatLocale(),
                                {
                                  timeZone: zone(),
                                  hour: 'numeric',
                                  minute: '2-digit',
                                  ...guestHourCycle(),
                                }
                              )}
                            </Button>
                          )}
                        </For>
                      </div>
                    </Show>
                  </Show>
                </div>
              </div>
            </Show>
          </div>
        </div>
      </div>
    </section>
  );
}
