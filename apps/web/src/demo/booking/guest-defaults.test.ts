import { describe, expect, it } from 'vitest';
import {
  DEMO_GUEST_TIME_ZONE,
  defaultGuestTimeZone,
  guestWeekStart,
} from './guest-defaults';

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
    expect(guestWeekStart(true)).toBe(1);
    expect(guestWeekStart(false)).toBe(0);
  });
});
