/**
 * RFC 5545 recurrence expansion for the demo calendar: the subset Google and
 * the app's composer write (`FREQ` DAILY/WEEKLY/MONTHLY/YEARLY, `INTERVAL`,
 * `BYDAY` with ordinals for months, `BYMONTHDAY`, `COUNT`, `UNTIL`) plus
 * `EXDATE` lines. Everything runs on local days in the event's zone.
 */
import {
  addDays,
  addMonths,
  type DayNumber,
  dayNumber,
  daysInMonth,
  localToUtcMs,
  mondayOf,
  parseIsoDate,
  splitDay,
  utcToLocal,
  weekdayOf,
} from '../shared/time';

const WEEKDAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;

type ByDay = { ordinal: number | undefined; weekday: number };

export type RecurrenceRule = {
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  byDay: ByDay[];
  byMonthDay: number[];
  count: number | undefined;
  /** Inclusive: an instant (timed) or a local day (all-day). */
  untilMs: number | undefined;
  untilDay: DayNumber | undefined;
  excluded: Set<DayNumber>;
};

/** Upper bound for one expansion, so a broken rule cannot spin. */
const MAX_STEPS = 5000;

function parseByDay(value: string | undefined): ByDay[] {
  if (!value) return [];
  return value.split(',').flatMap((part) => {
    const match = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/i.exec(part.trim());
    if (!match) return [];
    const weekday =
      WEEKDAY_CODES.indexOf(
        match[2]!.toUpperCase() as (typeof WEEKDAY_CODES)[number]
      ) + 1;
    return [
      { ordinal: match[1] ? Number(match[1]) : undefined, weekday },
    ];
  });
}

function parseUntil(
  value: string | undefined,
  timeZone: string
): { ms?: number; day?: DayNumber } {
  if (!value) return {};
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(
    value.trim()
  );
  if (!match) return {};
  const day = dayNumber(Number(match[1]), Number(match[2]), Number(match[3]));
  if (match[4] === undefined) return { day };
  const time = `${match[4]}:${match[5]}`;
  const ms = match[7]
    ? Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        Number(match[6])
      )
    : localToUtcMs(day, time, timeZone);
  return { ms, day: utcToLocal(ms, timeZone).day };
}

/** The local days an `EXDATE` line names. */
function parseExdates(line: string, timeZone: string): DayNumber[] {
  const colon = line.indexOf(':');
  if (colon < 0) return [];
  return line
    .slice(colon + 1)
    .split(',')
    .flatMap((value) => {
      const until = parseUntil(value, timeZone);
      return until.day === undefined ? [] : [until.day];
    });
}

/** The rule in `recurrenceLines`, or undefined for a single event. */
export function parseRecurrence(
  lines: readonly string[],
  timeZone: string
): RecurrenceRule | undefined {
  let rule: RecurrenceRule | undefined;
  const excluded = new Set<DayNumber>();
  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper.startsWith('EXDATE')) {
      for (const day of parseExdates(line, timeZone)) excluded.add(day);
      continue;
    }
    if (!upper.startsWith('RRULE:')) continue;
    const fields = new Map<string, string>();
    for (const part of line.slice(6).split(';')) {
      const [key, ...value] = part.split('=');
      if (key) fields.set(key.trim().toUpperCase(), value.join('=').trim());
    }
    const frequency = fields.get('FREQ')?.toUpperCase();
    if (
      frequency !== 'DAILY' &&
      frequency !== 'WEEKLY' &&
      frequency !== 'MONTHLY' &&
      frequency !== 'YEARLY'
    ) {
      continue;
    }
    const until = parseUntil(fields.get('UNTIL'), timeZone);
    const count = Number(fields.get('COUNT'));
    rule = {
      frequency,
      interval: Math.max(1, Number(fields.get('INTERVAL')) || 1),
      byDay: parseByDay(fields.get('BYDAY')),
      byMonthDay: (fields.get('BYMONTHDAY') ?? '')
        .split(',')
        .map(Number)
        .filter((value) => Number.isInteger(value) && value !== 0),
      count: Number.isInteger(count) && count > 0 ? count : undefined,
      untilMs: until.ms,
      untilDay: until.day,
      excluded,
    };
  }
  if (rule) rule.excluded = excluded;
  return rule;
}

/** The `n`th (or `-n`th) weekday of a month, if the month has one. */
function nthWeekday(
  year: number,
  month: number,
  weekday: number,
  ordinal: number
): DayNumber | undefined {
  const length = daysInMonth(year, month);
  if (ordinal > 0) {
    const first = dayNumber(year, month, 1);
    const offset = (weekday - weekdayOf(first) + 7) % 7;
    const date = 1 + offset + (ordinal - 1) * 7;
    return date <= length ? dayNumber(year, month, date) : undefined;
  }
  const last = dayNumber(year, month, length);
  const offset = (weekdayOf(last) - weekday + 7) % 7;
  const date = length - offset + (ordinal + 1) * 7;
  return date >= 1 ? dayNumber(year, month, date) : undefined;
}

