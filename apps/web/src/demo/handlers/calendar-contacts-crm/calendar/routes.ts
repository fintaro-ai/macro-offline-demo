/**
 * The calendar's REST surface: the calendar list and its settings on the
 * calendar service, event writes (create, edit, drag, delete, RSVP, guests,
 * copies, join requests), and the occurrence reads, team absences, team
 * availability, .ics downloads and mention previews on document storage.
 * Every write nudges open views with `refresh_calendar`, as a provider sync
 * does.
 */
import type { AttendeeResponseStatus } from '@service-calendar/generated/schemas/attendeeResponseStatus';
import type { CalendarJoinRequest } from '@service-calendar/generated/schemas/calendarJoinRequest';
import type { CreateCalendarEventRequest } from '@service-calendar/generated/schemas/createCalendarEventRequest';
import type { InviteCalendarEventGuestsRequest } from '@service-calendar/generated/schemas/inviteCalendarEventGuestsRequest';
import type { RsvpCalendarEventRequest } from '@service-calendar/generated/schemas/rsvpCalendarEventRequest';
import type { UpdateCalendarEventRequest } from '@service-calendar/generated/schemas/updateCalendarEventRequest';
import type { CalendarMentionPreviewItem } from '@service-storage/generated/schemas/calendarMentionPreviewItem';
import type { CalendarMentionPreviewRequest } from '@service-storage/generated/schemas/calendarMentionPreviewRequest';
import type { CalendarOccurrenceItem } from '@service-storage/generated/schemas/calendarOccurrenceItem';
import type { TeamAvailability } from '@service-storage/generated/schemas/teamAvailability';
import type { TeamAvailabilityRequest } from '@service-storage/generated/schemas/teamAvailabilityRequest';
import type { TeamCalendarItem } from '@service-storage/generated/schemas/teamCalendarItem';
import type { TeamCalendarPage } from '@service-storage/generated/schemas/teamCalendarPage';
import type { TeamOutOfOfficeItem } from '@service-storage/generated/schemas/teamOutOfOfficeItem';
import { bytes, json, noContent, status } from '../../../runtime/reply';
import {
  type DemoCtx,
  definePlaceholderRoutes,
  defineRoutes,
} from '../../../runtime/router';
import { scheduleDemoEvent } from '../../../runtime/timing';
import { demoMeetingUrl } from '../../../seed/calendar-contacts-crm/meeting-link';
import { DEMO_DOMAIN, DEMO_PEOPLE, DEMO_TEAM } from '../../../seed/world';
import { macroUserId } from '../../../store/ids';
import { type DemoViewer, personByEmail, viewerOf } from '../shared/people';
import { addDays, DEMO_TIME_ZONE, daysBetween } from '../shared/time';
import {
  type AttendeeRow,
  CALENDAR_KV,
  type CalendarEventRow,
  type CalendarTiming,
  calendarsTable,
  eventsTable,
  eventTimeToTiming,
  joinRequestsTable,
  type Occurrence,
  occurrenceDayOf,
  occurrenceKeyOf,
  occurrencesOf,
  teamOutOfOfficeTable,
  timingEndMs,
  timingOnDay,
  timingStartMs,
  timingToEventTime,
  toCalendarEvent,
  toOccurrenceItem,
  toVisibleCalendar,
  viewerEvents,
} from './model';
import { parseRecurrence, untilBefore, withUntil } from './recurrence';
import {
  findEvent,
  linkIdFor,
  nudgeCalendar,
  primaryCalendar,
  viewerCalendars,
  visibleEvents,
  yearsBetween,
} from './store';
import { absenceBusy, bookingBusy, eventBusy } from './team-busy';

type CalendarErrorCode =
  | 'not_found'
  | 'occurrence_not_found'
  | 'read_only'
  | 'no_writable_calendar'
  | 'not_attendee'
  | 'not_organizer'
  | 'already_on_calendar'
  | 'invalid_input';

function calendarError(code: CalendarErrorCode, message: string, http = 400) {
  return status(http, { code, message });
}

function requireViewer(ctx: DemoCtx): DemoViewer | Response {
  return viewerOf(ctx.store) ?? status(401, { error: 'unauthorized' });
}

const MEET_ALPHABET = 'abcdefghijkmnopqrstuvwxyz';

function meetUrl(seed: string): string {
  let code = '';
  for (let index = 0; index < 10; index++) {
    const value = seed.charCodeAt(index % seed.length) + index * 7;
    code += MEET_ALPHABET[value % MEET_ALPHABET.length];
  }
  return demoMeetingUrl(code);
}

function macroCallUrl(seed: string): string {
  return `https://macro.com/app/meet/${seed.replaceAll('-', '').slice(0, 20)}`;
}

// --- reads -----------------------------------------------------------------

