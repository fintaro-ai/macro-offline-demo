/**
 * The demo calendar's rows and how they become the wire shapes the app
 * reads (`VisibleCalendar`, `CalendarEvent`, occurrence items). Times are
 * local (`yyyymmdd` days and `HH:MM` times in the event's zone) so the whole
 * calendar can move by whole weeks while every meeting keeps its weekday and
 * clock time.
 */
import type { AttendeeResponseStatus } from '@service-calendar/generated/schemas/attendeeResponseStatus';
import type { CalendarAttendee } from '@service-calendar/generated/schemas/calendarAttendee';
import type { CalendarEvent } from '@service-calendar/generated/schemas/calendarEvent';
import type { EventReminders } from '@service-calendar/generated/schemas/eventReminders';
import type { EventTime } from '@service-calendar/generated/schemas/eventTime';
import type { EventType } from '@service-calendar/generated/schemas/eventType';
import type { GuestPolicy } from '@service-calendar/generated/schemas/guestPolicy';
import type { VisibleCalendar } from '@service-calendar/generated/schemas/visibleCalendar';
import type { CalendarOccurrenceItem } from '@service-storage/generated/schemas/calendarOccurrenceItem';
import type { DemoStore } from '../../../store/store';
import { macroUserId } from '../../../store/ids';
import { nameForEmail, type DemoViewer } from '../shared/people';
import {
  addDays,
  type DayNumber,
  daysBetween,
  isoDate,
  localToUtcIso,
  localToUtcMs,
  minutesOf,
  parseIsoDate,
  timeOfMinutes,
  utcToLocal,
} from '../shared/time';
import { parseRecurrence, seriesDays } from './recurrence';

export const CALENDAR_TABLES = {
  calendars: 'cal_calendars',
  events: 'cal_events',
  teamOutOfOffice: 'cal_team_ooo',
  joinRequests: 'cal_join_requests',
} as const;

export const CALENDAR_KV = {
  /** The Monday (`yyyymmdd`) the calendar's days were written for. */
  weekAnchor: 'calendar:week-anchor',
  teamSharing: 'calendar:team-sharing',
} as const;

export type CalendarProvider = 'google' | 'outlook';

export type CalendarRow = {
  id: string;
  /** The Macro user whose calendar list shows it. */
  ownerId: string;
  name: string;
  color: string;
  customColor: string | null;
  provider: CalendarProvider;
  emailAddress: string;
  /** The inbox the calendar syncs through (`email_links`). */
  emailLinkKey: string;
  isPrimary: boolean;
  isSubscription: boolean;
  isWritable: boolean;
  contributesToAvailability: boolean;
  position: number;
};

export type CalendarTiming = {
  allDay: boolean;
  startDay: DayNumber;
  /** All-day: exclusive end day. Timed: the day the event ends on. */
  endDay: DayNumber;
  startTime: string;
  endTime: string;
  timeZone: string;
};

export type AttendeeRow = {
  email: string;
  name?: string;
  optional?: boolean;
  organizer?: boolean;
  response: AttendeeResponseStatus;
  comment?: string;
};

export type OccurrenceException = {
  cancelled?: boolean;
  timing?: CalendarTiming;
  title?: string;
  description?: string | null;
  location?: string | null;
  /** The viewer's answer for this one occurrence. */
  selfResponse?: AttendeeResponseStatus;
};

export type CalendarEventRow = {
  id: string;
  calendarId: string;
  ownerId: string;
  title: string;
  description: string | null;
  location: string | null;
  timing: CalendarTiming;
  recurrence: string[];
  attendees: AttendeeRow[];
  organizerEmail: string;
  organizerName: string | null;
  creatorEmail: string;
  conferenceUrl: string | null;
  conferenceProvider: 'google_meet' | 'microsoft_teams' | 'other' | null;
  eventType: EventType;
  status: 'confirmed' | 'tentative' | 'cancelled';
  transparency: 'opaque' | 'transparent';
  visibility: 'default' | 'public' | 'private' | 'confidential';
  guestPolicy: GuestPolicy;
  reminders: EventReminders;
  readOnly: boolean;
  icalUid: string;
  sequence: number;
  createdAt: string;
  updatedAt: string;
  /** Keyed by the original occurrence's local day (`yyyymmdd`). */
  exceptions: Record<string, OccurrenceException>;
  /** CRM companies (`company:<key>` ids) the meeting is with. */
  companyIds?: string[];
  /** A copy of a shared event the viewer added (`POST …/copy`). */
  isSnapshot?: boolean;
  /** The event a copy was made from. */
  copiedFrom?: string;
};

