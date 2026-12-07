import {
  formatSlotTime,
  prefersTwelveHour,
  weekStartsOn,
} from '@app/features/scheduling/core/booking-slots';
import { describe, expect, it } from 'vitest';
import {
  DEMO_GUEST_TIME_ZONE,
  defaultGuestTimeZone,
  guestHourCycle,
  guestTwelveHour,
  guestWeekStart,
} from './guest-defaults';

// 16:00 in Vienna on a winter day.
const AFTERNOON = '2026-12-07T15:00:00Z';

describe('defaultGuestTimeZone', () => {
  it('opens a direct guest link in Vienna, even in a UTC browser', () => {
    expect(
      defaultGuestTimeZone({ demo: true, search: '', browserZone: 'UTC' })
    ).toBe(DEMO_GUEST_TIME_ZONE);
    expect(
      defaultGuestTimeZone({
        demo: true,
        search: '?demo-sim=1',
        browserZone: 'UTC',
      })
    ).toBe('Europe/Vienna');
  });

  it('keeps the zone a simulator frame gives the guest’s device', () => {
    expect(
      defaultGuestTimeZone({
        demo: true,
        search: '?demo-sim=1&demo-tz=America%2FNew_York',
        browserZone: 'America/New_York',
      })
    ).toBe('America/New_York');
  });

  it('leaves Macro outside the demo on the browser’s zone', () => {
    expect(
      defaultGuestTimeZone({ demo: false, search: '', browserZone: 'UTC' })
    ).toBe('UTC');
  });
});

describe('guestWeekStart', () => {
  it('starts the demo’s month grid on Monday and Macro’s on Sunday', () => {
    expect(guestWeekStart(0, true)).toBe(1);
    expect(guestWeekStart(0, false)).toBe(0);
  });

  it('starts the next picker on Monday in the demo, even in English', () => {
    expect(weekStartsOn('en-US')).toBe(0);
    expect(guestWeekStart(weekStartsOn('en-US'), true)).toBe(1);
    expect(guestWeekStart(weekStartsOn('en-US'), false)).toBe(0);
    expect(guestWeekStart(weekStartsOn('de-AT'), false)).toBe(1);
  });
});

describe('24-hour clock', () => {
  it('starts the next picker on 24 hours in the demo, even in English', () => {
    expect(prefersTwelveHour('en-US')).toBe(true);
    const twelveHour = guestTwelveHour(prefersTwelveHour('en-US'), true);
    expect(twelveHour).toBe(false);
    expect(
      formatSlotTime(AFTERNOON, {
        timeZone: DEMO_GUEST_TIME_ZONE,
        locale: 'en-US',
        twelveHour,
      })
    ).toBe('16:00');
    expect(guestTwelveHour(true, false)).toBe(true);
  });

  it('writes the old picker’s times as 16:00 in the demo, in either language', () => {
    for (const locale of ['en-US', 'de-AT']) {
      const time = new Date(AFTERNOON).toLocaleTimeString(locale, {
        timeZone: DEMO_GUEST_TIME_ZONE,
        hour: 'numeric',
        minute: '2-digit',
        ...guestHourCycle(true),
      });
      expect(time).toBe('16:00');
    }
    const header = new Date(AFTERNOON).toLocaleString('en-US', {
      timeZone: DEMO_GUEST_TIME_ZONE,
      dateStyle: 'full',
      timeStyle: 'short',
      ...guestHourCycle(true),
    });
    expect(header).toContain('16:00');
    expect(header).not.toMatch(/PM/);
  });

  it('leaves Macro outside the demo on the locale’s clock', () => {
    expect(guestHourCycle(false)).toEqual({});
    expect(
      new Date(AFTERNOON).toLocaleTimeString('en-US', {
        timeZone: DEMO_GUEST_TIME_ZONE,
        hour: 'numeric',
        minute: '2-digit',
        ...guestHourCycle(false),
      })
    ).toMatch(/4:00\sPM/);
  });
});