function rangeOf(ctx: DemoCtx): { startMs: number; endMs: number } | undefined {
  const start = ctx.query.get('start');
  const end = ctx.query.get('end');
  const startMs = start ? Date.parse(start) : Number.NaN;
  const endMs = end ? Date.parse(end) : Number.NaN;
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return undefined;
  return { startMs, endMs };
}

function occurrenceItems(
  ctx: DemoCtx,
  viewer: DemoViewer,
  startMs: number,
  endMs: number
): CalendarOccurrenceItem[] {
  const items: CalendarOccurrenceItem[] = [];
  for (const row of visibleEvents(
    ctx.store,
    viewer,
    yearsBetween(startMs, endMs)
  )) {
    for (const occurrence of occurrencesOf(row, startMs, endMs)) {
      items.push(toOccurrenceItem(row, occurrence, viewer));
    }
  }
  return items.sort(
    (a, b) =>
      Date.parse(startOf(a)) - Date.parse(startOf(b)) ||
      a.event.id.localeCompare(b.event.id)
  );
}

function startOf(item: CalendarOccurrenceItem): string {
  const time = item.occurrence.time;
  return time.kind === 'timed' ? time.startsAt : `${time.startDate}T00:00:00Z`;
}

/** The occurrence a request addresses (`recurrenceId`), or the event itself. */
function addressedOccurrence(
  row: CalendarEventRow,
  recurrenceId: string | null | undefined
): Occurrence | undefined {
  if (!recurrenceId || !row.recurrence.length) return undefined;
  const day = occurrenceDayOf(recurrenceId, row.timing.timeZone);
  if (day === undefined) return undefined;
  const original = timingOnDay(row.timing, day);
  const exception = row.exceptions[String(day)];
  return {
    originalDay: day,
    key: occurrenceKeyOf(original),
    timing: exception?.timing ?? original,
    exception,
    recurring: true,
  };
}

// --- writes ----------------------------------------------------------------

function attendeesFromInput(
  input: readonly { email: string; isOptional?: boolean; optional?: boolean }[],
  organizerEmail: string,
  previous: readonly AttendeeRow[] = []
): AttendeeRow[] {
  const byEmail = new Map(previous.map((entry) => [entry.email, entry]));
  const rows: AttendeeRow[] = [];
  const organizer = byEmail.get(organizerEmail);
  rows.push(
    organizer ?? {
      email: organizerEmail,
      organizer: true,
      response: 'accepted',
    }
  );
  for (const guest of input) {
    const email = guest.email.trim().toLowerCase();
    if (!email || email === organizerEmail) continue;
    if (rows.some((row) => row.email === email)) continue;
    const known = byEmail.get(email);
    rows.push({
      email,
      name: known?.name ?? personByEmail(email)?.name,
      optional: guest.isOptional ?? guest.optional ?? known?.optional ?? false,
      response: known?.response ?? 'needs_action',
    });
  }
  return rows.length > 1 ? rows : [];
}

/** Teammates answer a new invitation a few seconds later, as they would. */
function scheduleGuestReplies(ctx: DemoCtx, eventId: string): void {
  const store = ctx.store;
  scheduleDemoEvent(6_000, () => {
    const row = eventsTable(store).get(eventId);
    if (!row) return;
    let changed = false;
    const attendees = row.attendees.map((attendee, index) => {
      if (attendee.response !== 'needs_action') return attendee;
      const teammate = DEMO_PEOPLE.some(
        (person) => person.email === attendee.email
      );
      if (!teammate) return attendee;
      changed = true;
      return {
        ...attendee,
        response: (index % 4 === 3
          ? 'tentative'
          : 'accepted') as AttendeeResponseStatus,
      };
    });
    if (!changed) return;
    eventsTable(store).update(eventId, {
      attendees,
      updatedAt: new Date().toISOString(),
    });
    nudgeCalendar(store);
  });
}

function conferenceFields(
  id: string,
  conference: string | null | undefined,
  macroCall: boolean | undefined
): Pick<CalendarEventRow, 'conferenceUrl' | 'conferenceProvider'> | undefined {
  if (macroCall) {
    return { conferenceUrl: macroCallUrl(id), conferenceProvider: 'other' };
  }
  if (conference === 'google_meet' || conference === 'provider_default') {
    return { conferenceUrl: meetUrl(id), conferenceProvider: 'google_meet' };
  }
  if (conference === 'microsoft_teams') {
    return {
      conferenceUrl: demoMeetingUrl(id.replaceAll('-', '').slice(12)),
      conferenceProvider: 'microsoft_teams',
    };
  }
  if (conference === 'none') {
    return { conferenceUrl: null, conferenceProvider: null };
  }
  return undefined;
}

