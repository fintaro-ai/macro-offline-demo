import { describe, expect, it } from 'vitest';
import {
  formatDayHeading,
  formatTimeRange,
  minutesBetween,
  zoneLabel,
  zoneOffset,
} from './booking-display';

describe('zone label', () => {
  it('adds the offset in force on the day, so winter and summer differ', () => {
    expect(
      zoneOffset('Europe/Vienna', 'en-US', new Date('2027-01-12T12:00:00Z'))
    ).toBe('GMT+1');
    expect(
      zoneOffset('Europe/Vienna', 'en-US', new Date('2027-07-12T12:00:00Z'))
    ).toBe('GMT+2');
    expect(
      zoneOffset('Asia/Kolkata', 'en-US', new Date('2027-01-12T12:00:00Z'))
    ).toBe('GMT+5:30');
  });

  it('writes the zone name without underscores and keeps an unknown zone readable', () => {
    expect(
      zoneLabel('America/New_York', 'en-US', new Date('2027-01-12T12:00:00Z'))
    ).toBe('America/New York (GMT-5)');
    expect(zoneLabel('Not/AZone', 'en-US')).toBe('Not/AZone');
  });
});

describe('booking time display', () => {
  it('writes a day heading without shifting it across zones', () => {
    expect(formatDayHeading('2026-12-09', 'de-DE')).toBe(
      'Mittwoch, 9. Dezember'
    );
    expect(formatDayHeading('2026-12-09', 'en-US')).toBe(
      'Wednesday, December 9'
    );
  });

  it('writes the start and end on the chosen clock in the guest zone', () => {
    expect(
      formatTimeRange('2026-12-09T08:00:00Z', '2026-12-09T08:30:00Z', {
        timeZone: 'Europe/Vienna',
        locale: 'de-DE',
        hourCycle: 'h23',
      })
    ).toBe('09:00–09:30');
    expect(
      formatTimeRange('2026-12-09T08:00:00Z', '2026-12-09T08:30:00Z', {
        timeZone: 'UTC',
        locale: 'en-US',
        hourCycle: 'h12',
      })
    ).toMatch(/^8:00\s?AM–8:30\s?AM$/);
  });

  it('counts whole minutes between two instants', () => {
    expect(minutesBetween('2026-12-09T08:00:00Z', '2026-12-09T08:45:00Z')).toBe(
      45
    );
  });
});