/** A teammate's absence, shown as an out-of-office chip. */
export type TeamOutOfOfficeRow = {
  id: string;
  ownerId: string;
  title: string;
  timing: CalendarTiming;
};

export type JoinRequestRow = {
  id: string;
  eventId: string;
  requesterId: string;
  requesterEmail: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
};

export function calendarsTable(store: DemoStore) {
  return store.table<CalendarRow>(CALENDAR_TABLES.calendars);
}

export function eventsTable(store: DemoStore) {
  return store.table<CalendarEventRow>(CALENDAR_TABLES.events);
}

export function teamOutOfOfficeTable(store: DemoStore) {
  return store.table<TeamOutOfOfficeRow>(CALENDAR_TABLES.teamOutOfOffice);
}

export function joinRequestsTable(store: DemoStore) {
  return store.table<JoinRequestRow>(CALENDAR_TABLES.joinRequests);
}

/** The inbox id an email-link key names (`email-link:<key>`), as auth seeds it. */
export type LinkIdOf = (key: string) => string;

export const GOOGLE_CAPABILITIES = {
  autoDecline: true,
  conferenceProvider: 'google_meet',
  customRecurrence: true,
  emailReminders: true,
  guestPolicy: true,
  removeConference: true,
  resetRsvp: true,
} as const;

export const OUTLOOK_CAPABILITIES = {
  autoDecline: true,
  conferenceProvider: 'microsoft_teams',
  customRecurrence: false,
  emailReminders: false,
  guestPolicy: false,
  removeConference: false,
  resetRsvp: false,
} as const;

export function toVisibleCalendar(
  row: CalendarRow,
  linkId: LinkIdOf
): VisibleCalendar {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    customColor: row.customColor,
    provider: row.provider,
    emailAddress: row.emailAddress,
    emailLinkId: linkId(row.emailLinkKey),
    isPrimary: row.isPrimary,
    isSubscription: row.isSubscription,
    isWritable: row.isWritable,
    contributesToAvailability: row.contributesToAvailability,
    capabilities:
      row.provider === 'outlook' ? OUTLOOK_CAPABILITIES : GOOGLE_CAPABILITIES,
    defaultReminders: [{ method: 'popup', minutes: 10 }],
  };
}

// --- time ------------------------------------------------------------------

export function timingToEventTime(timing: CalendarTiming): EventTime {
  if (timing.allDay) {
    return {
      kind: 'allDay',
      startDate: isoDate(timing.startDay),
      endDate: isoDate(timing.endDay),
    };
  }
  return {
    kind: 'timed',
    startsAt: localToUtcIso(timing.startDay, timing.startTime, timing.timeZone),
    endsAt: localToUtcIso(timing.endDay, timing.endTime, timing.timeZone),
    timeZone: timing.timeZone,
  };
}