async function createEvent(ctx: DemoCtx): Promise<unknown> {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const body = await ctx.json<CreateCalendarEventRequest>();
  if (!body?.time || typeof body.title !== 'string') {
    return calendarError('invalid_input', 'An event needs a title and a time.');
  }
  const idempotencyKey = body.idempotencyKey ?? undefined;
  if (idempotencyKey) {
    const existing = eventsTable(ctx.store).list(
      (row) => row.icalUid === `${idempotencyKey}@${DEMO_DOMAIN}`
    )[0];
    if (existing) return toCalendarEvent(existing, viewer);
  }
  const calendars = viewerCalendars(ctx.store, viewer).filter(
    (calendar) => calendar.isWritable
  );
  const calendar =
    calendars.find((entry) => entry.id === body.calendarId) ??
    calendars.find((entry) => entry.isPrimary) ??
    calendars[0];
  if (!calendar) {
    return calendarError('no_writable_calendar', 'No writable calendar.');
  }
  const timing = eventTimeToTiming(body.time, DEMO_TIME_ZONE);
  if (!timing) return calendarError('invalid_input', 'Invalid event time.');
  const id = ctx.ids.fresh();
  const now = ctx.now().toISOString();
  const attendees = attendeesFromInput(body.attendees ?? [], viewer.email);
  const outOfOffice =
    body.outOfOffice !== undefined && body.outOfOffice !== null;
  const row: CalendarEventRow = {
    id,
    calendarId: calendar.id,
    ownerId: viewer.userId,
    title:
      body.title.trim() ||
      (ctx.locale === 'de' ? '(Ohne Titel)' : '(No title)'),
    description: body.description ?? null,
    location: body.location ?? null,
    timing,
    recurrence: body.recurrenceLines ?? [],
    attendees,
    organizerEmail: viewer.email,
    organizerName: viewer.name,
    creatorEmail: viewer.email,
    conferenceUrl: null,
    conferenceProvider: null,
    ...conferenceFields(
      id,
      body.conference ??
        (attendees.length && !body.macroCall ? undefined : 'none'),
      body.macroCall
    ),
    eventType: outOfOffice ? 'out_of_office' : 'default',
    status: 'confirmed',
    transparency:
      body.transparency ?? (timing.allDay ? 'transparent' : 'opaque'),
    visibility: body.visibility ?? 'default',
    guestPolicy: {
      canInviteOthers: body.guestPolicy?.canInviteOthers ?? true,
      canModify: body.guestPolicy?.canModify ?? false,
      canSeeOtherGuests: body.guestPolicy?.canSeeOtherGuests ?? true,
    },
    reminders: body.reminders ?? { useDefault: true, overrides: [] },
    readOnly: false,
    icalUid: `${idempotencyKey ?? id}@${DEMO_DOMAIN}`,
    sequence: 0,
    createdAt: now,
    updatedAt: now,
    exceptions: {},
  };
  eventsTable(ctx.store).insert(row);
  if (attendees.some((attendee) => attendee.response === 'needs_action')) {
    scheduleGuestReplies(ctx, id);
  }
  nudgeCalendar(ctx.store);
  return toCalendarEvent(row, viewer);
}

type ContentPatch = Partial<
  Pick<CalendarEventRow, 'title' | 'description' | 'location'>
>;

function contentPatch(body: UpdateCalendarEventRequest): ContentPatch {
  const patch: ContentPatch = {};
  if (typeof body.title === 'string') patch.title = body.title;
  if (body.description !== undefined)
    patch.description = body.description ?? null;
  if (body.location !== undefined) patch.location = body.location ?? null;
  return patch;
}

/** Applies a series-wide time change made on one occurrence (or the series). */
function seriesTiming(
  row: CalendarEventRow,
  next: CalendarTiming,
  occurrence: Occurrence | undefined
): CalendarTiming {
  if (!occurrence) return next;
  // The series moves by as many days as the edited occurrence did.
  const startDay = addDays(
    row.timing.startDay,
    daysBetween(occurrence.timing.startDay, next.startDay)
  );
  return {
    ...next,
    startDay,
    endDay: addDays(startDay, daysBetween(next.startDay, next.endDay)),
  };
}

