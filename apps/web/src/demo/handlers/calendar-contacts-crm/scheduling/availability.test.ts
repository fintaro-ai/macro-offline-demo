import type { AvailabilitySchedule } from '@app/features/scheduling/core/types';
import { describe, expect, it } from 'vitest';
import {
  bookableWith,
  freeHosts,
  freeSlots,
  roundRobinHost,
  type SlotQuery,
  windowsOn,
} from './availability';
import { holidaysOf, isHolidayFor, withHolidays } from './holidays';

const VIENNA: AvailabilitySchedule = {
  id: 'hours',
  name: 'Working hours',
  timeZone: 'Europe/Vienna',
  weekly: [1, 2, 3, 4, 5].map((day) => ({
    day,
    windows: [{ start: '09:00', end: '12:00' }],
  })),
  overrides: [
    { date: '2026-12-09', windows: [{ start: '10:00', end: '11:00' }] },
  ],
};

const EVENT: SlotQuery['eventType'] = {
  mode: 'individual',
  hosts: ['lena'],
  durationMinutes: 30,
  beforeMinutes: 0,
  afterMinutes: 0,
  noticeMinutes: 0,
  horizonDays: 60,
  intervalMinutes: 30,
  dailyLimit: null,
};

// Thursday 2026-12-03, 08:00 in Vienna.
const NOW = Date.parse('2026-12-03T07:00:00Z');

function query(overrides: Partial<SlotQuery> = {}): SlotQuery {
  return {
    schedule: VIENNA,
    eventType: EVENT,
    date: '2026-12-07',
    guestTimeZone: 'Europe/Vienna',
    nowMs: NOW,
    busy: {},
    bookedOn: () => 0,
    ...overrides,
  };
}

const times = (slots: { startsAt: string }[]) =>
  slots.map((slot) => slot.startsAt.slice(11, 16));

describe('windowsOn', () => {
  it('uses the weekly hours, and an exception instead on its date', () => {
    expect(windowsOn(VIENNA, 20261207)).toEqual([[540, 720]]);
    expect(windowsOn(VIENNA, 20261209)).toEqual([[600, 660]]);
    expect(windowsOn(VIENNA, 20261206)).toEqual([]);
  });
});

describe('freeSlots', () => {
  it('offers every interval of the day in UTC', () => {
    expect(times(freeSlots(query()))).toEqual([
      '08:00',
      '08:30',
      '09:00',
      '09:30',
      '10:00',
      '10:30',
    ]);
  });

  it('shows the same slots at the guest’s clock in another zone', () => {
    const london = freeSlots(query({ guestTimeZone: 'Europe/London' }));
    expect(times(london)).toEqual([
      '08:00',
      '08:30',
      '09:00',
      '09:30',
      '10:00',
      '10:30',
    ]);
  });

  it('keeps the buffers around busy times free', () => {
    const slots = freeSlots(
      query({
        eventType: { ...EVENT, beforeMinutes: 15, afterMinutes: 15 },
        busy: {
          lena: [
            {
              start: Date.parse('2026-12-07T09:00:00Z'),
              end: Date.parse('2026-12-07T09:30:00Z'),
            },
          ],
        },
      })
    );
    expect(times(slots)).toEqual(['08:00', '10:00', '10:30']);
  });

  it('respects the minimum notice and the booking window', () => {
    const notice = freeSlots(
      query({ date: '2026-12-03', eventType: { ...EVENT, noticeMinutes: 120 } })
    );
    expect(times(notice)).toEqual(['09:00', '09:30', '10:00', '10:30']);
    expect(
      freeSlots(query({ eventType: { ...EVENT, horizonDays: 2 } }))
    ).toEqual([]);
  });

  it('offers nothing once the daily limit is booked', () => {
    expect(
      freeSlots(
        query({ eventType: { ...EVENT, dailyLimit: 2 }, bookedOn: () => 2 })
      )
    ).toEqual([]);
    expect(
      freeSlots(
        query({ eventType: { ...EVENT, dailyLimit: 2 }, bookedOn: () => 1 })
      )
    ).toHaveLength(6);
  });

  it('needs every host of a collective event and one of a round robin', () => {
    const busy = {
      sophie: [
        {
          start: Date.parse('2026-12-07T08:00:00Z'),
          end: Date.parse('2026-12-07T09:00:00Z'),
        },
      ],
    };
    const collective = freeSlots(
      query({
        eventType: { ...EVENT, mode: 'collective', hosts: ['lena', 'sophie'] },
        busy,
      })
    );
    expect(times(collective)).toEqual(['09:00', '09:30', '10:00', '10:30']);
    const roundRobin = freeSlots(
      query({
        eventType: { ...EVENT, mode: 'roundRobin', hosts: ['lena', 'sophie'] },
        busy,
      })
    );
    expect(roundRobin).toHaveLength(6);
    expect(roundRobin[0]!.hosts).toEqual(['lena']);
    expect(roundRobin[2]!.hosts).toEqual(['lena', 'sophie']);
  });

  it('closes on a holiday exception', () => {
    const schedule = withHolidays(VIENNA, 20261201);
    expect(freeSlots(query({ schedule, date: '2026-12-08' }))).toEqual([]);
  });
});

