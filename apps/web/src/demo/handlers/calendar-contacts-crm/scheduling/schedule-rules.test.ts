import type { AvailabilitySchedule } from '@app/features/scheduling/core/types';
import { describe, expect, it } from 'vitest';
import {
  applyScheduleRule,
  closureDays,
  isClosureDay,
  type ScheduleRule,
} from './schedule-rules';

const CHRISTMAS = [{ from: '12-24', to: '01-06' }];

const SCHEDULE: AvailabilitySchedule = {
  id: 'talk',
  name: 'Meeting hours',
  timeZone: 'Europe/Vienna',
  weekly: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    day,
    windows: [{ start: '10:30', end: '22:00' }],
  })),
  overrides: [{ date: '2026-12-15', windows: [] }],
};

const RULE: ScheduleRule = {
  closures: CHRISTMAS,
  holidays: false,
  closureDates: [],
};

describe('yearly closures', () => {
  it('closes 24 December through 6 January, across New Year', () => {
    expect(isClosureDay(CHRISTMAS, 20261223)).toBe(false);
    expect(isClosureDay(CHRISTMAS, 20261224)).toBe(true);
    expect(isClosureDay(CHRISTMAS, 20261231)).toBe(true);
    expect(isClosureDay(CHRISTMAS, 20270101)).toBe(true);
    expect(isClosureDay(CHRISTMAS, 20270106)).toBe(true);
    expect(isClosureDay(CHRISTMAS, 20270107)).toBe(false);
  });

  it('lists the closure days from a date through the next year', () => {
    const days = closureDays(CHRISTMAS, 20261130);
    expect(days[0]).toBe(20261224);
    expect(days).toContain(20270106);
    expect(days).toContain(20271224);
    expect(days.at(-1)).toBe(20271231);
    expect(days).toHaveLength(14 + 14 - 6);
  });

  it('starts inside a closure that began the year before', () => {
    expect(closureDays(CHRISTMAS, 20270102).slice(0, 5)).toEqual([
      20270102, 20270103, 20270104, 20270105, 20270106,
    ]);
  });
});

describe('applyScheduleRule', () => {
  it('writes the closure as days off and keeps other exceptions', () => {
    const { schedule, rule } = applyScheduleRule(SCHEDULE, RULE, 20261130);
    const off = schedule.overrides.map((override) => override.date);
    expect(off).toContain('2026-12-15');
    expect(off).toContain('2026-12-24');
    expect(off).toContain('2027-01-06');
    expect(off).not.toContain('2026-12-23');
    expect(off).not.toContain('2027-01-07');
    expect(rule.closureDates).toContain('2026-12-24');
    expect(
      schedule.overrides.filter((override) => override.windows.length)
    ).toEqual([]);
  });

  it('replaces the days it wrote before when the world moved', () => {
    const first = applyScheduleRule(SCHEDULE, RULE, 20261130);
    // The world's time shift moved every stored date by three days.
    const shift = (date: string) => {
      const day = new Date(`${date}T00:00:00Z`);
      day.setUTCDate(day.getUTCDate() + 3);
      return day.toISOString().slice(0, 10);
    };
    const moved = {
      schedule: {
        ...first.schedule,
        overrides: first.schedule.overrides.map((override) => ({
          ...override,
          date: shift(override.date),
        })),
      },
      rule: {
        ...first.rule,
        closureDates: first.rule.closureDates.map(shift),
      },
    };
    const again = applyScheduleRule(moved.schedule, moved.rule, 20261130);
    const off = again.schedule.overrides.map((override) => override.date);
    // The time off the host set moved with the world; the closure did not.
    expect(off).toContain('2026-12-18');
    expect(off).toContain('2026-12-24');
    for (const stale of ['2027-01-07', '2027-01-08', '2027-01-09'])
      expect(off).not.toContain(stale);
    expect(new Set(off).size).toBe(off.length);
  });
});
