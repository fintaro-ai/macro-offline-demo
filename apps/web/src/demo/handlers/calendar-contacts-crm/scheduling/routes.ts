/**
 * Booking links on `/calendar/scheduling/…`: the host's settings and
 * bookings (approve, cancel, attendance) and the public booking page (free
 * slots from the schedule minus the host's busy calendar, booking, the
 * receipt, rescheduling and cancelling). A booking lands on the host's
 * calendar like an invitation would, and what a guest does reaches the
 * host's open Scheduling and Calendar views like the server's push.
 */
import type {
  AvailabilitySchedule,
  BookingAttendance,
  BookingRequest,
  EventType,
  SchedulingProfile,
} from '@app/features/scheduling/core/types';
import { refreshBookingViews } from '../../../booking/refresh';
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
import { absenceBusy, bookingBusy, eventBusy } from '../calendar/team-busy';
import { viewerOf } from '../shared/people';
import {
  addDays,
  DEMO_TIME_ZONE,
  isoDate,
  knownTimeZone,
  localToUtcMs,
  minutesOf,
  mondayOf,
  parseIsoDate,
  timeOfMinutes,
  todayIn,
  utcToLocal,
} from '../shared/time';
import {
  type Busy,
  freeSlots,
  type HostBusy,
  roundRobinHost,
  type Slot,
} from './availability';
import { applyBookingEffects } from './booking-effects';
import { isHolidayFor, withHolidays } from './holidays';
import {
  type BookingRow,
  bookingEventRow,
  bookingLocation,
  bookingsTable,
  eventTypeOf,
  type ProfileRow,
  profileFor,
  profileOwner,
  profilesTable,
  toBooking,
  toProfile,
} from './model';
import {
  closedByRule,
  isRuleDate,
  refreshScheduleRules,
  scheduleRules,
} from './schedule-rules';

