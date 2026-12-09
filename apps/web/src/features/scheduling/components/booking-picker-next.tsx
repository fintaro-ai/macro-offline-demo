import {
  defaultGuestTimeZone,
  guestTwelveHour,
  guestWeekStart,
} from '@app/demo/booking/guest-defaults';
import { formatLocale, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import CaretLeft from '@icon/system/regular/caret-left.svg';
import CaretRight from '@icon/system/regular/caret-right.svg';
import Globe from '@icon/system/regular/globe.svg';
import MapPin from '@icon/system/regular/map-pin.svg';
import Timer from '@icon/system/regular/timer.svg';
import VideoCamera from '@icon/system/regular/video-camera.svg';
import { Button, cn, Spinner, Tabs } from '@ui';
import {
  type Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { match } from 'ts-pattern';
import { shiftAvailabilityMonth } from '../core/availability-month';
import {
  formatDayHeading,
  formatTimeRange,
  zoneLabel,
} from '../core/booking-display';
import {
  type DayPart,
  firstOpenDay,
  formatSlotTime,
  groupSlotsByDayPart,
  monthGrid,
  moveDay,
  prefersTwelveHour,
  weekdayHeaders,
  weekStartsOn,
} from '../core/booking-slots';
import type { BookingReceipt, PublicEvent, PublicProfile } from '../core/types';
import {
  type BookingSource,
  createBookingFlow,
  type FinishState,
} from '../primitives/booking-flow';
import { Field, TextArea, TextInput, TimeZoneInput } from './fields';

/** Days searched for a first or next open day before giving up. */
const OPEN_DAY_SEARCH_DAYS = 30;

type Clock = '12h' | '24h';

function finishTitle(state: FinishState) {
  return match(state)
    .with('resending', () => t('bookingUx.finishingTitle'))
    .with('slow', () => t('bookingUx.slowTitle'))
    .with('paused', () => t('bookingUx.pausedTitle'))
    .exhaustive();
}

function finishHint(state: FinishState) {
  return match(state)
    .with('resending', () => t('bookingUx.finishingHint'))
    .with('slow', () => t('bookingUx.slowHint'))
    .with('paused', () => t('bookingUx.pausedHint'))
    .exhaustive();
}

function dayPartLabel(part: DayPart) {
  return match(part)
    .with('morning', () => t('bookingUx.morning'))
    .with('afternoon', () => t('bookingUx.afternoon'))
    .with('evening', () => t('bookingUx.evening'))
    .exhaustive();
}

function placeOf(event: PublicEvent): {
  label: string;
  icon: Component<{ class?: string }>;
} {
  if (event.macroCall)
    return { label: t('bookingUx.placeMacroCall'), icon: VideoCamera };
  if (event.googleMeet)
    return { label: t('bookingUx.placeVideo'), icon: VideoCamera };
  return { label: event.location || t('bookingUx.placeMeeting'), icon: MapPin };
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

function formatDay(day: string, style: 'full' | 'medium') {
  return new Intl.DateTimeFormat(formatLocale(), {
    timeZone: 'UTC',
    dateStyle: style,
  }).format(new Date(`${day}T00:00:00Z`));
}

function formatMonth(month: string) {
  return new Intl.DateTimeFormat(formatLocale(), {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${month}-01T00:00:00Z`));
}

function SummaryRow(props: {
  icon: Component<{ class?: string }>;
  children: string;
}) {
  return (
    <p class="flex min-w-0 items-center gap-2">
      <props.icon class="size-4 shrink-0 text-ink-muted" />
      <span class="min-w-0 break-words">{props.children}</span>
    </p>
  );
}

function SlotSkeleton() {
  return (
    <div role="status" aria-label={t('bookingUx.checkingCalendars')}>
      <div class="skeleton-shimmer mb-3 h-3 w-20 rounded-full bg-skeleton" />
      <div class="grid grid-cols-2 gap-2 @lg/booking-content:grid-cols-1">
        <For each={[0, 1, 2, 3, 4, 5]}>
          {() => <div class="skeleton-shimmer h-9 rounded-lg bg-skeleton" />}
        </For>
      </div>
    </div>
  );
}

/**
 * Books one event, with the refinements behind `enableBookingQuickWins`: the
 * first open day picked on arrival, a localized month the arrow keys walk,
 * times grouped by part of day on a 12- or 24-hour clock, and a jump to the
 * next open day from a full one. Same flow and props as `BookingPicker`.
 */
export function BookingPickerNext(props: {
  profile: PublicProfile;
  event: PublicEvent;
  source: BookingSource;
  onReceipt: (receipt: BookingReceipt) => void;
  preview?: boolean;
  guest?: { email?: string };
}) {
  const flow = createBookingFlow(props.source, props.profile.id);
  const [held, setHeld] = createSignal<PublicEvent>();
  const event = () => held() ?? props.event;
  const eventId = createMemo(() => event().id);
  const locked = () => flow.submitting() || flow.finishing();
  const [date, setDate] = createSignal('');
  const [zone, setZone] = createSignal(defaultGuestTimeZone());
  const [clock, setClock] = createSignal<Clock>(
    guestTwelveHour(prefersTwelveHour(formatLocale())) ? '12h' : '24h'
  );
  const [name, setName] = createSignal('');
  const [email, setEmail] = createSignal(props.guest?.email ?? '');
  const [answers, setAnswers] = createSignal<Record<string, string>>({});
  // `searching` while looking for an open day; `none` once the search found none.
  const [search, setSearch] = createSignal<'idle' | 'searching' | 'none'>(
    'idle'
  );
  let searchGeneration = 0;
  let grid: HTMLDivElement | undefined;
  let times: HTMLDivElement | undefined;
  let zoneField: HTMLDivElement | undefined;
  let zoneFieldNarrow: HTMLDivElement | undefined;
  let timesList: HTMLDivElement | undefined;
  let disposed = false;
  onCleanup(() => {
    disposed = true;
  });

  const today = () => zonedDay(zone());
  const currentMonth = () => today().slice(0, 7);
  const [month, setMonth] = createSignal(currentMonth());
  // The demo's weeks start on Monday in either language (`guestWeekStart`).
  const weekStart = () => guestWeekStart(weekStartsOn(formatLocale()));
  const days = () => monthGrid(`${month()}-01`, weekStart());
  const headers = () => weekdayHeaders(formatLocale(), weekStart());
  const groups = () => groupSlotsByDayPart(flow.slots(), zone());
  const zoneText = () => zoneLabel(zone(), formatLocale());
  const [descriptionOpen, setDescriptionOpen] = createSignal(false);
  // On narrow widths the zone field leaves the intro card, which would push
  // the calendar below the fold, and opens beside the times on request.
  const [zoneOpen, setZoneOpen] = createSignal(false);
  // The times list scrolls beside the month; a fade at its foot tells the
  // guest that more times wait below.
  const [moreBelow, setMoreBelow] = createSignal(false);
  const updateMoreBelow = () => {
    if (!timesList) return setMoreBelow(false);
    setMoreBelow(
      timesList.scrollHeight - timesList.scrollTop - timesList.clientHeight > 4
    );
  };
  const longDescription = () => (event().description ?? '').length > 140;
  const rangeOf = (startsAt: string) => {
    const endsAt =
      flow.slots().find((slot) => slot.startsAt === startsAt)?.endsAt ??
      new Date(
        Date.parse(startsAt) + event().durationMinutes * 60_000
      ).toISOString();
    return formatTimeRange(startsAt, endsAt, {
      timeZone: zone(),
      locale: formatLocale(),
      hourCycle: clock() === '12h' ? 'h12' : 'h23',
    });
  };
  const slotTime = (startsAt: string) =>
    formatSlotTime(startsAt, {
      timeZone: zone(),
      locale: formatLocale(),
      twelveHour: clock() === '12h',
    });

  const shiftMonth = (by: number) =>
    setMonth(shiftAvailabilityMonth(`${month()}-01`, by).slice(0, 7));

  const choose = (value: string) => {
    searchGeneration++;
    setSearch('idle');
    setDate(value);
    setMonth(value.slice(0, 7));
    fireAndForget(flow.chooseDate(event().id, value, zone()), 'scheduling');
  };

  /** Looks ahead from `from` for a day with free times. */
  const findOpenDay = async (from: string) => {
    const generation = ++searchGeneration;
    const id = event().id;
    const timeZone = zone();
    setSearch('searching');
    const found = await firstOpenDay(
      from,
      OPEN_DAY_SEARCH_DAYS,
      async (day) => {
        try {
          return await props.source.slots(props.profile.id, id, day, timeZone);
        } catch {
          return [];
        }
      },
      () => disposed || generation !== searchGeneration
    );
    if (disposed || generation !== searchGeneration) return undefined;
    setSearch(found ? 'idle' : 'none');
    return found?.day;
  };

  const openFirstDay = async () => {
    setDate('');
    const day = await findOpenDay(today());
    if (day && !date()) choose(day);
  };

  const jumpToNextOpenDay = async () => {
    const from = date();
    if (!from) return;
    const day = await findOpenDay(moveDay(from, 'ArrowRight') ?? from);
    if (day) choose(day);
  };

  onMount(() => fireAndForget(openFirstDay(), 'scheduling'));
  createEffect(
    on(
      eventId,
      () => {
        setAnswers({});
        flow.reset();
        fireAndForget(openFirstDay(), 'scheduling');
      },
      { defer: true }
    )
  );

  const focusDay = (day: string) => {
    if (day.slice(0, 7) !== month()) setMonth(day.slice(0, 7));
    queueMicrotask(() =>
      grid?.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)?.focus()
    );
  };

  const onGridKey = (e: KeyboardEvent) => {
    const from = (e.target as HTMLElement).dataset.day;
    if (!from) return;
    const to = moveDay(from, e.key);
    if (!to) return;
    e.preventDefault();
    if (to < today()) return;
    focusDay(to);
  };

  const pickSlot = (startsAt: string) => flow.select(startsAt);

  const changeZone = () => {
    // The intro card's field is hidden on narrow widths (display: none).
    const beside = zoneField?.offsetParent !== null;
    if (!beside) setZoneOpen(true);
    const field = beside ? zoneField : zoneFieldNarrow;
    queueMicrotask(() => {
      field?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      field
        ?.querySelector<HTMLElement>('button, input, [role="combobox"]')
        ?.focus();
    });
  };

  const zoneControl = () => (
    <Field label={t('bookingUx.yourTimeZone')}>
      <TimeZoneInput
        value={zone()}
        disabled={locked()}
        onChange={(value) => {
          setZone(value);
          setMonth(currentMonth());
          flow.reset();
          fireAndForget(openFirstDay(), 'scheduling');
        }}
      />
    </Field>
  );

  const showTimesOnNarrow = () => {
    if (!times || times.offsetTop === 0) return;
    times.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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

  const submitLabel = () => {
    if (props.preview) return t('bookingUx.previewOff');
    if (flow.finishState() === 'paused') return t('bookingUx.tryAgain');
    if (flow.finishing()) return t('bookingUx.finishingBooking');
    if (flow.submitting()) return t('bookingUx.booking');
    return event().requiresConfirmation
      ? t('bookingUx.requestBooking')
      : t('bookingUx.confirmBooking');
  };

  const place = () => placeOf(event());

  return (
    <section
      data-booking-picker="next"
      class="@container overflow-hidden rounded-2xl border border-edge-muted bg-surface-1 text-ink"
    >
      <div class="grid @3xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside class="border-b border-edge-muted bg-surface-0 p-5 @md:p-7 @3xl:border-r @3xl:border-b-0">
          <div class="@3xl:sticky @3xl:top-6">
            <p class="text-sm text-ink-muted">{props.profile.name}</p>
            <h2 class="mt-2 break-words text-2xl font-semibold tracking-tight">
              {event().title}
            </h2>
            <div class="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm @3xl:flex-col">
              <SummaryRow icon={Timer}>
                {t('bookingUx.duration', { count: event().durationMinutes })}
              </SummaryRow>
              <SummaryRow icon={place().icon}>{place().label}</SummaryRow>
              <SummaryRow icon={Globe}>{zoneText()}</SummaryRow>
            </div>
            <Show when={event().description}>
              <p
                class={cn(
                  'mt-5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-muted',
                  !descriptionOpen() && 'line-clamp-3 @3xl:line-clamp-none'
                )}
              >
                {event().description}
              </p>
              <Show when={longDescription()}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="mt-1 -ml-2 touch:min-h-[44px] @3xl:hidden"
                  aria-expanded={descriptionOpen()}
                  onClick={() => setDescriptionOpen(!descriptionOpen())}
                >
                  {descriptionOpen()
                    ? t('bookingUx.descriptionLess')
                    : t('bookingUx.descriptionMore')}
                </Button>
              </Show>
            </Show>
            <Show when={flow.selected()}>
              {(selected) => (
                <div class="mt-6 rounded-lg bg-accent-bg p-3 text-sm">
                  <p class="text-xs font-medium text-ink-muted">
                    {t('bookingUx.selectedTime')}
                  </p>
                  <p class="mt-2 font-medium">
                    {t('bookingUx.selectedRange', {
                      day: formatDayHeading(date(), formatLocale()),
                      range: rangeOf(selected()),
                    })}
                  </p>
                  <p class="mt-1 break-words text-xs text-ink-muted">
                    {zoneText()}
                  </p>
                </div>
              )}
            </Show>
            <div ref={zoneField} class="mt-6 hidden @3xl:block">
              {zoneControl()}
            </div>
          </div>
        </aside>
        <div class="min-w-0">
          <ol
            aria-label={t('bookingUx.progress')}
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
              {t('bookingUx.stepDateTime')}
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
              {t('bookingUx.stepDetails')}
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
                    <CaretLeft class="size-3.5" />
                    {t('bookingUx.chooseAnotherTime')}
                  </Button>
                  <div>
                    <h3 class="text-lg font-semibold">
                      {t('bookingUx.detailsHeading')}
                    </h3>
                    <p class="mt-1 text-sm text-ink-muted">
                      {t('bookingUx.detailsHint')}
                    </p>
                  </div>
                  <Field label={t('bookingUx.name')}>
                    <TextInput
                      required
                      disabled={locked()}
                      autocomplete="name"
                      value={name()}
                      onInput={(e) => setName(e.currentTarget.value)}
                    />
                  </Field>
                  <Field label={t('bookingUx.email')}>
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
                      <Field
                        label={
                          q.required
                            ? q.label
                            : `${q.label} ${t('bookingUx.optionalSuffix')}`
                        }
                      >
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
                    {submitLabel()}
                  </Button>
                  <p class="text-xs leading-relaxed text-ink-muted">
                    {t('bookingUx.sharedWithHosts')}
                  </p>
                </form>
              }
            >
              <h3 class="text-lg font-semibold">
                {t('bookingUx.selectHeading')}
              </h3>
              <p class="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
                <span class="min-w-0 break-words">
                  {t('bookingUx.timesInZone', { zone: zoneText() })}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="touch:min-h-[44px]"
                  disabled={locked()}
                  onClick={changeZone}
                >
                  {t('bookingUx.changeZone')}
                </Button>
              </p>
              <Show when={zoneOpen()}>
                <div ref={zoneFieldNarrow} class="mt-3 max-w-sm @3xl:hidden">
                  {zoneControl()}
                </div>
              </Show>
              <div class="mt-6 grid gap-6 @lg/booking-content:grid-cols-[minmax(240px,1fr)_200px]">
                <div class="min-w-0">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-sm font-medium capitalize">
                      {formatMonth(month())}
                    </span>
                    <div class="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        class="touch:min-h-[44px]"
                        disabled={month() === currentMonth() && !date()}
                        onClick={() => {
                          setMonth(currentMonth());
                          focusDay(today());
                        }}
                      >
                        {t('bookingUx.today')}
                      </Button>
                      <Button
                        aria-label={t('bookingUx.previousMonth')}
                        tooltip={t('bookingUx.previousMonth')}
                        type="button"
                        variant="ghost"
                        size="icon-md"
                        class="touch:min-h-[44px] touch:min-w-[44px]"
                        disabled={month() <= currentMonth()}
                        onClick={() => shiftMonth(-1)}
                      >
                        <CaretLeft class="size-4" />
                      </Button>
                      <Button
                        aria-label={t('bookingUx.nextMonth')}
                        tooltip={t('bookingUx.nextMonth')}
                        type="button"
                        variant="ghost"
                        size="icon-md"
                        class="touch:min-h-[44px] touch:min-w-[44px]"
                        onClick={() => shiftMonth(1)}
                      >
                        <CaretRight class="size-4" />
                      </Button>
                    </div>
                  </div>
                  <div
                    ref={grid}
                    role="group"
                    aria-label={t('bookingUx.chooseDate')}
                    class="mt-3 grid grid-cols-7 gap-1 touch:gap-0"
                    onKeyDown={onGridKey}
                  >
                    <For each={headers()}>
                      {(day) => (
                        <abbr
                          title={day.long}
                          class="py-2 text-center text-xs text-ink-muted no-underline"
                        >
                          {day.short}
                        </abbr>
                      )}
                    </For>
                    <For each={days()}>
                      {(day) => {
                        const outside = () => day.slice(0, 7) !== month();
                        const selected = () => date() === day;
                        return (
                          <Button
                            type="button"
                            data-day={day}
                            variant={selected() ? 'primary' : 'ghost'}
                            class={cn(
                              'relative h-auto w-full aspect-square @lg/booking-content:aspect-auto @lg/booking-content:h-11',
                              outside() && !selected() && 'text-ink-muted/60'
                            )}
                            aria-pressed={selected()}
                            aria-current={day === today() ? 'date' : undefined}
                            disabled={day < today() || locked()}
                            tabindex={
                              selected() ||
                              (!date() && day === today()) ||
                              (!days().includes(date()) &&
                                day === `${month()}-01`)
                                ? 0
                                : -1
                            }
                            aria-label={formatDay(day, 'full')}
                            onClick={() => {
                              choose(day);
                              showTimesOnNarrow();
                            }}
                          >
                            {Number(day.slice(8))}
                            <Show when={day === today()}>
                              <span
                                aria-hidden="true"
                                class={cn(
                                  'absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full',
                                  selected() ? 'bg-current' : 'bg-accent'
                                )}
                              />
                            </Show>
                          </Button>
                        );
                      }}
                    </For>
                  </div>
                </div>
                <div
                  ref={times}
                  class="border-t border-edge-muted pt-5 @lg/booking-content:border-t-0 @lg/booking-content:border-l @lg/booking-content:pl-5 @lg/booking-content:pt-0"
                >
                  <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h4 class="text-sm font-medium">
                      <Show
                        when={date()}
                        fallback={t('bookingUx.availableTimes')}
                      >
                        {formatDayHeading(date(), formatLocale())}
                      </Show>
                    </h4>
                    <Tabs
                      aria-label={t('bookingUx.clockFormat')}
                      size="xs"
                      value={clock()}
                      onChange={setClock}
                      options={[
                        { value: '12h', label: t('bookingUx.twelveHour') },
                        { value: '24h', label: t('bookingUx.twentyFourHour') },
                      ]}
                    />
                  </div>
                  <Switch>
                    <Match when={search() === 'searching' && !date()}>
                      <p class="mb-3 text-xs text-ink-muted">
                        {t('bookingUx.findingFirstDay')}
                      </p>
                      <SlotSkeleton />
                    </Match>
                    <Match when={search() === 'none' && !date()}>
                      <p class="text-sm leading-relaxed text-ink-muted">
                        {t('bookingUx.noTimesSoon', {
                          count: OPEN_DAY_SEARCH_DAYS,
                        })}
                      </p>
                    </Match>
                    <Match when={!date()}>
                      <p class="text-sm leading-relaxed text-ink-muted">
                        {t('bookingUx.chooseDateHint')}
                      </p>
                    </Match>
                    <Match when={flow.loading()}>
                      <SlotSkeleton />
                    </Match>
                    <Match when={flow.slots().length === 0 && !flow.error()}>
                      <div class="rounded-lg bg-surface-0 p-4 text-sm">
                        <p class="font-medium">{t('bookingUx.noTimesOnDay')}</p>
                        <Switch>
                          <Match when={search() === 'searching'}>
                            <p
                              role="status"
                              class="mt-2 flex items-center gap-2 text-ink-muted"
                            >
                              <Spinner decorative size="sm" />
                              {t('bookingUx.searchingNext')}
                            </p>
                          </Match>
                          <Match when={search() === 'none'}>
                            <p class="mt-2 text-ink-muted">
                              {t('bookingUx.noTimesSoon', {
                                count: OPEN_DAY_SEARCH_DAYS,
                              })}
                            </p>
                          </Match>
                          <Match when={true}>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              class="mt-3 h-auto min-h-8 w-full whitespace-normal py-1.5"
                              onClick={() =>
                                fireAndForget(jumpToNextOpenDay(), 'scheduling')
                              }
                            >
                              {t('bookingUx.jumpToNext')}
                              <CaretRight class="size-3.5" />
                            </Button>
                          </Match>
                        </Switch>
                      </div>
                    </Match>
                    <Match when={true}>
                      <div
                        ref={(el) => {
                          timesList = el;
                          queueMicrotask(updateMoreBelow);
                        }}
                        data-times-more-below={moreBelow() || undefined}
                        onScroll={updateMoreBelow}
                        class={cn(
                          'flex flex-col gap-4 @lg/booking-content:-mx-1 @lg/booking-content:max-h-[26rem] @lg/booking-content:overflow-y-auto @lg/booking-content:px-1 @lg/booking-content:pb-1',
                          moreBelow() &&
                            '@lg/booking-content:[mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)]'
                        )}
                      >
                        <p role="status" class="sr-only">
                          {t('bookingUx.slotsAvailable', {
                            count: flow.slots().length,
                            day: formatDayHeading(date(), formatLocale()),
                          })}
                        </p>
                        <For each={groups()}>
                          {(group) => (
                            <div>
                              <p class="mb-2 text-xs font-medium text-ink-muted">
                                {dayPartLabel(group.part)}
                              </p>
                              <div class="grid grid-cols-2 gap-2 @lg/booking-content:grid-cols-1">
                                <For each={group.slots}>
                                  {(slot) => (
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      data-booking-slot={slot.startsAt}
                                      class="tabular-nums touch:min-h-[44px]"
                                      aria-label={t('bookingUx.slotLabel', {
                                        time: slotTime(slot.startsAt),
                                      })}
                                      onClick={() => pickSlot(slot.startsAt)}
                                    >
                                      {slotTime(slot.startsAt)}
                                    </Button>
                                  )}
                                </For>
                              </div>
                            </div>
                          )}
                        </For>
                      </div>
                    </Match>
                  </Switch>
                </div>
              </div>
            </Show>
          </div>
        </div>
      </div>
    </section>
  );
}