/** A wire `EventTime` as local timing, in its own zone (or Vienna). */
export function eventTimeToTiming(
  time: EventTime,
  fallbackZone: string
): CalendarTiming | undefined {
  if (time.kind === 'allDay') {
    const startDay = parseIsoDate(time.startDate);
    const endDay = parseIsoDate(time.endDate);
    if (startDay === undefined || endDay === undefined) return undefined;
    return {
      allDay: true,
      startDay,
      endDay: endDay > startDay ? endDay : addDays(startDay, 1),
      startTime: '00:00',
      endTime: '00:00',
      timeZone: fallbackZone,
    };
  }
  const startMs = Date.parse(time.startsAt);
  const endMs = Date.parse(time.endsAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return undefined;
  const timeZone = time.timeZone || fallbackZone;
  const start = utcToLocal(startMs, timeZone);
  const end = utcToLocal(Math.max(endMs, startMs), timeZone);
  return {
    allDay: false,
    startDay: start.day,
    endDay: end.day,
    startTime: start.time,
    endTime: end.time,
    timeZone,
  };
}

export function timingStartMs(timing: CalendarTiming): number {
  return localToUtcMs(
    timing.startDay,
    timing.allDay ? '00:00' : timing.startTime,
    timing.timeZone
  );
}

export function timingEndMs(timing: CalendarTiming): number {
  return localToUtcMs(
    timing.endDay,
    timing.allDay ? '00:00' : timing.endTime,
    timing.timeZone
  );
}

/** The same timing moved to start on `day` (keeping its length). */
export function timingOnDay(
  timing: CalendarTiming,
  day: DayNumber
): CalendarTiming {
  const days = daysBetween(timing.startDay, timing.endDay);
  return { ...timing, startDay: day, endDay: addDays(day, days) };
}

/** The key of an occurrence: its original start instant, or day when all-day. */
export function occurrenceKeyOf(timing: CalendarTiming): string {
  return timing.allDay
    ? isoDate(timing.startDay)
    : localToUtcIso(timing.startDay, timing.startTime, timing.timeZone);
}

/** The local day an occurrence key names (`recurrenceId` from the app). */
export function occurrenceDayOf(
  key: string | null | undefined,
  timeZone: string
): DayNumber | undefined {
  if (!key) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return parseIsoDate(key);
  const ms = Date.parse(key);
  if (Number.isNaN(ms)) return parseIsoDate(key);
  return utcToLocal(ms, timeZone).day;
}

/** Duration of a timed event in minutes. */
export function durationMinutes(timing: CalendarTiming): number {
  return Math.round((timingEndMs(timing) - timingStartMs(timing)) / 60_000);
}

export function shiftTiming(
  timing: CalendarTiming,
  days: number
): CalendarTiming {
  return {
    ...timing,
    startDay: addDays(timing.startDay, days),
    endDay: addDays(timing.endDay, days),
  };
}

/** A timed slot from a start day/time and a length. */
export function timedSlot(
  day: DayNumber,
  start: string,
  lengthMinutes: number,
  timeZone: string
): CalendarTiming {
  const startMinutes = minutesOf(start);
  const endMinutes = startMinutes + lengthMinutes;
  return {
    allDay: false,
    startDay: day,
    endDay: addDays(day, Math.floor(endMinutes / 1440)),
    startTime: start,
    endTime: timeOfMinutes(endMinutes),
    timeZone,
  };
}

// --- occurrences -----------------------------------------------------------

export type Occurrence = {
  /** The occurrence's original local day (exception key). */
  originalDay: DayNumber;
  /** The original start, as the app keys it. */
  key: string;
  timing: CalendarTiming;
  exception: OccurrenceException | undefined;
  recurring: boolean;
};

/** Occurrences of one event overlapping `[startMs, endMs)`. */
export function occurrencesOf(
  row: CalendarEventRow,
  startMs: number,
  endMs: number
): Occurrence[] {
  const overlaps = (timing: CalendarTiming) =>
    timingStartMs(timing) < endMs && timingEndMs(timing) > startMs;

  const rule = parseRecurrence(row.recurrence, row.timing.timeZone);
  if (!rule) {
    return overlaps(row.timing) && row.status !== 'cancelled'
      ? [
          {
            originalDay: row.timing.startDay,
            key: occurrenceKeyOf(row.timing),
            timing: row.timing,
            exception: undefined,
            recurring: false,
          },
        ]
      : [];
  }

  const lastDay = utcToLocal(endMs, row.timing.timeZone).day;
  const days = seriesDays(
    rule,
    row.timing.startDay,
    row.timing.allDay ? undefined : row.timing.startTime,
    row.timing.timeZone,
    addDays(lastDay, 1)
  );
  const result: Occurrence[] = [];
  for (const day of days) {
    const exception = row.exceptions[String(day)];
    if (exception?.cancelled) continue;
    const original = timingOnDay(row.timing, day);
    const timing = exception?.timing ?? original;
    if (!overlaps(timing)) continue;
    result.push({
      originalDay: day,
      key: occurrenceKeyOf(original),
      timing,
      exception,
      recurring: true,
    });
  }
  // A moved occurrence can land in range from a day outside it.
  for (const [key, exception] of Object.entries(row.exceptions)) {
    if (!exception.timing || exception.cancelled) continue;
    const day = Number(key);
    if (result.some((occurrence) => occurrence.originalDay === day)) continue;
    if (!overlaps(exception.timing)) continue;
    const original = timingOnDay(row.timing, day);
    result.push({
      originalDay: day,
      key: occurrenceKeyOf(original),
      timing: exception.timing,
      exception,
      recurring: true,
    });
  }
  return result;
}

// --- events on the wire ----------------------------------------------------

function attendeeName(attendee: AttendeeRow): string {
  return attendee.name ?? nameForEmail(attendee.email);
}

function wireAttendees(
  attendees: readonly AttendeeRow[],
  viewer: DemoViewer | undefined,
  selfResponse: AttendeeResponseStatus | undefined
): CalendarAttendee[] {
  return attendees.map((attendee) => {
    const isSelf = viewer !== undefined && attendee.email === viewer.email;
    return {
      email: attendee.email,
      displayName: attendeeName(attendee),
      isOptional: attendee.optional ?? false,
      isOrganizer: attendee.organizer ?? false,
      isSelf,
      responseStatus: isSelf && selfResponse ? selfResponse : attendee.response,
      ...(attendee.comment ? { comment: attendee.comment } : {}),
    };
  });
}

/** What the viewer may do with an event, as the server decides it. */
export function viewerCapabilities(
  row: CalendarEventRow,
  viewer: DemoViewer | undefined
): CalendarEvent['viewerCan'] {
  if (row.readOnly || !viewer) {
    return {
      editDetails: false,
      inviteGuests: false,
      removeGuests: false,
      rsvp: false,
      setGuestPolicy: false,
      organize: false,
    };
  }
  const organizer = row.organizerEmail === viewer.email;
  const attendee = row.attendees.some((entry) => entry.email === viewer.email);
  if (organizer) {
    return {
      editDetails: true,
      inviteGuests: true,
      removeGuests: true,
      rsvp: false,
      setGuestPolicy: true,
      organize: true,
    };
  }
  return {
    editDetails: row.guestPolicy.canModify,
    inviteGuests: row.guestPolicy.canInviteOthers,
    removeGuests: row.guestPolicy.canModify,
    rsvp: attendee,
    setGuestPolicy: false,
    organize: false,
  };
}

/** The event as `CalendarEvent`, optionally as one occurrence's copy. */
export function toCalendarEvent(
  row: CalendarEventRow,
  viewer: DemoViewer | undefined,
  occurrence?: Occurrence
): CalendarEvent {
  const exception = occurrence?.exception;
  const title = exception?.title ?? row.title;
  const description =
    exception?.description !== undefined ? exception.description : row.description;
  const location =
    exception?.location !== undefined ? exception.location : row.location;
  return {
    id: row.id,
    title,
    description,
    location,
    time: timingToEventTime(row.timing),
    recurrenceLines: row.recurrence,
    attendees: wireAttendees(row.attendees, viewer, exception?.selfResponse),
    calendarId: row.calendarId,
    sources: [
      {
        calendarId: row.calendarId,
        title,
        description,
        location,
        eventType: row.eventType,
        isReadOnly: row.readOnly,
        reminders: row.reminders,
        transparency: row.transparency,
        visibility: row.visibility,
      },
    ],
    conferenceUrl: row.conferenceUrl,
    conferenceProvider: row.conferenceProvider,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    creatorEmail: row.creatorEmail,
    creatorName: nameForEmail(row.creatorEmail),
    eventType: row.eventType,
    guestPolicy: row.guestPolicy,
    icalUid: row.icalUid,
    isReadOnly: row.readOnly,
    isSnapshot: row.isSnapshot ?? false,
    organizerEmail: row.organizerEmail,
    organizerName: row.organizerName ?? nameForEmail(row.organizerEmail),
    ownerId: row.ownerId,
    reminders: row.reminders,
    sequence: row.sequence,
    status: row.status,
    transparency: row.transparency,
    visibility: row.visibility,
    viewerCan: viewerCapabilities(row, viewer),
  };
}

export function toOccurrenceItem(
  row: CalendarEventRow,
  occurrence: Occurrence,
  viewer: DemoViewer | undefined
): CalendarOccurrenceItem {
  return {
    event: toCalendarEvent(row, viewer, occurrence),
    occurrence: {
      eventId: row.id,
      occurrenceKey: occurrence.key,
      ...(occurrence.recurring ? { recurrenceId: occurrence.key } : {}),
      isCancelled: false,
      time: timingToEventTime(occurrence.timing),
    },
  };
}

/** Events on the viewer's calendars (not hidden ones' owners). */
export function viewerEvents(
  store: DemoStore,
  viewer: DemoViewer
): CalendarEventRow[] {
  const calendarIds = new Set(
    calendarsTable(store)
      .list((calendar) => calendar.ownerId === viewer.userId)
      .map((calendar) => calendar.id)
  );
  return eventsTable(store).list((event) => calendarIds.has(event.calendarId));
}

export function defaultReminders(): EventReminders {
  return { useDefault: true, overrides: [] };
}

export function teammateUserId(email: string): string {
  return macroUserId(email);
}
