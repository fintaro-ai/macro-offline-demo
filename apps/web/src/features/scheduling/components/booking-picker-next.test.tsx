process.env.TZ = 'UTC';

import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BookingReceipt, PublicEvent, PublicProfile } from '../core/types';
import type { BookingSource } from '../primitives/booking-flow';
import { BookingPickerNext } from './booking-picker-next';

// The scheduling project has no SVG loader for the combobox's icons, and the
// time zone picker is not under test here.
vi.mock('@app/features/reminders/TimezoneSelect', () => ({
  TimezoneSelect: (props: { value: string }) => <span>{props.value}</span>,
}));

const intro: PublicEvent = {
  id: 'event-intro',
  title: 'Intro call',
  slug: 'intro',
  description: '',
  durationMinutes: 30,
  location: '',
  macroCall: false,
  googleMeet: true,
  questions: [],
  requiresConfirmation: false,
  mode: 'individual',
};
const profile: PublicProfile = {
  id: 'profile-ada',
  name: 'Ada Lovelace',
  description: '',
  eventTypes: [intro],
};
const at = (iso: string) => ({
  startsAt: iso,
  endsAt: new Date(Date.parse(iso) + 30 * 60_000).toISOString(),
});
const receipt: BookingReceipt = {
  booking: {
    id: 'booking-1',
    eventTypeId: 'event-intro',
    title: 'Intro call',
    name: 'Grace Hopper',
    email: 'grace@example.com',
    startsAt: '2026-10-07T09:00:00Z',
    endsAt: '2026-10-07T09:30:00Z',
    timeZone: 'UTC',
    hosts: ['Ada Lovelace'],
    status: 'confirmed',
    attendance: 'unknown',
    rescheduleCount: 0,
    rescheduledAt: null,
    location: 'Google Meet',
    answers: {},
  },
  token: 'receipt-token',
  scheduleTimeZone: 'UTC',
};

