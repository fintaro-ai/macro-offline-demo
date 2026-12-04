import { describe, expect, it } from 'vitest';
import { bookingHistory } from './scheduling-history';

const OPTIONS = {
  prefix: 'test',
  weeks: 12,
  perWeek: [4, 7] as [number, number],
  types: [
    { key: 'intro', durationMinutes: 30, weight: 3 },
    { key: 'demo', durationMinutes: 45, weight: 1 },
  ],
  guests: [
    { name: 'A', email: 'a@x.example', company: 'X' },
    { name: 'B', email: 'b@y.example', company: 'Y' },
  ],
};

describe('bookingHistory', () => {
  it('is deterministic', () => {
    expect(bookingHistory(OPTIONS)).toEqual(bookingHistory(OPTIONS));
  });

  it('spreads plausible numbers over the past weeks on weekdays', () => {
    const history = bookingHistory(OPTIONS);
    expect(history.length).toBeGreaterThanOrEqual(12 * 4);
    expect(history.length).toBeLessThanOrEqual(12 * 9);
    expect(new Set(history.map((entry) => entry.week)).size).toBe(12);
    for (const entry of history) {
      expect(entry.week).toBeLessThan(0);
      expect(entry.weekday).toBeGreaterThanOrEqual(1);
      expect(entry.weekday).toBeLessThanOrEqual(5);
      if (entry.weekday === 5) expect(entry.start < '13:00').toBe(true);
      if (entry.status === 'cancelled')
        expect(entry.attendance).toBe('unknown');
    }
    const attended = history.filter(
      (entry) => entry.attendance === 'attended'
    ).length;
    expect(attended / history.length).toBeGreaterThan(0.6);
    expect(history.some((entry) => entry.attendance === 'guestNoShow')).toBe(
      true
    );
    expect(history.some((entry) => entry.type === 'demo')).toBe(true);
  });

  it('never puts two bookings in neighbouring slots or on a taken one', () => {
    const taken = new Set(['-1:2:10:00']);
    const history = bookingHistory({ ...OPTIONS, taken });
    const slots = history.map(
      (entry) => `${entry.week}:${entry.weekday}:${entry.start}`
    );
    expect(new Set(slots).size).toBe(slots.length);
    expect(slots).not.toContain('-1:2:10:00');
    expect(slots).not.toContain('-1:2:09:30');
    expect(slots).not.toContain('-1:2:10:30');
  });

  it('adds the running week on request', () => {
    const history = bookingHistory({ ...OPTIONS, currentWeek: true });
    const past = bookingHistory(OPTIONS);
    expect(history.slice(0, past.length)).toEqual(past);
    const running = history.slice(past.length);
    expect(running.length).toBeGreaterThanOrEqual(4);
    expect(running.every((entry) => entry.week === 0)).toBe(true);
  });

  it('returns nothing without types or guests', () => {
    expect(bookingHistory({ ...OPTIONS, types: [] })).toEqual([]);
    expect(bookingHistory({ ...OPTIONS, guests: [] })).toEqual([]);
  });
});
