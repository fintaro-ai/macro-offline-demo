/**
 * Booking links on `/calendar/scheduling/…`: the host's settings and
 * bookings (approve, cancel, attendance) and the public booking page (free
 * slots from the schedule minus the host's busy calendar, booking, the
 * receipt, rescheduling and cancelling). A booking lands on the host's
 * calendar like an invitation would.
 */
import type {
  AvailabilitySchedule,
  BookingAttendance,
  BookingRequest,
  EventType,
  SchedulingProfile,
} from '@app/features/scheduling/core/types';
import { status } from '../../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../../runtime/router';
import { ids } from '../../../store/ids';
import type { DemoStore } from '../../../store/store';
import {
  calendarsTable,
  eventsTable,
  occurrencesOf,
  timingEndMs,
  timingStartMs,
} from '../calendar/model';
import {
  nudgeCalendar,
  primaryCalendar,
  registerCalendarWeekShift,
  visibleEvents,
  yearsBetween,
} from '../calendar/store';
import { viewerOf } from '../shared/people';
import {
  addDays,
  type DayNumber,
  DEMO_TIME_ZONE,
  isoDate,
  knownTimeZone,
  localToUtcMs,
  minutesOf,
  parseIsoDate,
  timeOfMinutes,
  utcToLocal,
} from '../shared/time';
import {
  bookingEventRow,
  type BookingRow,
  bookingsTable,
  eventTypeOf,
  type ProfileRow,
  profileFor,
  profileOwner,
  profilesTable,
  toBooking,
  toProfile,
} from './model';

const MINUTE = 60_000;

function viewerScope(ctx: DemoCtx): { owner: string; userId: string } | undefined {
  const viewer = viewerOf(ctx.store);
  if (!viewer) return undefined;
  return {
    owner: profileOwner(viewer.userId, ctx.query.get('teamId')),
    userId: viewer.userId,
  };
}

function emptyProfile(ctx: DemoCtx, owner: string, name: string): ProfileRow {
  return {
    id: ctx.ids.uuid(`scheduling-profile:${owner}`),
    owner,
    name,
    description: '',
    schedules: [],
    defaultScheduleId: null,
    eventTypes: [],
    revision: 0,
  };
}

// --- availability ------------------------------------------------------------

/** Windows (local minutes) a schedule offers on a day. */
function windowsOn(schedule: AvailabilitySchedule, day: DayNumber): [number, number][] {
  const override = schedule.overrides.find((entry) => parseIsoDate(entry.date) === day);
  const source =
    override?.windows ??
    schedule.weekly.find((entry) => entry.day === weekdaySunday0(day))?.windows ??
    [];
  return source.map((window) => [minutesOf(window.start), minutesOf(window.end)]);
}

function weekdaySunday0(day: DayNumber): number {
  const [year, month, date] = [Math.floor(day / 10_000), Math.floor(day / 100) % 100, day % 100];
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay();
}

type Busy = { start: number; end: number };

/** The hosts' busy times: calendars that count for availability, plus bookings. */
function busyTimes(
  store: DemoStore,
  fromMs: number,
  toMs: number,
  ignoreBooking?: string
): Busy[] {
  const viewer = viewerOf(store);
  const busy: Busy[] = [];
  if (viewer) {
    const counting = new Set(
      calendarsTable(store)
        .list((calendar) => calendar.ownerId === viewer.userId && calendar.contributesToAvailability)
        .map((calendar) => calendar.id)
    );
    for (const row of visibleEvents(store, viewer, yearsBetween(fromMs, toMs))) {
      if (!counting.has(row.calendarId) || row.transparency === 'transparent') continue;
      const self = row.attendees.find((attendee) => attendee.email === viewer.email);
      if (self?.response === 'declined') continue;
      for (const occurrence of occurrencesOf(row, fromMs, toMs)) {
        if (occurrence.timing.allDay && row.eventType !== 'out_of_office') continue;
        busy.push({
          start: timingStartMs(occurrence.timing),
          end: timingEndMs(occurrence.timing),
        });
      }
    }
  }
  for (const booking of bookingsTable(store).list()) {
    if (booking.id === ignoreBooking) continue;
    if (booking.status === 'cancelled' || booking.status === 'failed') continue;
    if (booking.calendarEventId) continue; // already on the calendar
    busy.push({
      start: localToUtcMs(booking.day, booking.start, booking.timeZone),
      end: localToUtcMs(booking.day, booking.end, booking.timeZone),
    });
  }
  return busy;
}