async function updateEvent(ctx: DemoCtx): Promise<unknown> {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const id = ctx.params.id ?? '';
  const row = eventsTable(ctx.store).get(id);
  if (!row) {
    return findEvent(ctx.store, viewer, id, ctx.now())
      ? calendarError('read_only', 'This calendar is read-only.')
      : calendarError('not_found', 'Event not found.', 404);
  }
  const body = (await ctx.json<UpdateCalendarEventRequest>()) ?? {};
  const now = ctx.now().toISOString();
  const occurrence = addressedOccurrence(row, body.recurrenceId);
  const scope = body.scope ?? (occurrence ? 'this_event' : 'all');
  const timing = body.time
    ? eventTimeToTiming(body.time, row.timing.timeZone)
    : undefined;
  if (body.time && !timing) {
    return calendarError('invalid_input', 'Invalid event time.');
  }
  const content = contentPatch(body);
  const conference = conferenceFields(
    row.id,
    body.conference,
    body.macroCall ?? undefined
  );

  if (occurrence && scope === 'this_event') {
    const key = String(occurrence.originalDay);
    const exception = { ...row.exceptions[key] };
    if (timing) exception.timing = timing;
    if (content.title !== undefined) exception.title = content.title;
    if (content.description !== undefined)
      exception.description = content.description;
    if (content.location !== undefined) exception.location = content.location;
    const updated = eventsTable(ctx.store).update(row.id, {
      exceptions: { ...row.exceptions, [key]: exception },
      sequence: row.sequence + 1,
      updatedAt: now,
    })!;
    nudgeCalendar(ctx.store);
    return toCalendarEvent(updated, viewer, {
      ...occurrence,
      timing: exception.timing ?? occurrence.timing,
      exception,
    });
  }

  const patch: Partial<CalendarEventRow> = {
    ...content,
    ...conference,
    sequence: row.sequence + 1,
    updatedAt: now,
  };
  if (timing) {
    patch.timing = row.recurrence.length
      ? seriesTiming(row, timing, occurrence)
      : timing;
  }
  if (body.recurrenceLines !== undefined) {
    patch.recurrence = body.recurrenceLines ?? [];
  }
  if (body.attendees) {
    patch.attendees = attendeesFromInput(
      body.attendees,
      row.organizerEmail,
      row.attendees
    );
  }
  if (body.transparency) patch.transparency = body.transparency;
  if (body.visibility) patch.visibility = body.visibility;
  if (body.reminders) patch.reminders = body.reminders;
  if (body.guestPolicy) {
    patch.guestPolicy = { ...row.guestPolicy, ...body.guestPolicy };
  }
  if (
    body.calendarId &&
    calendarsTable(ctx.store).get(body.calendarId)?.isWritable
  ) {
    patch.calendarId = body.calendarId;
  }
  const updated = eventsTable(ctx.store).update(row.id, patch)!;
  if (
    patch.attendees?.some(
      (attendee) =>
        attendee.response === 'needs_action' &&
        !row.attendees.some((before) => before.email === attendee.email)
    )
  ) {
    scheduleGuestReplies(ctx, row.id);
  }
  nudgeCalendar(ctx.store);
  return toCalendarEvent(updated, viewer);
}

function deleteEvent(ctx: DemoCtx): unknown {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const id = ctx.params.id ?? '';
  const row = eventsTable(ctx.store).get(id);
  if (!row) {
    return findEvent(ctx.store, viewer, id, ctx.now())
      ? calendarError('read_only', 'This calendar is read-only.')
      : calendarError('not_found', 'Event not found.', 404);
  }
  const scope = ctx.query.get('scope') ?? 'all';
  const occurrence = addressedOccurrence(row, ctx.query.get('recurrenceId'));
  const now = ctx.now().toISOString();
  if (occurrence && scope === 'this_event') {
    const key = String(occurrence.originalDay);
    eventsTable(ctx.store).update(row.id, {
      exceptions: { ...row.exceptions, [key]: { cancelled: true } },
      updatedAt: now,
    });
  } else if (
    occurrence &&
    scope === 'this_and_following' &&
    occurrence.originalDay > row.timing.startDay
  ) {
    eventsTable(ctx.store).update(row.id, {
      recurrence: withUntil(
        row.recurrence,
        untilBefore(
          occurrence.originalDay,
          row.timing.allDay,
          row.timing.timeZone
        )
      ),
      updatedAt: now,
    });
  } else {
    eventsTable(ctx.store).remove(row.id);
  }
  nudgeCalendar(ctx.store);
  return noContent();
}

async function rsvp(ctx: DemoCtx): Promise<unknown> {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const row = eventsTable(ctx.store).get(ctx.params.id ?? '');
  if (!row) return calendarError('not_found', 'Event not found.', 404);
  if (!row.attendees.some((attendee) => attendee.email === viewer.email)) {
    return calendarError('not_attendee', 'You are not a guest of this event.');
  }
  const body = await ctx.json<RsvpCalendarEventRequest>();
  const response = body?.response ?? 'accepted';
  const occurrence = addressedOccurrence(row, body?.recurrenceId);
  const now = ctx.now().toISOString();
  if (occurrence && (body?.scope ?? 'this_event') === 'this_event') {
    const key = String(occurrence.originalDay);
    const exception = { ...row.exceptions[key], selfResponse: response };
    const updated = eventsTable(ctx.store).update(row.id, {
      exceptions: { ...row.exceptions, [key]: exception },
      updatedAt: now,
    })!;
    nudgeCalendar(ctx.store);
    return toCalendarEvent(updated, viewer, { ...occurrence, exception });
  }
  const exceptions = Object.fromEntries(
    Object.entries(row.exceptions).map(([key, exception]) => {
      const { selfResponse: _ignored, ...rest } = exception;
      return [key, rest];
    })
  );
  const updated = eventsTable(ctx.store).update(row.id, {
    attendees: row.attendees.map((attendee) =>
      attendee.email === viewer.email ? { ...attendee, response } : attendee
    ),
    exceptions,
    updatedAt: now,
  })!;
  nudgeCalendar(ctx.store);
  return toCalendarEvent(updated, viewer);
}

