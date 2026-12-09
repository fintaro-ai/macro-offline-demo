import { cleanup, render, screen, within } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { BookingOverview, type BookingOverviewData } from './booking-overview';

afterEach(cleanup);

const data: BookingOverviewData = {
  counts: { upcoming: 5, today: 2, pending: 3, links: 4 },
  connections: [
    { id: 'a', address: 'ada@example.com', primary: true, status: 'ready' },
    {
      id: 'b',
      address: 'grace@example.com',
      primary: false,
      status: 'attention',
    },
  ],
  openItems: [
    { kind: 'pending', count: 3 },
    { kind: 'reconnect', count: 1 },
    { kind: 'disabled', count: 1 },
  ],
  viewerZone: 'America/New_York',
  guestZone: 'Europe/Vienna',
};

function setup(
  over: Partial<BookingOverviewData> = {},
  withCalendarSettings = false
) {
  const onShowBookings = vi.fn();
  const onShowLinks = vi.fn();
  const onOpenCalendarSettings = vi.fn();
  render(() => (
    <BookingOverview
      data={{ ...data, ...over }}
      onShowBookings={onShowBookings}
      onShowLinks={onShowLinks}
      onOpenCalendarSettings={
        withCalendarSettings ? onOpenCalendarSettings : undefined
      }
    />
  ));
  return { onShowBookings, onShowLinks, onOpenCalendarSettings };
}

it('shows the four counters', () => {
  setup();
  const values = [...document.querySelectorAll('[data-overview-counter]')].map(
    (el) => el.textContent
  );
  expect(values).toEqual([
    '5Upcoming bookings',
    '2Bookings today',
    '3Awaiting confirmation',
    '4Active links',
  ]);
});

it('shows each calendar with its status', () => {
  setup();
  const ready = document.querySelector('[data-connection-status="ready"]');
  const attention = document.querySelector(
    '[data-connection-status="attention"]'
  );
  expect(ready?.textContent).toContain('ada@example.com');
  expect(ready?.textContent).toContain('Connected');
  expect(attention?.textContent).toContain('Needs attention');
});

it('names both time zones and says when they differ', () => {
  setup();
  expect(screen.getByText(/America\/New York \(GMT-[45]\)/)).toBeTruthy();
  expect(screen.getByText(/Europe\/Vienna \(GMT\+[12]\)/)).toBeTruthy();
  expect(
    screen.getByText('Your calendar and your guests use different time zones.')
  ).toBeTruthy();
});

it('keeps quiet about the zones when they match', () => {
  setup({ guestZone: 'America/New_York' });
  expect(
    screen.queryByText(
      'Your calendar and your guests use different time zones.'
    )
  ).toBeNull();
});

it('opens bookings or links from what is still open', async () => {
  const user = userEvent.setup();
  const { onShowBookings, onShowLinks } = setup();
  const pending = document.querySelector('[data-open-item="pending"]');
  expect(pending?.textContent).toContain(
    '3 bookings are waiting for your confirmation'
  );
  await user.click(
    within(pending as HTMLElement).getByRole('button', {
      name: 'Show bookings',
    })
  );
  expect(onShowBookings).toHaveBeenCalledTimes(1);
  const disabled = document.querySelector('[data-open-item="disabled"]');
  await user.click(
    within(disabled as HTMLElement).getByRole('button', { name: 'Show links' })
  );
  expect(onShowLinks).toHaveBeenCalledTimes(1);
  // Without a settings shortcut a calendar that needs reconnecting has none.
  const reconnect = document.querySelector('[data-open-item="reconnect"]');
  expect(within(reconnect as HTMLElement).queryByRole('button')).toBeNull();
});

it('opens the calendar settings from a calendar that needs reconnecting or is missing', async () => {
  const user = userEvent.setup();
  const { onOpenCalendarSettings } = setup(
    {
      openItems: [
        { kind: 'reconnect', count: 1 },
        { kind: 'noConnection', count: 1 },
      ],
    },
    true
  );
  const reconnect = document.querySelector('[data-open-item="reconnect"]');
  await user.click(
    within(reconnect as HTMLElement).getByRole('button', {
      name: 'Calendar settings',
    })
  );
  const missing = document.querySelector('[data-open-item="noConnection"]');
  await user.click(
    within(missing as HTMLElement).getByRole('button', {
      name: 'Calendar settings',
    })
  );
  expect(onOpenCalendarSettings).toHaveBeenCalledTimes(2);
});

it('says nothing is waiting when all is well, and asks for a calendar when none is connected', () => {
  setup({ openItems: [], connections: [] });
  expect(screen.getByText('Nothing is waiting for you.')).toBeTruthy();
  expect(screen.getByText(/No calendar is connected\./)).toBeTruthy();
});

it('shows a loading state at the final size until the data arrives', () => {
  render(() => (
    <BookingOverview onShowBookings={vi.fn()} onShowLinks={vi.fn()} />
  ));
  expect(
    screen.getByRole('status', { name: 'Loading your overview' })
  ).toBeTruthy();
});
