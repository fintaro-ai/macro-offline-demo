/**
 * Public holidays as availability exceptions: Austrian ones for schedules
 * in Vienna, German nationwide ones (plus Berlin's) for schedules in Berlin.
 * They fall on real dates, so they stay put when the demo's weeks move.
 */
import type {
  AvailabilitySchedule,
  DateOverride,
} from '@app/features/scheduling/core/types';
import {
  addDays,
  type DayNumber,
  dayNumber,
  easterSunday,
  isoDate,
  parseIsoDate,
} from '../shared/time';

export type HolidayRegion = 'AT' | 'DE-BE';

function austrian(year: number): DayNumber[] {
  const easter = easterSunday(year);
  return [
    dayNumber(year, 1, 1),
    dayNumber(year, 1, 6),
    addDays(easter, 1),
    dayNumber(year, 5, 1),
    addDays(easter, 39),
    addDays(easter, 50),
    addDays(easter, 60),
    dayNumber(year, 8, 15),
    dayNumber(year, 10, 26),
    dayNumber(year, 11, 1),
    dayNumber(year, 12, 8),
    dayNumber(year, 12, 24),
    dayNumber(year, 12, 25),
    dayNumber(year, 12, 26),
    dayNumber(year, 12, 31),
  ];
}

function berlin(year: number): DayNumber[] {
  const easter = easterSunday(year);
  return [
    dayNumber(year, 1, 1),
    dayNumber(year, 3, 8), // Internationaler Frauentag (Berlin)
    addDays(easter, -2),
    addDays(easter, 1),
    dayNumber(year, 5, 1),
    addDays(easter, 39),
    addDays(easter, 50),
    dayNumber(year, 10, 3),
    dayNumber(year, 12, 24),
    dayNumber(year, 12, 25),
    dayNumber(year, 12, 26),
    dayNumber(year, 12, 31),
  ];
}

export function holidaysOf(region: HolidayRegion, year: number): DayNumber[] {
  return (region === 'AT' ? austrian(year) : berlin(year)).sort(
    (a, b) => a - b
  );
}

/** The region whose holidays a schedule in `timeZone` keeps. */
export function holidayRegion(timeZone: string): HolidayRegion | undefined {
  if (timeZone === 'Europe/Vienna') return 'AT';
  if (timeZone === 'Europe/Berlin') return 'DE-BE';
  return undefined;
}

/** Whether `date` (`yyyy-mm-dd`) is a holiday in the schedule's region. */
export function isHolidayFor(
  schedule: Pick<AvailabilitySchedule, 'timeZone'>,
  date: string
): boolean {
  const region = holidayRegion(schedule.timeZone);
  const day = parseIsoDate(date);
  if (!region || day === undefined) return false;
  return holidaysOf(region, Math.floor(day / 10_000)).includes(day);
}

/**
 * The schedule with a day off for every holiday from `from` on, through the
 * end of the following year; existing overrides on those dates are kept.
 */
export function withHolidays<T extends AvailabilitySchedule>(
  schedule: T,
  from: DayNumber
): T {
  const region = holidayRegion(schedule.timeZone);
  if (!region) return schedule;
  const year = Math.floor(from / 10_000);
  const taken = new Set(schedule.overrides.map((override) => override.date));
  const added: DateOverride[] = [
    ...holidaysOf(region, year),
    ...holidaysOf(region, year + 1),
  ]
    .filter((day) => day >= from)
    .map(isoDate)
    .filter((date) => !taken.has(date))
    .map((date) => ({ date, windows: [] }));
  if (!added.length) return schedule;
  return {
    ...schedule,
    overrides: [...schedule.overrides, ...added].sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
  };
}