async function inviteGuests(ctx: DemoCtx): Promise<unknown> {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const row = eventsTable(ctx.store).get(ctx.params.id ?? '');
  if (!row) return calendarError('not_found', 'Event not found.', 404);
  const body = await ctx.json<InviteCalendarEventGuestsRequest>();
  const guests = body?.guests ?? [];
  if (!guests.length) return calendarError('invalid_input', 'No guests given.');
  const attendees = attendeesFromInput(
    [
      ...row.attendees
        .filter((attendee) => !attendee.organizer)
        .map((attendee) => ({
          email: attendee.email,
          isOptional: attendee.optional,
        })),
      ...guests.map((guest) => ({
        email: guest.email,
        isOptional: guest.optional,
      })),
    ],
    row.organizerEmail,
    row.attendees
  );
  const updated = eventsTable(ctx.store).update(row.id, {
    attendees,
    updatedAt: ctx.now().toISOString(),
  })!;
  scheduleGuestReplies(ctx, row.id);
  nudgeCalendar(ctx.store);
  return toCalendarEvent(updated, viewer);
}

async function copyEvent(ctx: DemoCtx): Promise<unknown> {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const source = findEvent(ctx.store, viewer, ctx.params.id ?? '', ctx.now());
  if (!source) return calendarError('not_found', 'Event not found.', 404);
  const existing = viewerEvents(ctx.store, viewer).find(
    (row) => row.copiedFrom === source.id || row.id === source.id
  );
  if (existing && existing.id !== source.id) {
    return calendarError(
      'already_on_calendar',
      'Already on your calendar.',
      409
    );
  }
  const body = await ctx.json<{ calendarId?: string | null }>();
  const calendar =
    viewerCalendars(ctx.store, viewer).find(
      (entry) => entry.id === body?.calendarId && entry.isWritable
    ) ?? primaryCalendar(ctx.store, viewer);
  if (!calendar)
    return calendarError('no_writable_calendar', 'No writable calendar.');
  const id = ctx.ids.fresh();
  const now = ctx.now().toISOString();
  const copy: CalendarEventRow = {
    ...source,
    id,
    calendarId: calendar.id,
    ownerId: viewer.userId,
    readOnly: false,
    isSnapshot: true,
    copiedFrom: source.id,
    icalUid: `${id}@${DEMO_DOMAIN}`,
    createdAt: now,
    updatedAt: now,
    exceptions: {},
  };
  eventsTable(ctx.store).insert(copy);
  nudgeCalendar(ctx.store);
  return toCalendarEvent(copy, viewer);
}

// --- join requests -----------------------------------------------------------

function toJoinRequest(row: {
  id: string;
  eventId: string;
  requesterId: string;
  requesterEmail: string;
  status: CalendarJoinRequest['status'];
  createdAt: string;
}): CalendarJoinRequest {
  return {
    id: row.id,
    eventId: row.eventId,
    requesterId: row.requesterId,
    requesterEmail: row.requesterEmail,
    status: row.status,
    createdAt: row.createdAt,
  };
}

async function answerJoinRequest(ctx: DemoCtx): Promise<unknown> {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const request = joinRequestsTable(ctx.store).get(ctx.params.id ?? '');
  if (!request) return calendarError('not_found', 'Request not found.', 404);
  const body = await ctx.json<{ decision?: 'accept' | 'decline' }>();
  const status = body?.decision === 'decline' ? 'declined' : 'accepted';
  const updated = joinRequestsTable(ctx.store).update(request.id, { status })!;
  const event = eventsTable(ctx.store).get(request.eventId);
  if (status === 'accepted' && event) {
    eventsTable(ctx.store).update(event.id, {
      attendees: attendeesFromInput(
        [
          ...event.attendees
            .filter((attendee) => !attendee.organizer)
            .map((attendee) => ({
              email: attendee.email,
              isOptional: attendee.optional,
            })),
          { email: request.requesterEmail },
        ],
        event.organizerEmail,
        event.attendees
      ).map((attendee) =>
        attendee.email === request.requesterEmail
          ? { ...attendee, response: 'accepted' as const }
          : attendee
      ),
      updatedAt: ctx.now().toISOString(),
    });
  }
  nudgeCalendar(ctx.store, {});
  return toJoinRequest(updated);
}