function slotsFor(
  store: DemoStore,
  profile: SchedulingProfile,
  eventType: EventType,
  date: string,
  guestZone: string,
  now: Date,
  ignoreBooking?: string
): { startsAt: string; endsAt: string }[] {
  const schedule =
    profile.schedules.find((entry) => entry.id === eventType.scheduleId) ??
    profile.schedules[0];
  const wanted = parseIsoDate(date);
  if (!schedule || wanted === undefined) return [];
  const zone = knownTimeZone(schedule.timeZone);
  const guest = knownTimeZone(guestZone);
  const earliest = now.getTime() + eventType.noticeMinutes * MINUTE;
  const latest = now.getTime() + eventType.horizonDays * 86_400_000;
  const fromMs = localToUtcMs(addDays(wanted, -1), '00:00', zone);
  const toMs = localToUtcMs(addDays(wanted, 2), '00:00', zone);
  const busy = busyTimes(store, fromMs, toMs, ignoreBooking);
  const duration = eventType.durationMinutes * MINUTE;
  const before = eventType.beforeMinutes * MINUTE;
  const after = eventType.afterMinutes * MINUTE;
  const step = Math.max(5, eventType.intervalMinutes || eventType.durationMinutes) * MINUTE;
  const perDay = new Map<DayNumber, number>();
  const slots: { startsAt: string; endsAt: string }[] = [];
  for (const day of [addDays(wanted, -1), wanted, addDays(wanted, 1)]) {
    for (const [startMinutes, endMinutes] of windowsOn(schedule, day)) {
      const windowStart = localToUtcMs(day, timeOfMinutes(startMinutes), zone);
      const windowEnd = localToUtcMs(day, timeOfMinutes(endMinutes), zone);
      for (let start = windowStart; start + duration <= windowEnd; start += step) {
        const end = start + duration;
        if (start < earliest || start > latest) continue;
        if (utcToLocal(start, guest).day !== wanted) continue;
        const clash = busy.some(
          (entry) => entry.start < end + after && entry.end > start - before
        );
        if (clash) continue;
        const count = perDay.get(day) ?? 0;
        if (eventType.dailyLimit && count >= eventType.dailyLimit) continue;
        perDay.set(day, count + 1);
        slots.push({
          startsAt: new Date(start).toISOString(),
          endsAt: new Date(end).toISOString(),
        });
      }
    }
  }
  return slots;
}

// --- bookings ----------------------------------------------------------------

function receipt(row: BookingRow) {
  return { booking: toBooking(row), token: row.token, scheduleTimeZone: row.timeZone };
}

function bookingLocation(eventType: EventType, id: string): string {
  if (eventType.macroCall) return `https://macro.com/app/meet/${id.replaceAll('-', '').slice(0, 20)}`;
  if (eventType.googleMeet) {
    const letters = id.replace(/[^a-z]/g, '').padEnd(10, 'q');
    return `https://meet.google.com/${letters.slice(0, 3)}-${letters.slice(3, 7)}-${letters.slice(7, 10)}`;
  }
  return eventType.location;
}

/** Puts a booking on the host's primary calendar (or moves/cancels it there). */
function syncBookingEvent(store: DemoStore, row: BookingRow): string | null {
  const viewer = viewerOf(store);
  const calendar = viewer ? primaryCalendar(store, viewer) : undefined;
  if (!viewer || !calendar) return row.calendarEventId;
  if (row.status === 'cancelled') {
    if (row.calendarEventId) eventsTable(store).remove(row.calendarEventId);
    return null;
  }
  const id = row.calendarEventId ?? ids.fresh();
  const existing = eventsTable(store).get(id);
  eventsTable(store).upsert(
    bookingEventRow(row, {
      id,
      calendarId: existing?.calendarId ?? calendar.id,
      host: viewer,
      now: new Date().toISOString(),
      existing,
    })
  );
  return id;
}

function bookingFromToken(ctx: DemoCtx, token: string | null | undefined): BookingRow | undefined {
  const row = bookingsTable(ctx.store).get(ctx.params.id ?? '');
  if (!row || !token || row.token !== token) return undefined;
  return row;
}

function bearer(ctx: DemoCtx): string | undefined {
  const header = ctx.headers.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : undefined;
}

function moveBooking(store: DemoStore, row: BookingRow, startsAt: string): BookingRow | undefined {
  const startMs = Date.parse(startsAt);
  if (Number.isNaN(startMs)) return undefined;
  const length = minutesOf(row.end) - minutesOf(row.start);
  const local = utcToLocal(startMs, row.timeZone);
  const next: BookingRow = {
    ...row,
    day: local.day,
    start: local.time,
    end: timeOfMinutes(minutesOf(local.time) + length),
    rescheduleCount: row.rescheduleCount + 1,
    rescheduledAt: new Date().toISOString(),
  };
  next.calendarEventId = syncBookingEvent(store, next);
  bookingsTable(store).upsert(next);
  nudgeCalendar(store);
  return next;
}

// --- routes ------------------------------------------------------------------

