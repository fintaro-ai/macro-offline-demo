process.env.TZ = 'UTC';

import { cleanup, render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  type SchedulingCapabilities,
  SchedulingProvider,
} from '../context/scheduling-context';
import type { Booking, EventType, SchedulingProfile } from '../core/types';
import type { SchedulingOwner } from '../primitives/create-scheduling-owner';
import { BookingOverviewView } from './booking-overview-view';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-07T10:00:00Z'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const booking = (id: string, startsAt: string, status: Booking['status']) =>
  ({
    id,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 30 * 60_000).toISOString(),
    status,
  }) as Booking;

function setup(options: { accounts?: boolean } = {}) {
  const profile = {
    eventTypes: [{ enabled: true }, { enabled: false }] as EventType[],
  } as SchedulingProfile;
  const owner = {
    source: {
      profile: () => profile,
      bookings: () => [
        booking('a', '2026-10-07T12:00:00Z', 'confirmed'),
        booking('b', '2026-10-09T12:00:00Z', 'pending'),
      ],
    },
  } as unknown as SchedulingOwner;
  const capabilities = {
    bookingAccounts: () =>
      options.accounts === false
        ? []
        : [
            {
              emailLinkId: 'x',
              emailAddress: 'host@example.com',
              primary: true,
              needsReconnect: false,
              videoMeetings: true,
            },
          ],
  } as unknown as SchedulingCapabilities;
  const onShowBookings = vi.fn();
  const onShowLinks = vi.fn();
  render(() => (
    <SchedulingProvider value={capabilities}>
      <BookingOverviewView
        owner={owner}
        onShowBookings={onShowBookings}
        onShowLinks={onShowLinks}
      />
    </SchedulingProvider>
  ));
  return { onShowBookings, onShowLinks };
}

it('derives the counters from the owner’s bookings and links', () => {
  setup();
  const values = [...document.querySelectorAll('[data-overview-counter]')].map(
    (el) => el.textContent
  );
  expect(values).toEqual([
    '1Upcoming bookings',
    '1Bookings today',
    '1Awaiting confirmation',
    '1Active links',
  ]);
  expect(screen.getByText('host@example.com')).toBeTruthy();
});

it('opens the bookings and links tabs from what is still open', async () => {
  const user = userEvent.setup();
  const { onShowBookings, onShowLinks } = setup();
  await user.click(screen.getByRole('button', { name: 'Show bookings' }));
  await user.click(screen.getByRole('button', { name: 'Show links' }));
  expect(onShowBookings).toHaveBeenCalledTimes(1);
  expect(onShowLinks).toHaveBeenCalledTimes(1);
});

it('asks for a calendar when none is connected', () => {
  setup({ accounts: false });
  expect(
    screen.getAllByText(/No calendar is connected/).length
  ).toBeGreaterThan(0);
  expect(
    screen.getByText('Connect a calendar to check for conflicts')
  ).toBeTruthy();
});