// --- team ------------------------------------------------------------------

function teamOutOfOffice(ctx: DemoCtx): unknown {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const range = rangeOf(ctx);
  if (!range) return { hasMore: false, items: [] };
  const items: TeamOutOfOfficeItem[] = teamOutOfOfficeTable(ctx.store)
    .list(
      (row) =>
        row.ownerId !== viewer.userId &&
        timingStartMs(row.timing) < range.endMs &&
        timingEndMs(row.timing) > range.startMs
    )
    .map((row) => ({
      eventId: row.id,
      occurrenceKey: occurrenceKeyOf(row.timing),
      ownerId: row.ownerId,
      time: timingToEventTime(row.timing),
      title: row.title,
    }));
  return { hasMore: false, items };
}

async function teamAvailability(ctx: DemoCtx): Promise<unknown> {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const body = await ctx.json<TeamAvailabilityRequest>();
  const startMs = Date.parse(body?.start ?? '');
  const endMs = Date.parse(body?.end ?? '');
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return status(400, {
      code: 'invalid_interval',
      message: 'Invalid interval',
    });
  }
  const team = DEMO_PEOPLE.map((person) => person.userId);
  const requested = body?.userIds ?? team;
  const userIds = requested.length ? requested : [viewer.userId];
  const unknownUserIds = userIds.filter((id) => !team.includes(id));
  const rows = visibleEvents(ctx.store, viewer, yearsBetween(startMs, endMs));
  const members = userIds
    .filter((id) => team.includes(id))
    .map((userId) => {
      // Meetings, time off and the booking-link appointments the person hosts.
      const busy = [
        ...eventBusy(rows, userId, viewer, startMs, endMs),
        ...absenceBusy(ctx.store, userId, startMs, endMs),
        ...bookingBusy(ctx.store, userId, viewer, startMs, endMs),
      ].map((span) => ({
        start: new Date(Math.max(span.start, startMs)).toISOString(),
        end: new Date(Math.min(span.end, endMs)).toISOString(),
      }));
      busy.sort((a, b) => a.start.localeCompare(b.start));
      return {
        userId,
        busy,
        coverage: 'complete' as const,
        unknownReasons: [],
      };
    });
  const availability: TeamAvailability = {
    complete: unknownUserIds.length === 0,
    start: new Date(startMs).toISOString(),
    end: new Date(endMs).toISOString(),
    members,
    summary:
      ctx.locale === 'de'
        ? `${members.length} Personen geprüft`
        : `${members.length} people checked`,
    unknownUserIds,
  };
  return availability;
}

/**
 * The team calendar (`GET /calendar-events/team`): teammates' meetings and
 * booking-link appointments as busy blocks, never their details, with the
 * roster sharing busy times only.
 */
function teamCalendar(ctx: DemoCtx): unknown {
  const viewer = requireViewer(ctx);
  if (viewer instanceof Response) return viewer;
  const startMs = Date.parse(ctx.query.get('start') ?? '');
  const endMs = Date.parse(ctx.query.get('end') ?? '');
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return status(400, {
      code: 'invalid_request',
      message: 'Invalid interval',
    });
  }
  const limit = Math.min(Number(ctx.query.get('limit') ?? 2000) || 0, 2000);
  const team = DEMO_PEOPLE.map((person) => person.userId);
  const rows = visibleEvents(ctx.store, viewer, yearsBetween(startMs, endMs));
  const items: TeamCalendarItem[] = [];
  for (const userId of team) {
    if (userId === viewer.userId) continue;
    const spans = [
      ...eventBusy(rows, userId, viewer, startMs, endMs),
      ...bookingBusy(ctx.store, userId, viewer, startMs, endMs),
    ].sort((a, b) => a.start - b.start);
    for (const span of spans) {
      items.push({
        id: ctx.ids.uuid(`team-calendar:${userId}:${span.start}:${span.end}`),
        ownerId: userId,
        kind: 'busy',
        contributesToAvailability: true,
        time: {
          kind: 'timed',
          startsAt: new Date(span.start).toISOString(),
          endsAt: new Date(span.end).toISOString(),
        },
      });
    }
  }
  const page: TeamCalendarPage = {
    items: limit > 0 ? items.slice(0, limit) : [],
    members: team.map((userId) => ({
      userId,
      sharing: 'busy_only',
      coverage: 'ready',
    })),
    nextCursor: null,
  };
  return page;
}

// --- downloads and previews -----------------------------------------------

