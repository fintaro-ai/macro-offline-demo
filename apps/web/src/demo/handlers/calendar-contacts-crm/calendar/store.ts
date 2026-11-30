/**
 * Reads and writes over the calendar rows that several routes share: the
 * viewer's calendars and events (holidays included), event lookup, the
 * realtime nudge, and the week shift that keeps the seeded weeks current.
 */
import type { Link } from '@service-email/generated/schemas/link';
import { EMAIL_LINKS_TABLE } from '../../../seed/auth';
import { emitGateway } from '../../../runtime/ws/gateway';
import { ids } from '../../../store/ids';
import { registerLoadHook } from '../../../store/hooks';
import type { DemoStore } from '../../../store/store';
import { type DemoViewer, viewerOf } from '../shared/people';
import {
  addDays,
  daysBetween,
  mondayOf,
  todayIn,
  utcToLocal,
} from '../shared/time';
import { findHoliday, holidayEvents } from './holidays';
import {
  CALENDAR_KV,
  type CalendarEventRow,
  type CalendarRow,
  calendarsTable,
  eventsTable,
  shiftTiming,
  teamOutOfOfficeTable,
} from './model';
import { shiftRecurrenceLines } from './recurrence';

/** The id of the inbox a calendar syncs through, as the email links list it. */
export function linkIdFor(store: DemoStore, calendar: CalendarRow): string {
  const links = store.table<Link & { id: string }>(EMAIL_LINKS_TABLE);
  const byAddress = links.list(
    (link) => link.email_address.toLowerCase() === calendar.emailAddress
  )[0];
  return byAddress?.id ?? ids.uuid(`email-link:${calendar.emailLinkKey}`);
}

export function viewerCalendars(
  store: DemoStore,
  viewer: DemoViewer
): CalendarRow[] {
  return calendarsTable(store)
    .list((calendar) => calendar.ownerId === viewer.userId)
    .sort((a, b) => a.position - b.position);
}

export function primaryCalendar(
  store: DemoStore,
  viewer: DemoViewer
): CalendarRow | undefined {
  const calendars = viewerCalendars(store, viewer);
  return calendars.find((calendar) => calendar.isPrimary) ?? calendars[0];
}

function holidayCalendar(
  store: DemoStore,
  viewer: DemoViewer
): CalendarRow | undefined {
  return viewerCalendars(store, viewer).find(
    (calendar) => calendar.isSubscription
  );
}

/** The viewer's stored events plus the holidays of `years`. */
export function visibleEvents(
  store: DemoStore,
  viewer: DemoViewer,
  years: readonly number[]
): CalendarEventRow[] {
  const calendarIds = new Set(
    viewerCalendars(store, viewer).map((calendar) => calendar.id)
  );
  const stored = eventsTable(store).list((event) =>
    calendarIds.has(event.calendarId)
  );
  const holidays = holidayCalendar(store, viewer);
  if (!holidays) return stored;
  return [
    ...stored,
    ...holidayEvents(
      years,
      store.locale,
      holidays.id,
      viewer.userId,
      store.world.seededAt
    ),
  ];
}

/** An event the viewer can see by id (holidays included). */
export function findEvent(
  store: DemoStore,
  viewer: DemoViewer,
  id: string,
  now: Date
): CalendarEventRow | undefined {
  const stored = eventsTable(store).get(id);
  if (stored) return stored;
  const holidays = holidayCalendar(store, viewer);
  return holidays
    ? findHoliday(id, now, store.locale, holidays.id, viewer.userId)
    : undefined;
}

/** Tells every open view to refetch, as a provider sync does after a write. */
export function nudgeCalendar(
  store: DemoStore,
  extra: Record<string, unknown> = {}
): void {
  const viewer = viewerOf(store);
  const calendar = viewer ? primaryCalendar(store, viewer) : undefined;
  if (!calendar) return;
  emitGateway({
    type: 'refresh_calendar',
    data: JSON.stringify({
      event: 'synced',
      link_id: linkIdFor(store, calendar),
      ...extra,
    }),
  });
}

/** Years an instant range touches, in the demo's zone. */
export function yearsBetween(startMs: number, endMs: number): number[] {
  const first = Math.floor(utcToLocal(startMs).day / 10_000);
  const last = Math.floor(utcToLocal(endMs).day / 10_000);
  const years: number[] = [];
  for (let year = first; year <= last && years.length < 5; year++) {
    years.push(year);
  }
  return years;
}

// --- keeping the seeded weeks current ------------------------------------

/** Rows of other tables that hold calendar days (bookings), registered by their owner. */
const WEEK_SHIFTERS: ((store: DemoStore, days: number) => void)[] = [];

export function registerCalendarWeekShift(
  shift: (store: DemoStore, days: number) => void
): void {
  WEEK_SHIFTERS.push(shift);
}

function shiftEvent(row: CalendarEventRow, days: number): CalendarEventRow {
  const exceptions: CalendarEventRow['exceptions'] = {};
  for (const [key, exception] of Object.entries(row.exceptions)) {
    const day = Number(key);
    const moved = Number.isInteger(day) ? String(addDays(day, days)) : key;
    exceptions[moved] = exception.timing
      ? { ...exception, timing: shiftTiming(exception.timing, days) }
      : exception;
  }
  return {
    ...row,
    timing: shiftTiming(row.timing, days),
    recurrence: shiftRecurrenceLines(row.recurrence, days),
    exceptions,
  };
}

/**
 * Moves every calendar day by whole weeks when the demo is opened in a
 * later week than its calendar was written for, so this week always holds
 * this week's meetings, on the same weekdays and at the same times.
 */
registerLoadHook((store) => {
  try {
    const anchor = store.kv.get<number>(CALENDAR_KV.weekAnchor);
    if (typeof anchor !== 'number') return;
    const monday = mondayOf(todayIn(new Date()));
    const days = daysBetween(anchor, monday);
    if (days === 0 || days % 7 !== 0) return;
    const events = eventsTable(store);
    for (const row of events.list()) events.upsert(shiftEvent(row, days));
    const absences = teamOutOfOfficeTable(store);
    for (const row of absences.list()) {
      absences.upsert({ ...row, timing: shiftTiming(row.timing, days) });
    }
    for (const shift of WEEK_SHIFTERS) shift(store, days);
    store.kv.set(CALENDAR_KV.weekAnchor, monday);
  } catch (error) {
    console.error('[demo] calendar weeks could not be moved', error);
  }
});
