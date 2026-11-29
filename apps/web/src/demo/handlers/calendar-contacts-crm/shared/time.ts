/**
 * Wall-clock time in the demo's time zone. Calendar rows keep their dates as
 * `yyyymmdd` numbers and their times as `HH:MM` strings, which the store's
 * load-time shift leaves alone: the calendar moves by whole weeks instead
 * (`shiftCalendarWeeks`), so a Monday jour fixe stays on Monday at 09:30.
 */

/** Where Alpenblick works; every seeded meeting is planned in it. */
export const DEMO_TIME_ZONE = 'Europe/Vienna';

/** A local calendar day as a number, e.g. `20261130`. */
export type DayNumber = number;

const DAY_MS = 24 * 60 * 60 * 1000;

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let found = FORMATTERS.get(timeZone);
  if (!found) {
    found = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    FORMATTERS.set(timeZone, found);
  }
  return found;
}

type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function localParts(ms: number, timeZone: string): LocalParts {
  const parts: Record<string, number> = {};
  for (const part of formatter(timeZone).formatToParts(new Date(ms))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year ?? 1970,
    month: parts.month ?? 1,
    day: parts.day ?? 1,
    hour: (parts.hour ?? 0) % 24,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  };
}

/** Minutes the zone is ahead of UTC at an instant. */
function offsetMinutes(ms: number, timeZone: string): number {
  const p = localParts(ms, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60_000);
}

export function dayNumber(year: number, month: number, day: number): DayNumber {
  return year * 10_000 + month * 100 + day;
}

export function splitDay(day: DayNumber): [number, number, number] {
  return [Math.floor(day / 10_000), Math.floor(day / 100) % 100, day % 100];
}

/** `20261130` → `2026-11-30`. */
export function isoDate(day: DayNumber): string {
  const [year, month, date] = splitDay(day);
  return `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
}

/** `2026-11-30` (or a longer ISO string) → `20261130`. */
export function parseIsoDate(value: string): DayNumber | undefined {
  const match = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(value);
  if (!match) return undefined;
  return dayNumber(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** The UTC midnight of a day, for day arithmetic only. */
function dayMs(day: DayNumber): number {
  const [year, month, date] = splitDay(day);
  return Date.UTC(year, month - 1, date);
}

export function addDays(day: DayNumber, days: number): DayNumber {
  const date = new Date(dayMs(day) + days * DAY_MS);
  return dayNumber(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate()
  );
}

export function daysBetween(from: DayNumber, to: DayNumber): number {
  return Math.round((dayMs(to) - dayMs(from)) / DAY_MS);
}

/** ISO weekday: Monday 1 … Sunday 7. */
export function weekdayOf(day: DayNumber): number {
  const weekday = new Date(dayMs(day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/** The Monday of the week holding `day`. */
export function mondayOf(day: DayNumber): DayNumber {
  return addDays(day, 1 - weekdayOf(day));
}

export function addMonths(day: DayNumber, months: number): DayNumber {
  const [year, month] = splitDay(day);
  const total = year * 12 + (month - 1) + months;
  return dayNumber(Math.floor(total / 12), (total % 12) + 1, 1);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** `HH:MM` → minutes after midnight. */
export function minutesOf(time: string): number {
  const [hours = '0', minutes = '0'] = time.split(':');
  return Number(hours) * 60 + Number(minutes);
}

export function timeOfMinutes(minutes: number): string {
  const clamped = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

/** The instant a wall-clock time in `timeZone` names. */
export function localToUtcMs(
  day: DayNumber,
  time: string,
  timeZone: string = DEMO_TIME_ZONE
): number {
  const [year, month, date] = splitDay(day);
  const minutes = minutesOf(time);
  const guess = Date.UTC(
    year,
    month - 1,
    date,
    Math.floor(minutes / 60),
    minutes % 60
  );
  const first = offsetMinutes(guess, timeZone);
  let utc = guess - first * 60_000;
  const second = offsetMinutes(utc, timeZone);
  if (second !== first) utc = guess - second * 60_000;
  return utc;
}

export function localToUtcIso(
  day: DayNumber,
  time: string,
  timeZone: string = DEMO_TIME_ZONE
): string {
  return new Date(localToUtcMs(day, time, timeZone)).toISOString();
}

/** The wall-clock day and time of an instant in `timeZone`. */
export function utcToLocal(
  ms: number,
  timeZone: string = DEMO_TIME_ZONE
): { day: DayNumber; time: string } {
  const parts = localParts(ms, timeZone);
  return {
    day: dayNumber(parts.year, parts.month, parts.day),
    time: `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`,
  };
}

/** Today in the demo's zone. */
export function todayIn(now: Date, timeZone: string = DEMO_TIME_ZONE): DayNumber {
  return utcToLocal(now.getTime(), timeZone).day;
}

/** Whether a zone name is one Intl knows; foreign zones fall back to Vienna. */
export function knownTimeZone(value: string | null | undefined): string {
  if (!value) return DEMO_TIME_ZONE;
  try {
    formatter(value);
    return value;
  } catch {
    return DEMO_TIME_ZONE;
  }
}

/** Gregorian Easter Sunday (anonymous algorithm). */
export function easterSunday(year: number): DayNumber {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return dayNumber(year, month, day);
}
