import { describe, expect, it } from 'vitest';
import type { BookingAccount } from './booking-account';
import {
  dayKey,
  overviewConnections,
  overviewCounts,
  overviewOpenItems,
} from './booking-overview';
import type { Booking, EventType } from './types';

const NOW = Date.parse('2026-10-07T10:00:00Z');
let nextId = 0;
const booking = (
  startsAt: string,
  minutes: number,
  status: Booking['status'] = 'confirmed'
): Booking => ({
  id: `b${nextId++}`,
  eventTypeId: 'e',
  title: 'Call',
  name: 'Guest',
  email: 'guest@example.com',
  startsAt,
  endsAt: new Date(Date.parse(startsAt) + minutes * 60_000).toISOString(),
  timeZone: 'UTC',
  hosts: [],
  status,
  attendance: 'unknown',
  rescheduleCount: 0,
  rescheduledAt: null,
  location: '',
  answers: {},
});
const link = (enabled: boolean) => ({ enabled }) as EventType;
const account = (over: Partial<BookingAccount> = {}): BookingAccount => ({
  emailLinkId: 'a',
  emailAddress: 'a@example.com',
  primary: true,
  needsReconnect: false,
  videoMeetings: true,
  ...over,
});

describe('dayKey', () => {
  it('reads the calendar day in the given zone', () => {
    const late = Date.parse('2026-10-07T23:30:00Z');
    expect(dayKey(late, 'UTC')).toBe('2026-10-07');
    expect(dayKey(late, 'Europe/Vienna')).toBe('2026-10-08');
  });
});

describe('overviewCounts', () => {
  const bookings = [
    booking('2026-10-07T08:00:00Z', 30), // earlier today, over
    booking('2026-10-07T10:15:00Z', 30), // later today
    booking('2026-10-07T12:00:00Z', 30, 'pending'), // later today, requested
    booking('2026-10-09T09:00:00Z', 30), // upcoming, not today
    booking('2026-10-08T09:00:00Z', 30, 'cancelled'),
  ];
  const profile = { eventTypes: [link(true), link(true), link(false)] };

  it('counts what is ahead, what is today, what waits and the live links', () => {
    expect(overviewCounts(bookings, profile, NOW, 'UTC')).toEqual({
      upcoming: 2,
      today: 2,
      pending: 1,
      links: 2,
    });
  });

  it('puts today on the viewer’s own calendar day', () => {
    const lateNow = Date.parse('2026-10-07T22:00:00Z');
    const nextDayInVienna = [booking('2026-10-07T22:30:00Z', 30)];
    expect(
      overviewCounts(nextDayInVienna, profile, lateNow, 'Europe/Vienna').today
    ).toBe(1);
    expect(overviewCounts(nextDayInVienna, profile, lateNow, 'UTC').today).toBe(
      1
    );
    const tomorrowUtc = [booking('2026-10-08T00:30:00Z', 30)];
    expect(overviewCounts(tomorrowUtc, profile, lateNow, 'UTC').today).toBe(0);
    expect(
      overviewCounts(tomorrowUtc, profile, lateNow, 'Europe/Vienna').today
    ).toBe(1);
  });

  it('counts nothing before the profile loads', () => {
    expect(overviewCounts([], undefined, NOW, 'UTC').links).toBe(0);
  });
});

describe('overviewConnections', () => {
  it('marks an inbox that lost its grant', () => {
    expect(
      overviewConnections([
        account(),
        account({ emailLinkId: 'b', primary: false, needsReconnect: true }),
      ]).map((connection) => connection.status)
    ).toEqual(['ready', 'attention']);
  });
});

describe('overviewOpenItems', () => {
  const bookings = [
    booking('2026-10-09T09:00:00Z', 30, 'pending'),
    booking('2026-10-09T10:00:00Z', 30, 'pending'),
    booking('2026-10-09T11:00:00Z', 30, 'failed'),
  ];

  it('lists only what needs the host, most urgent first', () => {
    expect(
      overviewOpenItems(
        bookings,
        { eventTypes: [link(false)] },
        [account({ needsReconnect: true })],
        NOW
      )
    ).toEqual([
      { kind: 'pending', count: 2 },
      { kind: 'failed', count: 1 },
      { kind: 'reconnect', count: 1 },
      { kind: 'disabled', count: 1 },
    ]);
  });

  it('asks for a calendar when none is connected and is empty when all is well', () => {
    expect(overviewOpenItems([], { eventTypes: [] }, [], NOW)).toEqual([
      { kind: 'noConnection', count: 1 },
    ]);
    expect(
      overviewOpenItems([], { eventTypes: [link(true)] }, [account()], NOW)
    ).toEqual([]);
  });
});
