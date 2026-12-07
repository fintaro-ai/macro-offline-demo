/**
 * When a teammate is busy, as far as the signed-in person can tell: the
 * meetings on calendars they can see that the teammate organizes or
 * attends, the teammate's out-of-office time, and the bookings the teammate
 * hosts. Team availability, the team calendar and booking links read it, so
 * a collective link offers only times every host has free.
 */
import type { DemoStore } from '../../../store/store';
import { bookingsTable } from '../scheduling/model';
import type { DemoViewer } from '../shared/people';
import { localToUtcMs } from '../shared/time';
import {
  type CalendarEventRow,
  occurrencesOf,
  teamOutOfOfficeTable,
  timingEndMs,
  timingStartMs,
} from './model';

export type BusySpan = { start: number; end: number };

/** The demo's user ids are `macro|<email>`. */
export function emailOfUser(userId: string): string {
  return userId.replace(/^macro\|/, '');
}

/** Whether `userId` takes part in `row` (the viewer's own events count too). */
export function attendsEvent(
  row: CalendarEventRow,
  userId: string,
  viewer: DemoViewer
): boolean {
  const email = emailOfUser(userId);
  return (
    row.organizerEmail === email ||
    row.attendees.some(
      (attendee) => attendee.email === email && attendee.response !== 'declined'
    ) ||
    (userId === viewer.userId && row.attendees.length === 0)
  );
}

/** Timed, opaque meetings `userId` takes part in, between `fromMs` and `toMs`. */
export function eventBusy(
  rows: readonly CalendarEventRow[],
  userId: string,
  viewer: DemoViewer,
  fromMs: number,
  toMs: number
): BusySpan[] {
  const busy: BusySpan[] = [];
  for (const row of rows) {
    if (row.transparency === 'transparent') continue;
    if (!attendsEvent(row, userId, viewer)) continue;
    for (const occurrence of occurrencesOf(row, fromMs, toMs)) {
      if (occurrence.timing.allDay) continue;
      busy.push({
        start: timingStartMs(occurrence.timing),
        end: timingEndMs(occurrence.timing),
      });
    }
  }
  return busy;
}

/** A teammate's out-of-office time between `fromMs` and `toMs`. */
export function absenceBusy(
  store: DemoStore,
  userId: string,
  fromMs: number,
  toMs: number
): BusySpan[] {
  return teamOutOfOfficeTable(store)
    .list((row) => row.ownerId === userId)
    .map((row) => ({
      start: timingStartMs(row.timing),
      end: timingEndMs(row.timing),
    }))
    .filter((span) => span.end > fromMs && span.start < toMs);
}

/**
 * Bookings `userId` hosts between `fromMs` and `toMs`. The viewer's own
 * bookings that are on their calendar already count there instead.
 */
export function bookingBusy(
  store: DemoStore,
  userId: string,
  viewer: DemoViewer | undefined,
  fromMs: number,
  toMs: number,
  ignoreBooking?: string
): BusySpan[] {
  const busy: BusySpan[] = [];
  for (const booking of bookingsTable(store).list()) {
    if (booking.id === ignoreBooking || !booking.hosts.includes(userId))
      continue;
    if (booking.status === 'cancelled' || booking.status === 'failed') continue;
    if (userId === viewer?.userId && booking.calendarEventId) continue;
    const start = localToUtcMs(booking.day, booking.start, booking.timeZone);
    const end = localToUtcMs(booking.day, booking.end, booking.timeZone);
    if (end <= fromMs || start >= toMs) continue;
    busy.push({ start, end });
  }
  return busy;
}