/** Open on the 7th and the 12th of October 2026, nothing else. */
function source(): BookingSource {
  return {
    slots: vi.fn(async (_profile, _event, day: string) => {
      if (day === '2026-10-07')
        return [
          at('2026-10-07T09:00:00Z'),
          at('2026-10-07T13:30:00Z'),
          at('2026-10-07T18:00:00Z'),
        ];
      if (day === '2026-10-12') return [at('2026-10-12T10:00:00Z')];
      return [];
    }),
    book: vi.fn().mockResolvedValue(receipt),
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-05T12:00:00Z'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('BookingPickerNext', () => {
  it('opens on the first open day with times grouped by part of day', async () => {
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={intro}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    const nine = await screen.findByRole('button', { name: /Book 9:00/ });
    expect(nine).toBeTruthy();
    expect(screen.getByText('Morning')).toBeTruthy();
    expect(screen.getByText('Afternoon')).toBeTruthy();
    expect(screen.getByText('Evening')).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Wednesday, October 7, 2026' })
        .getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('switches between the 12- and 24-hour clock', async () => {
    const user = userEvent.setup();
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={intro}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    await screen.findByRole('button', { name: /Book 1:30\sPM/ });
    await user.click(screen.getByRole('radio', { name: '24h' }));
    expect(screen.getByRole('button', { name: 'Book 13:30' })).toBeTruthy();
  });

  it('jumps from a full day to the next open one', async () => {
    const user = userEvent.setup();
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={intro}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    await screen.findByRole('button', { name: /Book 9:00/ });
    await user.click(
      screen.getByRole('button', { name: 'Thursday, October 8, 2026' })
    );
    await screen.findByText('No free times on this day.');
    await user.click(screen.getByRole('button', { name: 'Next open day' }));
    await screen.findByRole('button', { name: /Book 10:00/ });
    expect(
      screen
        .getByRole('button', { name: 'Monday, October 12, 2026' })
        .getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('walks the month with the arrow keys', async () => {
    const user = userEvent.setup();
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={intro}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    await screen.findByRole('button', { name: /Book 9:00/ });
    screen.getByRole('button', { name: 'Wednesday, October 7, 2026' }).focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Wednesday, October 14, 2026'
      )
    );
    await user.keyboard('{ArrowUp}{ArrowUp}');
    // The 30th of September is past: focus stays on the 7th.
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe(
        'Wednesday, October 7, 2026'
      )
    );
  });

  it('opens a time zone field beside the times from Change time zone', async () => {
    const user = userEvent.setup();
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={intro}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    await screen.findByRole('button', { name: /Book 9:00/ });
    // The intro card's field is the only one until the guest asks.
    expect(screen.getAllByText('Your time zone')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Change time zone' }));
    expect(screen.getAllByText('Your time zone')).toHaveLength(2);
  });

  it('marks a times list that scrolls with more times below', async () => {
    const scrollHeight = vi
      .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
      .mockReturnValue(500);
    const clientHeight = vi
      .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
      .mockReturnValue(200);
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={intro}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    await screen.findByRole('button', { name: /Book 9:00/ });
    const list = () =>
      document
        .querySelector('[data-booking-slot]')
        ?.closest('.flex-col') as HTMLElement;
    await waitFor(() =>
      expect(list().hasAttribute('data-times-more-below')).toBe(true)
    );
    // At the foot of the list the fade goes away.
    list().scrollTop = 300;
    list().dispatchEvent(new Event('scroll'));
    await waitFor(() =>
      expect(list().hasAttribute('data-times-more-below')).toBe(false)
    );
    scrollHeight.mockRestore();
    clientHeight.mockRestore();
  });

  it('books the chosen time and hands back the receipt', async () => {
    const user = userEvent.setup();
    const onReceipt = vi.fn();
    const bookings = source();
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={intro}
        source={bookings}
        onReceipt={onReceipt}
      />
    ));
    await user.click(await screen.findByRole('button', { name: /Book 9:00/ }));
    await user.type(screen.getByLabelText('Name'), 'Grace Hopper');
    await user.type(
      screen.getByLabelText('Email address'),
      'grace@example.com'
    );
    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(onReceipt).toHaveBeenCalledWith(receipt));
    expect(bookings.book).toHaveBeenCalledWith(
      'profile-ada',
      'event-intro',
      expect.objectContaining({
        startsAt: '2026-10-07T09:00:00Z',
        name: 'Grace Hopper',
      })
    );
  });

  it('names the zone with its offset and announces how many times are open', async () => {
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={intro}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    await screen.findByRole('button', { name: /Book 9:00/ });
    expect(screen.getAllByText(/UTC/).length).toBeGreaterThan(0);
    expect(
      screen.getByText('3 times available on Wednesday, October 7')
    ).toBeTruthy();
    expect(screen.getByText('Wednesday, October 7')).toBeTruthy();
  });

  it('shows the chosen day, time range and zone, and marks optional questions', async () => {
    const user = userEvent.setup();
    const withQuestions: PublicEvent = {
      ...intro,
      questions: [
        { id: 'q1', label: 'Topic', required: true },
        { id: 'q2', label: 'Notes', required: false },
      ],
    };
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={withQuestions}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    await user.click(await screen.findByRole('button', { name: /Book 9:00/ }));
    expect(screen.getByText(/Wednesday, October 7, 9:00.*9:30/)).toBeTruthy();
    expect(screen.getByLabelText('Topic')).toBeTruthy();
    expect(screen.getByLabelText('Notes (optional)')).toBeTruthy();
    expect(screen.queryByLabelText('Topic (optional)')).toBeNull();
  });

  it('collapses a long description until asked', async () => {
    const user = userEvent.setup();
    const long: PublicEvent = { ...intro, description: 'Agenda. '.repeat(40) };
    render(() => (
      <BookingPickerNext
        profile={profile}
        event={long}
        source={source()}
        onReceipt={vi.fn()}
      />
    ));
    const more = await screen.findByRole('button', { name: 'Show more' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    await user.click(more);
    expect(
      screen
        .getByRole('button', { name: 'Show less' })
        .getAttribute('aria-expanded')
    ).toBe('true');
  });
});
