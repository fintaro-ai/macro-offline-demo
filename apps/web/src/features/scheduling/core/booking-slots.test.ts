import { describe, expect, it } from 'vitest';
import {
  bookingIcs,
  dayPartOf,
  firstOpenDay,
  formatSlotTime,
  groupSlotsByDayPart,
  monthGrid,
  moveDay,
  prefersTwelveHour,
  weekdayHeaders,
  weekStartsOn,
} from './booking-slots';

const slot = (startsAt: string) => ({
  startsAt,
  endsAt: new Date(Date.parse(startsAt) + 30 * 60_000).toISOString(),
});

describe('groupSlotsByDayPart', () => {
  it('groups by the guest clock, in day order, without empty parts', () => {
    // Vienna is UTC+1 in January.
    const slots = [
      slot('2027-01-12T07:30:00Z'), // 08:30
      slot('2027-01-12T10:30:00Z'), // 11:30
      slot('2027-01-12T11:00:00Z'), // 12:00
      slot('2027-01-12T17:00:00Z'), // 18:00
    ];
    const groups = groupSlotsByDayPart(slots, 'Europe/Vienna');
    expect(groups.map((g) => [g.part, g.slots.length])).toEqual([
      ['morning', 2],
      ['afternoon', 1],
      ['evening', 1],
    ]);
    expect(
      groupSlotsByDayPart(slots.slice(0, 2), 'Europe/Vienna')
    ).toHaveLength(1);
  });

  it('moves a slot to another part when the zone changes', () => {
    const [group] = groupSlotsByDayPart(
      [slot('2027-01-12T11:00:00Z')],
      'America/New_York'
    );
    expect(group?.part).toBe('morning');
  });

  it('puts the boundaries at noon and 17:00', () => {
    expect(dayPartOf(11)).toBe('morning');
    expect(dayPartOf(12)).toBe('afternoon');
    expect(dayPartOf(16)).toBe('afternoon');
    expect(dayPartOf(17)).toBe('evening');
  });
});

describe('clock', () => {
  it('follows the locale by default', () => {
    expect(prefersTwelveHour('en-US')).toBe(true);
    expect(prefersTwelveHour('de-AT')).toBe(false);
  });

  it('formats on the chosen clock', () => {
    const at = '2027-01-12T14:05:00Z';
    expect(
      formatSlotTime(at, {
        timeZone: 'UTC',
        locale: 'en-US',
        twelveHour: false,
      })
    ).toBe('14:05');
    expect(
      formatSlotTime(at, { timeZone: 'UTC', locale: 'de-DE', twelveHour: true })
    ).toMatch(/^2:05/);
  });
});

describe('month grid', () => {
  it('starts weeks on Monday in Europe and Sunday in the US', () => {
    expect(weekStartsOn('de-AT')).toBe(1);
    expect(weekStartsOn('de')).toBe(1);
    expect(weekStartsOn('en-US')).toBe(0);
    expect(weekStartsOn('en')).toBe(0);
    expect(weekStartsOn('en-GB')).toBe(1);
  });

  it('lays out six full weeks from the week start', () => {
    // 2027-02-01 is a Monday.
    const monday = monthGrid('2027-02-01', 1);
    expect(monday).toHaveLength(42);
    expect(monday[0]).toBe('2027-02-01');
    const sunday = monthGrid('2027-02-10', 0);
    expect(sunday[0]).toBe('2027-01-31');
    expect(monthGrid('nope', 1)).toEqual([]);
  });

  it('names weekdays from the week start', () => {
    const headers = weekdayHeaders('de-DE', 1);
    expect(headers[0]?.long).toBe('Montag');
    expect(headers[6]?.long).toBe('Sonntag');
    expect(weekdayHeaders('en-US', 0)[0]?.long).toBe('Sunday');
  });

  it('keeps German and English weekday headers apart', () => {
    // One letter repeats (D, M, S), so two letters name each day.
    expect(weekdayHeaders('de-DE', 1).map((day) => day.short)).toEqual([
      'Mo',
      'Di',
      'Mi',
      'Do',
      'Fr',
      'Sa',
      'So',
    ]);
    expect(weekdayHeaders('en-US', 1).map((day) => day.short)).toEqual([
      'Mo',
      'Tu',
      'We',
      'Th',
      'Fr',
      'Sa',
      'Su',
    ]);
  });

  it('pads 24-hour slot times and leaves 12-hour times alone', () => {
    const at = '2027-01-12T08:05:00Z';
    expect(
      formatSlotTime(at, {
        timeZone: 'UTC',
        locale: 'de-DE',
        twelveHour: false,
      })
    ).toBe('08:05');
    expect(
      formatSlotTime(at, { timeZone: 'UTC', locale: 'en-US', twelveHour: true })
    ).toMatch(/^8:05/);
  });

  it('moves by day and week with the arrow keys', () => {
    expect(moveDay('2027-02-28', 'ArrowRight')).toBe('2027-03-01');
    expect(moveDay('2027-03-01', 'ArrowLeft')).toBe('2027-02-28');
    expect(moveDay('2027-03-01', 'ArrowUp')).toBe('2027-02-22');
    expect(moveDay('2027-03-01', 'ArrowDown')).toBe('2027-03-08');
    expect(moveDay('2027-03-01', 'Enter')).toBeUndefined();
  });
});

describe('firstOpenDay', () => {
  it('asks day by day and stops at the first with a slot', async () => {
    const asked: string[] = [];
    const found = await firstOpenDay('2027-01-30', 10, async (day) => {
      asked.push(day);
      return day === '2027-02-02' ? [slot('2027-02-02T09:00:00Z')] : [];
    });
    expect(found?.day).toBe('2027-02-02');
    expect(asked).toEqual([
      '2027-01-30',
      '2027-01-31',
      '2027-02-01',
      '2027-02-02',
    ]);
  });

  it('gives up after the limit and when cancelled', async () => {
    let calls = 0;
    const none = async () => {
      calls++;
      return [];
    };
    expect(await firstOpenDay('2027-01-01', 3, none)).toBeUndefined();
    expect(calls).toBe(3);
    calls = 0;
    expect(
      await firstOpenDay('2027-01-01', 30, none, () => calls >= 2)
    ).toBeUndefined();
    expect(calls).toBe(2);
  });
});

describe('bookingIcs', () => {
  it('writes one escaped event in UTC', () => {
    const ics = bookingIcs({
      id: 'b1',
      title: 'Intro call; 30 min, online',
      startsAt: '2027-01-12T09:00:00.000Z',
      endsAt: '2027-01-12T09:30:00.000Z',
      location: 'Vienna',
      now: '2027-01-01T00:00:00.000Z',
    });
    const lines = ics.trimEnd().split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('DTSTART:20270112T090000Z');
    expect(lines).toContain('DTEND:20270112T093000Z');
    expect(lines).toContain('DTSTAMP:20270101T000000Z');
    expect(lines).toContain('SUMMARY:Intro call\\; 30 min\\, online');
    expect(lines).toContain('LOCATION:Vienna');
    expect(lines.at(-1)).toBe('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
  });

  it('leaves out an empty location', () => {
    const ics = bookingIcs({
      id: 'b2',
      title: 'Call',
      startsAt: '2027-01-12T09:00:00Z',
      endsAt: '2027-01-12T09:30:00Z',
      location: '',
    });
    expect(ics).not.toContain('LOCATION');
  });
});