function icsDate(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replaceAll(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

function icsText(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[,;\\]/g, (match) => `\\${match}`);
}

function eventIcs(row: CalendarEventRow): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${DEMO_TEAM.name}//Demo//DE`,
    'BEGIN:VEVENT',
    `UID:${row.icalUid}`,
    `DTSTAMP:${icsDate(Date.parse(row.updatedAt) || Date.now())}`,
    row.timing.allDay
      ? `DTSTART;VALUE=DATE:${row.timing.startDay}`
      : `DTSTART:${icsDate(timingStartMs(row.timing))}`,
    row.timing.allDay
      ? `DTEND;VALUE=DATE:${row.timing.endDay}`
      : `DTEND:${icsDate(timingEndMs(row.timing))}`,
    `SUMMARY:${icsText(row.title)}`,
    ...(row.location ? [`LOCATION:${icsText(row.location)}`] : []),
    ...(row.description ? [`DESCRIPTION:${icsText(row.description)}`] : []),
    `ORGANIZER:mailto:${row.organizerEmail}`,
    ...row.attendees
      .filter((attendee) => !attendee.organizer)
      .map(
        (attendee) =>
          `ATTENDEE;PARTSTAT=${attendee.response.toUpperCase().replace('_', '-')}:mailto:${attendee.email}`
      ),
    ...row.recurrence,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}

function mentionPreviews(
  ctx: DemoCtx,
  viewer: DemoViewer,
  request: CalendarMentionPreviewRequest
): CalendarMentionPreviewItem[] {
  return request.items.map((item) => {
    const row = findEvent(ctx.store, viewer, item.eventId, ctx.now());
    if (!row) return { eventId: item.eventId, type: 'does_not_exist' };
    const now = ctx.now().getTime();
    const upcoming = occurrencesOf(
      row,
      now - 365 * 86_400_000,
      now + 365 * 86_400_000
    );
    const requested = item.occurrenceKey
      ? upcoming.find((occurrence) => occurrence.key === item.occurrenceKey)
      : undefined;
    const next =
      requested ??
      upcoming.find((occurrence) => timingEndMs(occurrence.timing) > now) ??
      upcoming.at(-1);
    const timing = next?.timing ?? row.timing;
    return {
      eventId: item.eventId,
      type: 'access',
      event: {
        title: next?.exception?.title ?? row.title,
        description: row.description,
        location: row.location,
        time: timingToEventTime(timing),
        isRecurring: row.recurrence.length > 0,
        attendeeCount: row.attendees.length,
        organizerEmail: row.organizerEmail,
        organizerName:
          row.organizerName ?? personByEmail(row.organizerEmail)?.name,
        updatedAt: row.updatedAt,
        occurrenceKey: next?.key,
        viewerCalendarIds: [row.calendarId],
        viewerCopy: 'event',
        viewerEventId: row.id,
        canRequestToJoin: false,
        joinRequestStatus: null,
      },
    };
  });
}

// --- routes ----------------------------------------------------------------

defineRoutes(
  'calendar',
  (r) => {
    r.get('/calendars', (ctx) => {
      const viewer = viewerOf(ctx.store);
      if (!viewer) return { calendars: [] };
      return {
        calendars: viewerCalendars(ctx.store, viewer).map((calendar) =>
          toVisibleCalendar(calendar, () => linkIdFor(ctx.store, calendar))
        ),
      };
    });

    r.put('/calendars/:id/color', async (ctx) => {
      const calendar = calendarsTable(ctx.store).get(ctx.params.id ?? '');
      if (!calendar)
        return calendarError('not_found', 'Calendar not found.', 404);
      const body = await ctx.json<{ color?: string | null }>();
      calendarsTable(ctx.store).update(calendar.id, {
        customColor: body?.color ?? null,
      });
      nudgeCalendar(ctx.store);
      return noContent();
    });

    r.get('/availability-calendars', (ctx) => {
      const viewer = viewerOf(ctx.store);
      if (!viewer) return { calendars: [] };
      return {
        calendars: viewerCalendars(ctx.store, viewer)
          .filter((calendar) => !calendar.isSubscription)
          .map((calendar) => ({
            calendarId: calendar.id,
            contributesToAvailability: calendar.contributesToAvailability,
            isPrimary: calendar.isPrimary,
            name: calendar.name,
          })),
      };
    });

    r.put('/availability-calendars/:id', async (ctx) => {
      const calendar = calendarsTable(ctx.store).get(ctx.params.id ?? '');
      if (!calendar)
        return calendarError('not_found', 'Calendar not found.', 404);
      const body = await ctx.json<{ contributesToAvailability?: boolean }>();
      calendarsTable(ctx.store).update(calendar.id, {
        contributesToAvailability: body?.contributesToAvailability ?? true,
      });
      return noContent();
    });

    r.get('/team-sharing', (ctx) => ({
      sharing: ctx.store.kv.get<string>(CALENDAR_KV.teamSharing) ?? 'busy_only',
    }));

    r.put('/team-sharing', async (ctx) => {
      const body = await ctx.json<{ sharing?: string }>();
      const sharing =
        body?.sharing === 'all' || body?.sharing === 'none'
          ? body.sharing
          : 'busy_only';
      ctx.store.kv.set(CALENDAR_KV.teamSharing, sharing);
      nudgeCalendar(ctx.store, {
        event: 'team_sharing_changed',
        team_ooo_changed: true,
      });
      return { sharing };
    });

    r.post('/events', createEvent);
    r.patch('/events/:id', updateEvent);
    r.delete('/events/:id', deleteEvent);
    r.put('/events/:id/rsvp', rsvp);
    r.post('/events/:id/guests', inviteGuests);
    r.post('/events/:id/copy', copyEvent);
    // Only Outlook's replacement flow asks; Google calendars have no link to give.
    r.get('/events/:id/provider-url', () => ({}));
    r.put('/join-requests/:id', answerJoinRequest);
  },
  'calendar-contacts-crm'
);