function viewerScope(
  ctx: DemoCtx
): { owner: string; userId: string } | undefined {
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

/**
 * Each host's busy times: the signed-in host's calendars that count for
 * availability (their bookings are on them), every host's bookings that
 * are not on that calendar, and teammates' meetings the viewer can see and
 * their out-of-office time.
 */
function hostBusy(
  store: DemoStore,
  hosts: readonly string[],
  fromMs: number,
  toMs: number,
  ignoreBooking?: string
): HostBusy {
  const viewer = viewerOf(store);
  const busy: HostBusy = Object.fromEntries(
    hosts.map((host) => [host, [] as Busy[]])
  );
  if (viewer && busy[viewer.userId]) {
    const counting = new Set(
      calendarsTable(store)
        .list(
          (calendar) =>
            calendar.ownerId === viewer.userId &&
            calendar.contributesToAvailability
        )
        .map((calendar) => calendar.id)
    );
    for (const row of visibleEvents(
      store,
      viewer,
      yearsBetween(fromMs, toMs)
    )) {
      if (!counting.has(row.calendarId) || row.transparency === 'transparent')
        continue;
      if (
        ignoreBooking &&
        row.id === bookingsTable(store).get(ignoreBooking)?.calendarEventId
      )
        continue;
      const self = row.attendees.find(
        (attendee) => attendee.email === viewer.email
      );
      if (self?.response === 'declined') continue;
      for (const occurrence of occurrencesOf(row, fromMs, toMs)) {
        if (occurrence.timing.allDay && row.eventType !== 'out_of_office')
          continue;
        busy[viewer.userId]!.push({
          start: timingStartMs(occurrence.timing),
          end: timingEndMs(occurrence.timing),
        });
      }
    }
  }
  // Teammates' meetings the viewer can see, their bookings and time off.
  // A booking being moved does not block itself (co-hosts attend its event).
  const movingEvent = ignoreBooking
    ? bookingsTable(store).get(ignoreBooking)?.calendarEventId
    : undefined;
  const rows =
    viewer && hosts.some((host) => host !== viewer.userId)
      ? visibleEvents(store, viewer, yearsBetween(fromMs, toMs)).filter(
          (row) => row.id !== movingEvent
        )
      : [];
  for (const host of hosts) {
    busy[host]!.push(
      ...bookingBusy(store, host, viewer, fromMs, toMs, ignoreBooking)
    );
    if (!viewer || host === viewer.userId) continue;
    busy[host]!.push(
      ...eventBusy(rows, host, viewer, fromMs, toMs),
      ...absenceBusy(store, host, fromMs, toMs)
    );
  }
  return busy;
}

function scheduleOf(
  profile: SchedulingProfile,
  eventType: EventType
): AvailabilitySchedule | undefined {
  return (
    profile.schedules.find((entry) => entry.id === eventType.scheduleId) ??
    profile.schedules.find((entry) => entry.id === profile.defaultScheduleId) ??
    profile.schedules[0]
  );
}

function slotsFor(
  store: DemoStore,
  profile: SchedulingProfile,
  eventType: EventType,
  date: string,
  guestZone: string,
  now: Date,
  ignoreBooking?: string
): Slot[] {
  const schedule = scheduleOf(profile, eventType);
  const wanted = parseIsoDate(date);
  if (!schedule || wanted === undefined) return [];
  const zone = knownTimeZone(schedule.timeZone);
  const fromMs = localToUtcMs(addDays(wanted, -2), '00:00', zone);
  const toMs = localToUtcMs(addDays(wanted, 3), '00:00', zone);
  const booked = bookingsTable(store).list(
    (row) =>
      row.eventTypeId === eventType.id &&
      row.id !== ignoreBooking &&
      row.status !== 'cancelled' &&
      row.status !== 'failed'
  );
  const rules = scheduleRules(store);
  return freeSlots({
    schedule,
    eventType,
    date,
    guestTimeZone: guestZone,
    nowMs: now.getTime(),
    busy: hostBusy(store, eventType.hosts, fromMs, toMs, ignoreBooking),
    bookedOn: (day) =>
      booked.filter(
        (row) =>
          utcToLocal(localToUtcMs(row.day, row.start, row.timeZone), zone)
            .day === day
      ).length,
  }).filter(
    // A yearly closure holds even when the host removed its days off.
    (slot) =>
      !closedByRule(
        rules,
        schedule.id,
        utcToLocal(Date.parse(slot.startsAt), zone).day
      )
  );
}

/** The free slot that starts at `startMs`, looked up on the guest's day. */
function slotAt(
  store: DemoStore,
  profile: SchedulingProfile,
  eventType: EventType,
  startMs: number,
  guestZone: string,
  now: Date,
  ignoreBooking?: string
): Slot | undefined {
  const guest = knownTimeZone(guestZone);
  return slotsFor(
    store,
    profile,
    eventType,
    isoDate(utcToLocal(startMs, guest).day),
    guest,
    now,
    ignoreBooking
  ).find((slot) => Date.parse(slot.startsAt) === startMs);
}

/** Who hosts a booking in `slot`: the least-booked free host for round robin. */
function bookingHosts(
  store: DemoStore,
  eventType: EventType,
  slot: Slot
): string[] {
  if (eventType.mode !== 'roundRobin') return eventType.hosts;
  const load = (host: string) =>
    bookingsTable(store).list(
      (row) =>
        row.eventTypeId === eventType.id &&
        row.status !== 'cancelled' &&
        row.hosts.includes(host)
    ).length;
  const host = roundRobinHost(slot.hosts, eventType.hosts, load);
  return host ? [host] : eventType.hosts.slice(0, 1);
}

// --- bookings ----------------------------------------------------------------

/** Guests see when, not who: hosts stay on the server's side. */
function publicSlot(slot: Slot) {
  return { startsAt: slot.startsAt, endsAt: slot.endsAt };
}

function receipt(row: BookingRow) {
  return {
    booking: toBooking(row),
    token: row.token,
    scheduleTimeZone: row.timeZone,
  };
}

/** Puts a booking on the host's primary calendar (or moves/cancels it there). */
function syncBookingEvent(store: DemoStore, row: BookingRow): string | null {
  const viewer = viewerOf(store);
  const calendar = viewer ? primaryCalendar(store, viewer) : undefined;
  if (!viewer || !calendar) return row.calendarEventId;
  // Teammates' bookings go to their own calendars, which the demo does not keep.
  if (row.status === 'cancelled' || !row.hosts.includes(viewer.userId)) {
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

function bookingFromToken(
  ctx: DemoCtx,
  token: string | null | undefined
): BookingRow | undefined {
  const row = bookingsTable(ctx.store).get(ctx.params.id ?? '');
  if (!row || !token || row.token !== token) return undefined;
  return row;
}

function bearer(ctx: DemoCtx): string | undefined {
  const header = ctx.headers.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : undefined;
}

function moveBooking(
  store: DemoStore,
  row: BookingRow,
  startsAt: string,
  now: Date
): BookingRow | 'taken' | undefined {
  const startMs = Date.parse(startsAt);
  if (Number.isNaN(startMs)) return undefined;
  const found = eventTypeOf(store, row.profileId, row.eventTypeId);
  if (
    found &&
    !slotAt(
      store,
      found.profile,
      found.eventType,
      startMs,
      row.guestTimeZone,
      now,
      row.id
    )
  ) {
    return 'taken';
  }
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
  refreshBookingViews(store);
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
      return row
        ? receipt(row)
        : status(404, { message: 'Booking not found.' });
    });

    // --- the public booking page (no sign-in) -----------------------------

    r.get('/scheduling/public/bookings/:id', (ctx) => {
      const row = bookingFromToken(ctx, bearer(ctx));
      return row
        ? receipt(row)
        : status(404, { message: 'Booking not found.' });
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
        ).map(publicSlot),
      };
    });

    r.post('/scheduling/public/bookings/:id/reschedule', async (ctx) => {
      const body = await ctx.json<{ token?: string; startsAt?: string }>();
      const row = bookingFromToken(ctx, body?.token);
      if (!row) return status(404, { message: 'Booking not found.' });
      const moved = moveBooking(
        ctx.store,
        row,
        body?.startsAt ?? '',
        ctx.now()
      );
      if (moved === 'taken') {
        return status(409, {
          message: 'This time was just taken. Choose another.',
        });
      }
      return moved
        ? receipt(moved)
        : status(400, { message: 'Choose a time.' });
    });

    r.post('/scheduling/public/bookings/:id/cancel', async (ctx) => {
      const body = await ctx.json<{ token?: string }>();
      const row = bookingFromToken(ctx, body?.token);
      if (!row) return status(404, { message: 'Booking not found.' });
      const next: BookingRow = { ...row, status: 'cancelled' };
      next.calendarEventId = syncBookingEvent(ctx.store, next);
      bookingsTable(ctx.store).upsert(next);
      refreshBookingViews(ctx.store);
      return { booking: toBooking(next) };
    });

    r.get('/scheduling/public/:profileId', (ctx) => {
      const profile = profilesTable(ctx.store).get(ctx.params.profileId ?? '');
      if (!profile)
        return status(404, { message: 'This booking page does not exist.' });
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
      const found = eventTypeOf(
        ctx.store,
        ctx.params.profileId ?? '',
        ctx.params.eventId ?? ''
      );
      if (!found)
        return status(404, { message: 'This booking link does not exist.' });
      return {
        slots: slotsFor(
          ctx.store,
          found.profile,
          found.eventType,
          ctx.query.get('date') ?? isoDate(utcToLocal(ctx.now().getTime()).day),
          ctx.query.get('timeZone') ?? DEMO_TIME_ZONE,
          ctx.now()
        ).map(publicSlot),
      };
    });

    r.post('/scheduling/public/:profileId/:eventId/book', async (ctx) => {
      const found = eventTypeOf(
        ctx.store,
        ctx.params.profileId ?? '',
        ctx.params.eventId ?? ''
      );
      if (!found)
        return status(404, { message: 'This booking link does not exist.' });
      const body = await ctx.json<BookingRequest>();
      const startMs = Date.parse(body?.startsAt ?? '');
      if (
        !body?.name?.trim() ||
        !body.email?.includes('@') ||
        Number.isNaN(startMs)
      ) {
        return status(400, { message: 'Enter your name, email and a time.' });
      }
      const existing = bookingsTable(ctx.store).list(
        (row) => row.id === ctx.ids.uuid(`booking-request:${body.requestId}`)
      )[0];
      if (existing) return receipt(existing);
      const { profile, eventType } = found;
      const zone = knownTimeZone(scheduleOf(profile, eventType)?.timeZone);
      const slot = slotAt(
        ctx.store,
        profile,
        eventType,
        startMs,
        body.timeZone,
        ctx.now()
      );
      if (!slot)
        return status(409, {
          message: 'This time was just taken. Choose another.',
        });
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
        hosts: bookingHosts(ctx.store, eventType, slot),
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
      // Confirmation mail, CRM contact and follow-up; none can fail the booking.
      applyBookingEffects(ctx.store, row);
      refreshBookingViews(ctx.store);
      return receipt(row);
    });
  },
  'calendar-contacts-crm'
);