/** Candidate days of one period, in order. */
function periodDays(
  rule: RecurrenceRule,
  start: DayNumber,
  index: number
): DayNumber[] {
  const step = rule.interval * index;
  if (rule.frequency === 'DAILY') return [addDays(start, step)];
  if (rule.frequency === 'WEEKLY') {
    const monday = addDays(mondayOf(start), 7 * step);
    const weekdays = rule.byDay.length
      ? [...new Set(rule.byDay.map((entry) => entry.weekday))].sort()
      : [weekdayOf(start)];
    return weekdays.map((weekday) => addDays(monday, weekday - 1));
  }
  if (rule.frequency === 'MONTHLY') {
    const [year, month] = splitDay(addMonths(start, step));
    if (rule.byDay.length) {
      return rule.byDay
        .flatMap((entry) => {
          const day = nthWeekday(year, month, entry.weekday, entry.ordinal ?? 1);
          return day === undefined ? [] : [day];
        })
        .sort((a, b) => a - b);
    }
    const days = rule.byMonthDay.length
      ? rule.byMonthDay
      : [splitDay(start)[2]];
    return days
      .flatMap((date) => {
        const length = daysInMonth(year, month);
        const actual = date > 0 ? date : length + date + 1;
        return actual >= 1 && actual <= length
          ? [dayNumber(year, month, actual)]
          : [];
      })
      .sort((a, b) => a - b);
  }
  const [startYear, startMonth, startDate] = splitDay(start);
  const year = startYear + step;
  return startDate <= daysInMonth(year, startMonth)
    ? [dayNumber(year, startMonth, startDate)]
    : [];
}

/**
 * Every local start day of a series up to `lastDay`, in order, honouring
 * `COUNT` and `UNTIL` from the series start; `EXDATE` days are dropped after
 * counting, as RFC 5545 counts them.
 */
export function seriesDays(
  rule: RecurrenceRule,
  start: DayNumber,
  startTime: string | undefined,
  timeZone: string,
  lastDay: DayNumber
): DayNumber[] {
  const days: DayNumber[] = [];
  let produced = 0;
  for (let index = 0; index < MAX_STEPS; index++) {
    const candidates = periodDays(rule, start, index);
    let stop = false;
    for (const day of candidates) {
      if (day < start) continue;
      if (day > lastDay) {
        stop = true;
        break;
      }
      if (rule.untilDay !== undefined && rule.untilMs === undefined) {
        if (day > rule.untilDay) {
          stop = true;
          break;
        }
      }
      if (rule.untilMs !== undefined) {
        const at = startTime
          ? localToUtcMs(day, startTime, timeZone)
          : localToUtcMs(day, '00:00', timeZone);
        if (at > rule.untilMs) {
          stop = true;
          break;
        }
      }
      produced += 1;
      if (rule.count !== undefined && produced > rule.count) {
        stop = true;
        break;
      }
      if (!rule.excluded.has(day)) days.push(day);
    }
    if (stop) break;
  }
  return days;
}

/** `UNTIL` for a series that must end the day before `day`, as Google writes it. */
export function untilBefore(
  day: DayNumber,
  allDay: boolean,
  timeZone: string
): string {
  const last = addDays(day, -1);
  if (allDay) return `${last}`;
  const ms = localToUtcMs(last, '23:59', timeZone) + 59_000;
  return `${new Date(ms).toISOString().slice(0, 19).replaceAll(/[-:]/g, '')}Z`;
}

/** Replaces (or adds) `UNTIL` and drops `COUNT` in an `RRULE` line. */
export function withUntil(lines: readonly string[], until: string): string[] {
  return lines.map((line) => {
    if (!line.toUpperCase().startsWith('RRULE:')) return line;
    const parts = line
      .slice(6)
      .split(';')
      .filter((part) => {
        const key = part.split('=')[0]?.toUpperCase();
        return key !== 'UNTIL' && key !== 'COUNT';
      });
    parts.push(`UNTIL=${until}`);
    return `RRULE:${parts.join(';')}`;
  });
}

/** Moves every `UNTIL`/`EXDATE` day in recurrence lines by `days`. */
export function shiftRecurrenceLines(
  lines: readonly string[],
  days: number
): string[] {
  const shiftToken = (token: string): string =>
    token.replace(/^(\d{8})/, (value) => {
      const day = parseIsoDate(value);
      return day === undefined ? value : String(addDays(day, days));
    });
  return lines.map((line) => {
    const upper = line.toUpperCase();
    if (upper.startsWith('RRULE:')) {
      return line.replace(/UNTIL=(\d{8}(?:T\d{6}Z?)?)/i, (_all, value: string) =>
        `UNTIL=${shiftToken(value)}`
      );
    }
    if (upper.startsWith('EXDATE')) {
      const colon = line.indexOf(':');
      return `${line.slice(0, colon + 1)}${line
        .slice(colon + 1)
        .split(',')
        .map(shiftToken)
        .join(',')}`;
    }
    return line;
  });
}