defineRoutes(
  'dss',
  (r) => {
    r.get('/calendar-events', (ctx) => {
      const viewer = viewerOf(ctx.store);
      const range = rangeOf(ctx);
      if (!viewer || !range) {
        return { hasMore: false, items: [], syncStatus: 'ready' };
      }
      const all = occurrenceItems(ctx, viewer, range.startMs, range.endMs);
      const limit = Math.max(1, Number(ctx.query.get('limit')) || 2000);
      const offset = Math.max(0, Number(ctx.query.get('cursor')) || 0);
      const items = all.slice(offset, offset + limit);
      const next = offset + limit;
      return {
        hasMore: next < all.length,
        items,
        ...(next < all.length ? { nextCursor: String(next) } : {}),
        syncStatus: 'ready',
      };
    });

    r.get('/calendar-events/team-out-of-office', teamOutOfOffice);
    r.post('/calendar-events/team/availability', teamAvailability);
    r.get('/calendar-events/team', teamCalendar);

    r.get('/calendar-events/:id/join-requests', (ctx) => {
      const viewer = viewerOf(ctx.store);
      const event = eventsTable(ctx.store).get(ctx.params.id ?? '');
      if (!viewer || !event || event.organizerEmail !== viewer.email) {
        return { requests: [] };
      }
      return {
        requests: joinRequestsTable(ctx.store)
          .list(
            (request) =>
              request.eventId === event.id && request.status === 'pending'
          )
          .map(toJoinRequest),
      };
    });

    r.post('/calendar-events/:id/join-requests', (ctx) => {
      const viewer = viewerOf(ctx.store);
      if (!viewer) return status(401, { error: 'unauthorized' });
      const event = eventsTable(ctx.store).get(ctx.params.id ?? '');
      if (!event)
        return status(404, { code: 'not_found', message: 'Event not found.' });
      if (event.attendees.some((attendee) => attendee.email === viewer.email)) {
        return status(409, {
          code: 'already_on_calendar',
          message: 'Already a guest.',
        });
      }
      const request = {
        id: ctx.ids.fresh(),
        eventId: event.id,
        requesterId: macroUserId(viewer.email),
        requesterEmail: viewer.email,
        status: 'pending' as const,
        createdAt: ctx.now().toISOString(),
      };
      joinRequestsTable(ctx.store).insert(request);
      return toJoinRequest(request);
    });

    r.get('/calendar-events/:id/ics', (ctx) => {
      const viewer = viewerOf(ctx.store);
      const row = viewer
        ? findEvent(ctx.store, viewer, ctx.params.id ?? '', ctx.now())
        : undefined;
      if (!row) return status(404, { error: 'not found' });
      return bytes(eventIcs(row), 'text/calendar');
    });

    r.post('/calendar-events/preview', async (ctx) => {
      const viewer = viewerOf(ctx.store);
      const body = await ctx.json<CalendarMentionPreviewRequest>();
      if (!viewer || !body?.items) return { items: [] };
      return { items: mentionPreviews(ctx, viewer, body) };
    });
  },
  'calendar-contacts-crm'
);

// The email service owns invitations in mail; these answer until it does.
definePlaceholderRoutes('email', (r) => {
  r.post('/email/calendar-events/:eventId/forward', async (ctx) => {
    const body = await ctx.json<{ to?: { email: string }[] }>();
    if (!body?.to?.length) {
      return status(400, { code: 'invalid_input', message: 'No recipients.' });
    }
    return json({ messageId: ctx.ids.fresh(), threadId: ctx.ids.fresh() });
  });
});