defineRoutes(
  'calendar',
  (r) => {
    r.get('/scheduling/settings', (ctx) => {
      const scope = viewerScope(ctx);
      if (!scope) return status(401, { error: 'unauthorized' });
      const profile =
        profileFor(ctx.store, scope.owner) ??
        emptyProfile(ctx, scope.owner, viewerOf(ctx.store)?.name ?? '');
      return { profile: toProfile(profile) };
    });

    r.put('/scheduling/settings', async (ctx) => {
      const scope = viewerScope(ctx);
      if (!scope) return status(401, { error: 'unauthorized' });
      const body = await ctx.json<SchedulingProfile>();
      if (!body?.id) return status(400, { message: 'A profile is required.' });
      const current = profileFor(ctx.store, scope.owner);
      if (current && current.revision !== body.revision) {
        return status(409, { message: 'The booking links changed meanwhile.' });
      }
      const row: ProfileRow = {
        ...body,
        id: current?.id ?? body.id,
        owner: scope.owner,
        revision: (current?.revision ?? 0) + 1,
      };
      profilesTable(ctx.store).upsert(row);
      return { profile: toProfile(row) };
    });

    r.get('/scheduling/bookings', (ctx) => {
      const scope = viewerScope(ctx);
      if (!scope) return status(401, { error: 'unauthorized' });
      const profile = profileFor(ctx.store, scope.owner);
      const from = Date.parse(ctx.query.get('from') ?? '');
      const to = Date.parse(ctx.query.get('to') ?? '');
      const bookings = bookingsTable(ctx.store)
        .list((row) => row.profileId === profile?.id)
        .map(toBooking)
        .filter(
          (booking) =>
            (Number.isNaN(from) || Date.parse(booking.endsAt) >= from) &&
            (Number.isNaN(to) || Date.parse(booking.startsAt) <= to)
        )
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      return { bookings };
    });

    r.post('/scheduling/bookings/:id/attendance', async (ctx) => {
      const row = bookingsTable(ctx.store).get(ctx.params.id ?? '');
      if (!row) return status(404, { message: 'Booking not found.' });
      const body = await ctx.json<{ attendance?: BookingAttendance }>();
      const updated = bookingsTable(ctx.store).update(row.id, {
        attendance: body?.attendance ?? 'attended',
      })!;
      return { booking: toBooking(updated) };
    });

    r.post('/scheduling/bookings/:id/approve', (ctx) => {
      const row = bookingsTable(ctx.store).get(ctx.params.id ?? '');
      if (!row) return status(404, { message: 'Booking not found.' });
      const next: BookingRow = { ...row, status: 'confirmed' };
      next.calendarEventId = syncBookingEvent(ctx.store, next);
      bookingsTable(ctx.store).upsert(next);
      nudgeCalendar(ctx.store);
      return { booking: toBooking(next) };
    });

    r.post('/scheduling/bookings/:id/cancel', (ctx) => {
      const row = bookingsTable(ctx.store).get(ctx.params.id ?? '');
      if (!row) return status(404, { message: 'Booking not found.' });
      const next: BookingRow = { ...row, status: 'cancelled' };
      next.calendarEventId = syncBookingEvent(ctx.store, next);
      bookingsTable(ctx.store).upsert(next);
      nudgeCalendar(ctx.store);
      return { booking: toBooking(next) };
    });

    r.get('/scheduling/bookings/:id/manage', (ctx) => {
      const row = bookingsTable(ctx.store).get(ctx.params.id ?? '');
      return row ? receipt(row) : status(404, { message: 'Booking not found.' });
    });

    // --- the public booking page (no sign-in) -----------------------------

    r.get('/scheduling/public/bookings/:id', (ctx) => {
      const row = bookingFromToken(ctx, bearer(ctx));
      return row ? receipt(row) : status(404, { message: 'Booking not found.' });
    });

    r.get('/scheduling/public/bookings/:id/slots', (ctx) => {
      const row = bookingFromToken(ctx, bearer(ctx));
      if (!row) return status(404, { message: 'Booking not found.' });
      const found = eventTypeOf(ctx.store, row.profileId, row.eventTypeId);
      if (!found) return { slots: [] };
      return {
        slots: slotsFor(
          ctx.store,
          found.profile,
          found.eventType,
          ctx.query.get('date') ?? '',
          ctx.query.get('timeZone') ?? row.guestTimeZone,
          ctx.now(),
          row.id
        ),
      };
    });

    r.post('/scheduling/public/bookings/:id/reschedule', async (ctx) => {
      const body = await ctx.json<{ token?: string; startsAt?: string }>();
      const row = bookingFromToken(ctx, body?.token);
      if (!row) return status(404, { message: 'Booking not found.' });
      const moved = moveBooking(ctx.store, row, body?.startsAt ?? '');
      return moved ? receipt(moved) : status(400, { message: 'Choose a time.' });
    });

    r.post('/scheduling/public/bookings/:id/cancel', async (ctx) => {
      const body = await ctx.json<{ token?: string }>();
      const row = bookingFromToken(ctx, body?.token);
      if (!row) return status(404, { message: 'Booking not found.' });
      const next: BookingRow = { ...row, status: 'cancelled' };
      next.calendarEventId = syncBookingEvent(ctx.store, next);
      bookingsTable(ctx.store).upsert(next);
      nudgeCalendar(ctx.store);
      return { booking: toBooking(next) };
    });

    r.get('/scheduling/public/:profileId', (ctx) => {
      const profile = profilesTable(ctx.store).get(ctx.params.profileId ?? '');
      if (!profile) return status(404, { message: 'This booking page does not exist.' });
      return {
        profile: {
          id: profile.id,
          name: profile.name,
          description: profile.description,
          eventTypes: profile.eventTypes
            .filter((eventType) => eventType.enabled)
            .map((eventType) => ({
              id: eventType.id,
              title: eventType.title,
              slug: eventType.slug,
              description: eventType.description,
              durationMinutes: eventType.durationMinutes,
              location: eventType.location,
              macroCall: eventType.macroCall,
              googleMeet: eventType.googleMeet,
              questions: eventType.questions,
              requiresConfirmation: eventType.requiresConfirmation,
              mode: eventType.mode,
            })),
        },
      };
    });

    r.get('/scheduling/public/:profileId/:eventId/slots', (ctx) => {
      const found = eventTypeOf(ctx.store, ctx.params.profileId ?? '', ctx.params.eventId ?? '');
      if (!found) return status(404, { message: 'This booking link does not exist.' });
      return {
        slots: slotsFor(
          ctx.store,
          found.profile,
          found.eventType,
          ctx.query.get('date') ?? isoDate(utcToLocal(ctx.now().getTime()).day),
          ctx.query.get('timeZone') ?? DEMO_TIME_ZONE,
          ctx.now()
        ),
      };
    });

    r.post('/scheduling/public/:profileId/:eventId/book', async (ctx) => {
      const found = eventTypeOf(ctx.store, ctx.params.profileId ?? '', ctx.params.eventId ?? '');
      if (!found) return status(404, { message: 'This booking link does not exist.' });
      const body = await ctx.json<BookingRequest>();
      const startMs = Date.parse(body?.startsAt ?? '');
      if (!body?.name?.trim() || !body.email?.includes('@') || Number.isNaN(startMs)) {
        return status(400, { message: 'Enter your name, email and a time.' });
      }
      const existing = bookingsTable(ctx.store).list(
        (row) => row.id === ctx.ids.uuid(`booking-request:${body.requestId}`)
      )[0];
      if (existing) return receipt(existing);
      const { profile, eventType } = found;
      const schedule =
        profile.schedules.find((entry) => entry.id === eventType.scheduleId) ??
        profile.schedules[0];
      const zone = knownTimeZone(schedule?.timeZone);
      const free = slotsFor(
        ctx.store,
        profile,
        eventType,
        isoDate(utcToLocal(startMs, knownTimeZone(body.timeZone)).day),
        body.timeZone,
        ctx.now()
      ).some((slot) => Date.parse(slot.startsAt) === startMs);
      if (!free) return status(409, { message: 'This time was just taken. Choose another.' });
      const local = utcToLocal(startMs, zone);
      const id = ctx.ids.uuid(`booking-request:${body.requestId}`);
      const row: BookingRow = {
        id,
        profileId: profile.id,
        eventTypeId: eventType.id,
        title: eventType.title,
        name: body.name.trim(),
        email: body.email.trim().toLowerCase(),
        day: local.day,
        start: local.time,
        end: timeOfMinutes(minutesOf(local.time) + eventType.durationMinutes),
        timeZone: zone,
        guestTimeZone: knownTimeZone(body.timeZone),
        hosts: eventType.hosts,
        status: eventType.requiresConfirmation ? 'pending' : 'confirmed',
        attendance: 'unknown',
        rescheduleCount: 0,
        rescheduledAt: null,
        location: bookingLocation(eventType, id),
        answers: body.answers ?? {},
        questionLabels: Object.fromEntries(
          eventType.questions.map((question) => [question.id, question.label])
        ),
        token: ctx.ids.fresh(),
        calendarEventId: null,
        createdAt: ctx.now().toISOString(),
      };
      row.calendarEventId = syncBookingEvent(ctx.store, row);
      bookingsTable(ctx.store).insert(row);
      nudgeCalendar(ctx.store);
      return receipt(row);
    });
  },
  'calendar-contacts-crm'
);

// Bookings move with the calendar's weeks.
registerCalendarWeekShift((store, days) => {
  const table = bookingsTable(store);
  for (const row of table.list()) table.upsert({ ...row, day: addDays(row.day, days) });
});
