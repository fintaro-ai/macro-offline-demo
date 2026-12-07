/**
 * Per-schedule rules the app's schedule shape has no field for: a yearly
 * closure (no bookable starts from one calendar date to another, such as
 * 24 December to 6 January) and whether the schedule keeps its region's
 * public holidays. The rules live beside the profiles (`SCHEDULE_RULES_KV`).
 * A closure shows in the host's settings as ordinary days off, and slots
 * check it again, so a day off the host removes does not reopen it.
 */
import type {
  AvailabilitySchedule,
  DateOverride,
} from '@app/features/scheduling/core/types';
import { registerLoadHook } from '../../../store/hooks';
import type { DemoStore } from '../../../store/store';
import {
  addDays,
  type DayNumber,
  dayNumber,
  isoDate,
  mondayOf,
  splitDay,
  todayIn,
} from '../shared/time';
import { profilesTable } from './model';

export const SCHEDULE_RULES_KV = 'scheduling:schedule-rules';

/** A yearly closure from `from` to `to` (`MM-DD`), both included; it may cross New Year. */
export type YearlyClosure = { from: string; to: string };

export type ScheduleRule = {
  closures: YearlyClosure[];
  /** False when the schedule ignores public holidays (it is open every day). */
  holidays: boolean;
  /**
   * The days off the closures wrote into the schedule (`yyyy-mm-dd`). The
   * world's time shift moves them with the schedule's own dates, so the
   * written days can be found again and rewritten for the current year.
   */
  closureDates: string[];
};

export type ScheduleRules = Record<string, ScheduleRule>;

export function scheduleRules(store: DemoStore): ScheduleRules {
  return store.kv.get<ScheduleRules>(SCHEDULE_RULES_KV) ?? {};
}

function monthDay(value: string): [number, number] | undefined {
  const match = /^(\d{2})-(\d{2})$/.exec(value);
  return match ? [Number(match[1]), Number(match[2])] : undefined;
}

/** The days of the closure that starts in `year`. */
function closureSeason(closure: YearlyClosure, year: number): DayNumber[] {
  const from = monthDay(closure.from);
  const to = monthDay(closure.to);
  if (!from || !to) return [];
  const start = dayNumber(year, from[0], from[1]);
  const crosses = to[0] * 100 + to[1] < from[0] * 100 + from[1];
  const end = dayNumber(crosses ? year + 1 : year, to[0], to[1]);
  const days: DayNumber[] = [];
  for (let day = start; day <= end && days.length < 366; day = addDays(day, 1))
    days.push(day);
  return days;
}

/** Whether `day` falls into one of the closures. */
export function isClosureDay(
  closures: readonly YearlyClosure[] | undefined,
  day: DayNumber
): boolean {
  if (!closures?.length) return false;
  const [year] = splitDay(day);
  return closures.some(
    (closure) =>
      closureSeason(closure, year - 1).includes(day) ||
      closureSeason(closure, year).includes(day)
  );
}

/** The closure days from `from` through the end of the following year. */
export function closureDays(
  closures: readonly YearlyClosure[],
  from: DayNumber
): DayNumber[] {
  const [year] = splitDay(from);
  const last = dayNumber(year + 1, 12, 31);
  const days = new Set<DayNumber>();
  for (const closure of closures) {
    for (const season of [year - 1, year, year + 1]) {
      for (const day of closureSeason(closure, season)) {
        if (day >= from && day <= last) days.add(day);
      }
    }
  }
  return [...days].sort((a, b) => a - b);
}

/**
 * The schedule with the closure days written as days off from `from` on,
 * replacing the days the rule wrote before (and any exception on a closure
 * day), and the rule with the days it wrote now.
 */
export function applyScheduleRule<T extends AvailabilitySchedule>(
  schedule: T,
  rule: ScheduleRule,
  from: DayNumber
): { schedule: T; rule: ScheduleRule } {
  const written = closureDays(rule.closures, from).map(isoDate);
  const replaced = new Set([...rule.closureDates, ...written]);
  const added: DateOverride[] = written.map((date) => ({ date, windows: [] }));
  return {
    schedule: {
      ...schedule,
      overrides: [
        ...schedule.overrides.filter(
          (override) => !replaced.has(override.date)
        ),
        ...added,
      ].sort((a, b) => a.date.localeCompare(b.date)),
    },
    rule: { ...rule, closureDates: written },
  };
}

/** Whether `date` (`yyyy-mm-dd`) is a day the rule wrote as a closure day. */
export function isRuleDate(
  rule: ScheduleRule | undefined,
  date: string
): boolean {
  return rule?.closureDates.includes(date) ?? false;
}

/** Where rules write from: the Monday of last week, as the holidays do. */
export function rulesFrom(now: Date): DayNumber {
  return addDays(mondayOf(todayIn(now)), -7);
}

/** Rewrites every ruled schedule's closure days for the current date. */
export function refreshScheduleRules(store: DemoStore, now: Date): void {
  const rules = scheduleRules(store);
  if (!Object.keys(rules).length) return;
  const from = rulesFrom(now);
  const next: ScheduleRules = { ...rules };
  const profiles = profilesTable(store);
  for (const profile of profiles.list()) {
    if (!profile.schedules.some((schedule) => rules[schedule.id])) continue;
    profiles.upsert({
      ...profile,
      schedules: profile.schedules.map((schedule) => {
        const rule = rules[schedule.id];
        if (!rule) return schedule;
        const applied = applyScheduleRule(schedule, rule, from);
        next[schedule.id] = applied.rule;
        return applied.schedule;
      }),
    });
  }
  store.kv.set(SCHEDULE_RULES_KV, next);
}

/** A day in the schedule's zone that is closed by its rule. */
export function closedByRule(
  rules: ScheduleRules,
  scheduleId: string,
  day: DayNumber
): boolean {
  return isClosureDay(rules[scheduleId]?.closures, day);
}

// The world's time shift moves every stored date; closure days belong to the
// calendar year, so they are written again for the current date on load.
registerLoadHook((store) => {
  try {
    refreshScheduleRules(store, new Date());
  } catch (error) {
    console.error('[demo] booking closures could not be refreshed', error);
  }
});