// Bookings and dated exceptions (time off) move with the calendar's weeks;
// public holidays and yearly closures stay on their dates, and the coming
// year's are added. A schedule whose rule leaves out holidays gets none.
registerCalendarWeekShift((store, days) => {
  const table = bookingsTable(store);
  for (const row of table.list())
    table.upsert({ ...row, day: addDays(row.day, days) });
  const from = addDays(mondayOf(todayIn(new Date())), -7);
  const rules = scheduleRules(store);
  const profiles = profilesTable(store);
  for (const profile of profiles.list()) {
    profiles.upsert({
      ...profile,
      schedules: profile.schedules.map((schedule) => {
        const rule = rules[schedule.id];
        const shifted = {
          ...schedule,
          overrides: schedule.overrides
            .map((override) => {
              const day = parseIsoDate(override.date);
              return day === undefined ||
                isHolidayFor(schedule, override.date) ||
                isRuleDate(rule, override.date)
                ? override
                : { ...override, date: isoDate(addDays(day, days)) };
            })
            // One exception per date (time off moved onto a holiday).
            .filter(
              (override, index, all) =>
                all.findIndex((other) => other.date === override.date) === index
            ),
        };
        return rule?.holidays === false ? shifted : withHolidays(shifted, from);
      }),
    });
  }
  refreshScheduleRules(store, new Date());
});
