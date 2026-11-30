/**
 * Austrian public holidays, computed for whatever years the calendar shows
 * (they fall on real dates, so they are not stored with the seeded weeks).
 */
import { ids } from '../../../store/ids';
import type { DemoLocale } from '../../../store/types';
import {
  addDays,
  type DayNumber,
  DEMO_TIME_ZONE,
  dayNumber,
  easterSunday,
} from '../shared/time';
import { type CalendarEventRow, defaultReminders } from './model';

type Holiday = { slug: string; de: string; en: string; day: DayNumber };

function holidaysOf(year: number): Holiday[] {
  const easter = easterSunday(year);
  return [
    { slug: 'neujahr', de: 'Neujahr', en: "New Year's Day", day: dayNumber(year, 1, 1) },
    { slug: 'dreikoenig', de: 'Heilige Drei Könige', en: 'Epiphany', day: dayNumber(year, 1, 6) },
    { slug: 'ostermontag', de: 'Ostermontag', en: 'Easter Monday', day: addDays(easter, 1) },
    { slug: 'staatsfeiertag', de: 'Staatsfeiertag', en: 'Labour Day', day: dayNumber(year, 5, 1) },
    { slug: 'himmelfahrt', de: 'Christi Himmelfahrt', en: 'Ascension Day', day: addDays(easter, 39) },
    { slug: 'pfingstmontag', de: 'Pfingstmontag', en: 'Whit Monday', day: addDays(easter, 50) },
    { slug: 'fronleichnam', de: 'Fronleichnam', en: 'Corpus Christi', day: addDays(easter, 60) },
    { slug: 'mariae-himmelfahrt', de: 'Mariä Himmelfahrt', en: 'Assumption Day', day: dayNumber(year, 8, 15) },
    { slug: 'nationalfeiertag', de: 'Nationalfeiertag', en: 'Austrian National Day', day: dayNumber(year, 10, 26) },
    { slug: 'allerheiligen', de: 'Allerheiligen', en: "All Saints' Day", day: dayNumber(year, 11, 1) },
    { slug: 'mariae-empfaengnis', de: 'Mariä Empfängnis', en: 'Immaculate Conception', day: dayNumber(year, 12, 8) },
    { slug: 'heiligabend', de: 'Heiliger Abend', en: 'Christmas Eve', day: dayNumber(year, 12, 24) },
    { slug: 'christtag', de: 'Christtag', en: 'Christmas Day', day: dayNumber(year, 12, 25) },
    { slug: 'stefanitag', de: 'Stefanitag', en: "St. Stephen's Day", day: dayNumber(year, 12, 26) },
    { slug: 'silvester', de: 'Silvester', en: "New Year's Eve", day: dayNumber(year, 12, 31) },
  ];
}

/** The holiday days of a year (`yyyymmdd`). */
export function holidayDays(year: number): DayNumber[] {
  return holidaysOf(year)
    .filter((holiday) => holiday.slug !== 'heiligabend' && holiday.slug !== 'silvester')
    .map((holiday) => holiday.day);
}

export function holidayEventId(year: number, slug: string): string {
  return ids.uuid(`calendar-holiday:${year}:${slug}`);
}

/** The holidays of `years` as read-only all-day events on `calendarId`. */
export function holidayEvents(
  years: readonly number[],
  locale: DemoLocale,
  calendarId: string,
  ownerId: string,
  createdAt: string
): CalendarEventRow[] {
  return years.flatMap((year) =>
    holidaysOf(year).map((holiday) => {
      const id = holidayEventId(year, holiday.slug);
      return {
        id,
        calendarId,
        ownerId,
        title: locale === 'de' ? holiday.de : holiday.en,
        description:
          locale === 'de'
            ? '<p>Gesetzlicher Feiertag in Österreich.</p>'
            : '<p>Public holiday in Austria.</p>',
        location: null,
        timing: {
          allDay: true,
          startDay: holiday.day,
          endDay: addDays(holiday.day, 1),
          startTime: '00:00',
          endTime: '00:00',
          timeZone: DEMO_TIME_ZONE,
        },
        recurrence: [],
        attendees: [],
        organizerEmail: 'feiertage@kalender-at.example',
        organizerName: locale === 'de' ? 'Feiertage in Österreich' : 'Holidays in Austria',
        creatorEmail: 'feiertage@kalender-at.example',
        conferenceUrl: null,
        conferenceProvider: null,
        eventType: 'default',
        status: 'confirmed',
        transparency: 'transparent',
        visibility: 'public',
        guestPolicy: {
          canInviteOthers: false,
          canModify: false,
          canSeeOtherGuests: false,
        },
        reminders: defaultReminders(),
        readOnly: true,
        icalUid: `${id}@holidays.example`,
        sequence: 0,
        createdAt,
        updatedAt: createdAt,
        exceptions: {},
      } satisfies CalendarEventRow;
    })
  );
}

/** A holiday by id, searching the years around `now`. */
export function findHoliday(
  id: string,
  now: Date,
  locale: DemoLocale,
  calendarId: string,
  ownerId: string
): CalendarEventRow | undefined {
  const year = now.getFullYear();
  return holidayEvents(
    [year - 1, year, year + 1, year + 2],
    locale,
    calendarId,
    ownerId,
    now.toISOString()
  ).find((event) => event.id === id);
}