describe('hosts', () => {
  it('finds the free hosts and whether the mode can book with them', () => {
    const q = {
      eventType: { ...EVENT, hosts: ['a', 'b'] },
      busy: { a: [{ start: 0, end: 100 }] },
    };
    expect(freeHosts(q, 50, 60)).toEqual(['b']);
    expect(bookableWith({ mode: 'roundRobin', hosts: ['a', 'b'] }, ['b'])).toBe(
      true
    );
    expect(bookableWith({ mode: 'collective', hosts: ['a', 'b'] }, ['b'])).toBe(
      false
    );
    expect(bookableWith({ mode: 'individual', hosts: [] }, [])).toBe(false);
  });

  it('gives a round-robin booking to the least-booked free host', () => {
    const load = (host: string) =>
      ({ sophie: 3, jonas: 1, lena: 1 })[host] ?? 0;
    expect(
      roundRobinHost(
        ['sophie', 'jonas', 'lena'],
        ['sophie', 'jonas', 'lena'],
        load
      )
    ).toBe('jonas');
    expect(
      roundRobinHost(['sophie', 'lena'], ['sophie', 'jonas', 'lena'], load)
    ).toBe('lena');
    expect(roundRobinHost([], ['sophie'], load)).toBeUndefined();
  });
});

describe('holidays', () => {
  it('lists Austrian and Berlin holidays', () => {
    expect(holidaysOf('AT', 2026)).toContain(20261208);
    expect(holidaysOf('AT', 2026)).toContain(20261026);
    expect(holidaysOf('DE-BE', 2026)).not.toContain(20261208);
    expect(holidaysOf('DE-BE', 2026)).toContain(20261003);
    // Good Friday and Easter Monday 2027 (Easter is on 28 March).
    expect(holidaysOf('DE-BE', 2027)).toEqual(
      expect.arrayContaining([20270326, 20270329, 20270308])
    );
  });

  it('adds days off from a date on, keeping existing exceptions', () => {
    const schedule = withHolidays(
      {
        ...VIENNA,
        overrides: [
          { date: '2026-12-24', windows: [{ start: '09:00', end: '10:00' }] },
        ],
      },
      20261201
    );
    const dates = schedule.overrides.map((override) => override.date);
    expect(dates[0]).toBe('2026-12-08');
    expect(dates.filter((date) => date === '2026-12-24')).toHaveLength(1);
    expect(
      schedule.overrides.find((override) => override.date === '2026-12-24')!
        .windows
    ).toHaveLength(1);
    expect(dates).toContain('2027-12-26');
    expect(dates.some((date) => date < '2026-12-01')).toBe(false);
    expect(isHolidayFor(schedule, '2026-12-08')).toBe(true);
    expect(isHolidayFor({ timeZone: 'Europe/Berlin' }, '2026-12-08')).toBe(
      false
    );
    expect(
      withHolidays({ ...VIENNA, timeZone: 'America/New_York' }, 20261201)
        .overrides
    ).toHaveLength(1);
  });
});
