import { shiftReportDate } from './insights';

/** A bookable start and end, as the public slots endpoint returns them. */
export type BookingSlot = { startsAt: string; endsAt: string };

/** Morning before noon, afternoon until 17:00, evening after. */
export type DayPart = 'morning' | 'afternoon' | 'evening';

export type DayPartGroup = { part: DayPart; slots: BookingSlot[] };

const DAY_PARTS: readonly DayPart[] = ['morning', 'afternoon', 'evening'];

/** The hour (0-23) a slot starts at on the guest's clock. */
export function slotHour(startsAt: string, timeZone: string): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(startsAt));
  return Number(hour) % 24;
}

export function dayPartOf(hour: number): DayPart {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

/**
 * Slots grouped by part of the guest's day, in day order, keeping each
 * group's slot order and leaving out empty parts.
 */
export function groupSlotsByDayPart(
  slots: readonly BookingSlot[],
  timeZone: string
): DayPartGroup[] {
  const byPart = new Map<DayPart, BookingSlot[]>();
  for (const slot of slots) {
    const part = dayPartOf(slotHour(slot.startsAt, timeZone));
    const group = byPart.get(part) ?? [];
    group.push(slot);
    byPart.set(part, group);
  }
  return DAY_PARTS.flatMap((part) => {
    const group = byPart.get(part);
    return group ? [{ part, slots: group }] : [];
  });
}

/** Whether the locale writes times on a 12-hour clock by default. */
export function prefersTwelveHour(locale: string): boolean {
  try {
    const cycle = new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
    }).resolvedOptions().hourCycle;
    return cycle === 'h11' || cycle === 'h12';
  } catch {
    return false;
  }
}

/** A slot's start on the guest's clock, on the chosen 12- or 24-hour clock. */
export function formatSlotTime(
  startsAt: string,
  options: { timeZone: string; locale: string; twelveHour: boolean }
): string {
  return new Intl.DateTimeFormat(options.locale, {
    timeZone: options.timeZone,
    // 24-hour times pad the hour (09:00), as timetables in 24-hour locales do.
    hour: options.twelveHour ? 'numeric' : '2-digit',
    minute: '2-digit',
    hourCycle: options.twelveHour ? 'h12' : 'h23',
  }).format(new Date(startsAt));
}

// Regions whose calendars start the week on Sunday (CLDR firstDay "sun"),
// for the locales the app ships; everything else starts on Monday.
const SUNDAY_FIRST_REGIONS = new Set([
  'US',
  'CA',
  'MX',
  'BR',
  'JP',
  'KR',
  'TW',
  'HK',
  'IL',
  'IN',
  'PH',
  'TH',
  'ID',
  'ZA',
  'AU',
]);

/** 0 when the locale's weeks start on Sunday, 1 when they start on Monday. */
export function weekStartsOn(locale: string): 0 | 1 {
  try {
    const region = new Intl.Locale(locale).maximize().region;
    return region && SUNDAY_FIRST_REGIONS.has(region) ? 0 : 1;
  } catch {
    return 1;
  }
}

function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Six full weeks around the month of `date`, starting on `weekStart`. */
export function monthGrid(date: string, weekStart: 0 | 1): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const first = `${date.slice(0, 7)}-01`;
  const lead = (weekday(first) - weekStart + 7) % 7;
  const start = shiftReportDate(first, -lead);
  return Array.from({ length: 42 }, (_, index) =>
    shiftReportDate(start, index)
  );
}

/**
 * Weekday names for the grid header, starting on `weekStart`: one letter
 * where the seven are distinct (S M T W T F S repeats, so it is not), else the
 * first two letters of the short name (Mo Di Mi Do Fr Sa So).
 */
export function weekdayHeaders(
  locale: string,
  weekStart: 0 | 1
): { short: string; long: string }[] {
  // 2023-01-01 was a Sunday.
  const days = Array.from(
    { length: 7 },
    (_, index) => new Date(Date.UTC(2023, 0, 1 + ((index + weekStart) % 7)))
  );
  const format = (day: Date, weekdayStyle: 'narrow' | 'short' | 'long') =>
    new Intl.DateTimeFormat(locale, {
      weekday: weekdayStyle,
      timeZone: 'UTC',
    }).format(day);
  const narrow = days.map((day) => format(day, 'narrow'));
  const distinct = new Set(narrow).size === narrow.length;
  return days.map((day, index) => ({
    short: distinct
      ? (narrow[index] ?? '')
      : format(day, 'short').replace(/\.$/, '').slice(0, 2),
    long: format(day, 'long'),
  }));
}

/** The day an arrow key moves to in a month grid. */
export function moveDay(day: string, key: string): string | undefined {
  const step: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
  };
  const by = step[key];
  return by === undefined ? undefined : shiftReportDate(day, by);
}

/**
 * Asks for each day from `from` on, one at a time, and answers the first
 * with a free slot, or undefined after `maxDays` days without one. Stops
 * early once `cancelled` says the answer is no longer wanted.
 */
export async function firstOpenDay(
  from: string,
  maxDays: number,
  slotsFor: (day: string) => Promise<readonly BookingSlot[]>,
  cancelled: () => boolean = () => false
): Promise<{ day: string; slots: readonly BookingSlot[] } | undefined> {
  for (let offset = 0; offset < maxDays; offset++) {
    if (cancelled()) return undefined;
    const day = shiftReportDate(from, offset);
    const slots = await slotsFor(day);
    if (slots.length > 0) return { day, slots };
  }
  return undefined;
}

function icsDate(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

function icsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** An iCalendar file with one event, for the guest's own calendar. */
export function bookingIcs(booking: {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location?: string | null;
  description?: string;
  now?: string;
}): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Macro//Scheduling//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.id}@scheduling.macro.com`,
    `DTSTAMP:${icsDate(booking.now ?? new Date().toISOString())}`,
    `DTSTART:${icsDate(booking.startsAt)}`,
    `DTEND:${icsDate(booking.endsAt)}`,
    `SUMMARY:${icsText(booking.title)}`,
    ...(booking.location ? [`LOCATION:${icsText(booking.location)}`] : []),
    ...(booking.description
      ? [`DESCRIPTION:${icsText(booking.description)}`]
      : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}
