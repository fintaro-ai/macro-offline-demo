/**
 * Booking links (scheduling profiles with their event types and
 * availability schedules) and the bookings made through them. Booking
 * times are local days and clock times like the calendar's, so they move
 * with the calendar's weeks.
 */
import type {
  Booking,
  BookingAttendance,
  EventType,
  SchedulingProfile,
} from '@app/features/scheduling/core/types';
import { demoMeetingUrl } from '../../../seed/calendar-contacts-crm/meeting-link';
import { DEMO_DOMAIN } from '../../../seed/world';
import type { DemoStore } from '../../../store/store';
import { type CalendarEventRow, defaultReminders } from '../calendar/model';
import { type DayNumber, localToUtcIso } from '../shared/time';

export const SCHEDULING_TABLES = {
  profiles: 'sched_profiles',
  bookings: 'sched_bookings',
} as const;

/** A stored profile: the app's `SchedulingProfile` plus whose it is. */
export type ProfileRow = SchedulingProfile & {
  /** A Macro user id, or `team:<teamId>`. */
  owner: string;
};

export type BookingRow = {
  id: string;
  profileId: string;
  eventTypeId: string;
  title: string;
  name: string;
  email: string;
  day: DayNumber;
  start: string;
  end: string;
  /** The schedule's zone (the booking is planned in it). */
  timeZone: string;
  /** The guest's own zone. */
  guestTimeZone: string;
  hosts: string[];
  status: Booking['status'];
  attendance: BookingAttendance;
  rescheduleCount: number;
  rescheduledAt: string | null;
  location: string;
  answers: Record<string, string>;
  questionLabels: Record<string, string>;
  token: string;
  /** The event the booking put on the host's calendar. */
  calendarEventId: string | null;
  createdAt: string;
};

export function profilesTable(store: DemoStore) {
  return store.table<ProfileRow>(SCHEDULING_TABLES.profiles);
}

export function bookingsTable(store: DemoStore) {
  return store.table<BookingRow>(SCHEDULING_TABLES.bookings);
}

export function profileOwner(userId: string, teamId: string | null): string {
  return teamId ? `team:${teamId}` : userId;
}

export function profileFor(
  store: DemoStore,
  owner: string
): ProfileRow | undefined {
  return profilesTable(store).list((profile) => profile.owner === owner)[0];
}

export function toProfile(row: ProfileRow): SchedulingProfile {
  const { owner: _owner, ...profile } = row;
  return profile;
}

export function eventTypeOf(
  store: DemoStore,
  profileId: string,
  eventTypeId: string
): { profile: ProfileRow; eventType: EventType } | undefined {
  const profile = profilesTable(store).get(profileId);
  const eventType = profile?.eventTypes.find(
    (entry) => entry.id === eventTypeId || entry.slug === eventTypeId
  );
  return profile && eventType ? { profile, eventType } : undefined;
}

/** Where a booking meets: a fresh call link, or the event's place. */
export function bookingLocation(
  eventType: Pick<EventType, 'macroCall' | 'googleMeet' | 'location'>,
  id: string
): string {
  if (eventType.macroCall)
    return `https://macro.com/app/meet/${id.replaceAll('-', '').slice(0, 20)}`;
  if (eventType.googleMeet) return demoMeetingUrl(id.replace(/[^a-z]/g, ''));
  return eventType.location;
}

export function toBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    eventTypeId: row.eventTypeId,
    title: row.title,
    name: row.name,
    email: row.email,
    startsAt: localToUtcIso(row.day, row.start, row.timeZone),
    endsAt: localToUtcIso(row.day, row.end, row.timeZone),
    timeZone: row.guestTimeZone,
    hosts: row.hosts,
    status: row.status,
    attendance: row.attendance,
    rescheduleCount: row.rescheduleCount,
    rescheduledAt: row.rescheduledAt,
    abandonedAt: null,
    location: row.location,
    answers: row.answers,
    questionLabels: row.questionLabels,
  };
}

/** The host's calendar event for a booking (seeds and the booking routes). */
export function bookingEventRow(
  row: BookingRow,
  options: {
    id: string;
    calendarId: string;
    host: { userId: string; email: string; name: string };
    now: string;
    existing?: CalendarEventRow;
  }
): CalendarEventRow {
  const { host, existing } = options;
  const conference = row.location.startsWith('https://') ? row.location : null;
  return {
    id: options.id,
    calendarId: options.calendarId,
    ownerId: host.userId,
    title: `${row.title} – ${row.name}`,
    description: Object.entries(row.answers)
      .map(
        ([key, value]) =>
          `<p><strong>${row.questionLabels[key] ?? key}:</strong> ${value}</p>`
      )
      .join(''),
    location: conference ? null : row.location || null,
    timing: {
      allDay: false,
      startDay: row.day,
      endDay: row.day,
      startTime: row.start,
      endTime: row.end,
      timeZone: row.timeZone,
    },
    recurrence: [],
    attendees: [
      { email: host.email, organizer: true, response: 'accepted' },
      // A collective link's other hosts join the meeting too.
      ...row.hosts
        .filter((userId) => userId !== host.userId)
        .map((userId) => ({
          email: userId.replace(/^macro\|/, ''),
          response: 'accepted' as const,
        })),
      {
        email: row.email,
        name: row.name,
        response: row.status === 'pending' ? 'needs_action' : 'accepted',
      },
    ],
    organizerEmail: host.email,
    organizerName: host.name,
    creatorEmail: host.email,
    conferenceUrl: conference,
    conferenceProvider: conference ? 'other' : null,
    eventType: 'default',
    status: row.status === 'pending' ? 'tentative' : 'confirmed',
    transparency: 'opaque',
    visibility: 'default',
    guestPolicy: {
      canInviteOthers: false,
      canModify: false,
      canSeeOtherGuests: true,
    },
    reminders: defaultReminders(),
    readOnly: false,
    icalUid: `${row.id}@buchung.${DEMO_DOMAIN}`,
    sequence: (existing?.sequence ?? -1) + 1,
    createdAt: existing?.createdAt ?? options.now,
    updatedAt: options.now,
    exceptions: {},
  };
}
