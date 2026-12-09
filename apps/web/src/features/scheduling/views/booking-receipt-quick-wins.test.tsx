import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { BookingReceipt } from '../core/types';
import { BookingReceiptView } from './booking-receipt-view';

const downloadFile = vi.hoisted(() =>
  vi.fn(async (_blob: Blob, _name: string) => ({ saved: true }))
);
vi.mock('@app/lib/filesystem/download', () => ({ downloadFile }));
vi.mock('../primitives/booking-quick-wins', () => ({
  useBookingQuickWins: () => () => true,
}));

afterEach(cleanup);

const confirmed: BookingReceipt = {
  token: 'token',
  scheduleTimeZone: 'UTC',
  booking: {
    id: 'meeting',
    eventTypeId: 'intro',
    title: 'Introduction',
    name: 'Alex Morgan',
    email: 'alex@example.com',
    startsAt: '2026-09-18T17:00:00Z',
    endsAt: '2026-09-18T17:30:00Z',
    timeZone: 'UTC',
    hosts: ['host'],
    status: 'confirmed',
    location: 'Studio 4',
    answers: {},
    attendance: 'unknown',
    rescheduleCount: 0,
    rescheduledAt: null,
  },
};

function renderReceipt(receipt: BookingReceipt) {
  render(() => (
    <BookingReceiptView
      receipt={receipt}
      unavailable={false}
      cancel={async () => receipt.booking}
      loadSlots={async () => []}
      reschedule={async () => {}}
    />
  ));
}

it('downloads the booking as an .ics file', async () => {
  const user = userEvent.setup();
  renderReceipt(confirmed);
  expect(screen.getByText('You’re booked')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Add to calendar' }));
  await waitFor(() => expect(downloadFile).toHaveBeenCalledTimes(1));
  const [blob, name] = downloadFile.mock.calls[0] ?? [];
  expect(name).toBe('introduction.ics');
  const text = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob as Blob);
  });
  expect(text).toContain('DTSTART:20260918T170000Z');
  expect(text).toContain('LOCATION:Studio 4');
});

it('offers no calendar actions for a cancelled booking', () => {
  renderReceipt({
    ...confirmed,
    booking: { ...confirmed.booking, status: 'cancelled' },
  });
  expect(screen.getByText('Booking cancelled')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add to calendar' })).toBeNull();
});

it('shows when the booking ends, how long it lasts and the zone offset', () => {
  renderReceipt({
    ...confirmed,
    booking: { ...confirmed.booking, timeZone: 'Europe/Vienna' },
  });
  expect(screen.getByText(/7:00.PM.7:30.PM/)).toBeTruthy();
  expect(screen.getByText('30 minutes')).toBeTruthy();
  expect(screen.getByText(/Europe\/Vienna \(GMT\+2\)/)).toBeTruthy();
});

it('retries a booking that could not load', async () => {
  const user = userEvent.setup();
  const onRetry = vi.fn();
  render(() => (
    <BookingReceiptView
      unavailable
      onRetry={onRetry}
      cancel={async () => confirmed.booking}
      loadSlots={async () => []}
      reschedule={async () => {}}
    />
  ));
  expect(screen.getByRole('alert').textContent).toContain(
    'This page is not available'
  );
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it('turns a meeting address into a link to open', () => {
  renderReceipt({
    ...confirmed,
    booking: {
      ...confirmed.booking,
      location: 'https://meet.example/room-1',
    },
  });
  const link = screen.getByRole('link', { name: 'Open the meeting link' });
  expect(link.getAttribute('href')).toBe('https://meet.example/room-1');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  // A place's name stays plain text.
  cleanup();
  renderReceipt(confirmed);
  expect(
    screen.queryByRole('link', { name: 'Open the meeting link' })
  ).toBeNull();
  expect(screen.getByText('Studio 4')).toBeTruthy();
});
