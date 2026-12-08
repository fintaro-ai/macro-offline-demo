import type { BookingAccount } from './booking-account';
import { bookingTab } from './booking-list';
import type { Booking, SchedulingProfile } from './types';

export type OverviewCounts = {
  /** Confirmed bookings that have not ended yet. */
  upcoming: number;
  /** Confirmed or requested bookings on today's date that have not ended yet. */
  today: number;
  /** Requested bookings that wait for the host. */
  pending: number;
  /** Booking links that take bookings. */
  links: number;
};

export type OverviewOpenItem = {
  kind: 'pending' | 'failed' | 'disabled' | 'reconnect' | 'noConnection';
  count: number;
};

export type OverviewConnection = {
  id: string;
  address: string;
  primary: boolean;
  status: 'ready' | 'attention';
};

/** `YYYY-MM-DD` of an instant on the calendar of `timeZone`. */
export function dayKey(at: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(at));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** The four counters of the overview, over the bookings loaded for the owner. */
export function overviewCounts(
  bookings: readonly Booking[],
  profile: Pick<SchedulingProfile, 'eventTypes'> | undefined,
  now: number,
  timeZone: string
): OverviewCounts {
  const today = dayKey(now, timeZone);
  let upcoming = 0;
  let todayCount = 0;
  let pending = 0;
  for (const booking of bookings) {
    const tab = bookingTab(booking, now);
    if (tab === 'Upcoming') upcoming++;
    if (tab === 'Unconfirmed') pending++;
    const live = tab === 'Upcoming' || tab === 'Unconfirmed';
    if (
      live &&
      new Date(booking.endsAt).getTime() > now &&
      dayKey(new Date(booking.startsAt).getTime(), timeZone) === today
    )
      todayCount++;
  }
  return {
    upcoming,
    today: todayCount,
    pending,
    links: profile?.eventTypes.filter((event) => event.enabled).length ?? 0,
  };
}

/** Connected calendars with whether each still takes bookings. */
export function overviewConnections(
  accounts: readonly BookingAccount[]
): OverviewConnection[] {
  return accounts.map((account) => ({
    id: account.emailLinkId,
    address: account.emailAddress,
    primary: account.primary,
    status: account.needsReconnect ? 'attention' : 'ready',
  }));
}

/** What still needs the host: only items with something to do, most urgent first. */
export function overviewOpenItems(
  bookings: readonly Booking[],
  profile: Pick<SchedulingProfile, 'eventTypes'> | undefined,
  accounts: readonly BookingAccount[],
  now: number
): OverviewOpenItem[] {
  const items: OverviewOpenItem[] = [];
  const count = (tab: ReturnType<typeof bookingTab>) =>
    bookings.filter((booking) => bookingTab(booking, now) === tab).length;
  const pending = count('Unconfirmed');
  if (pending) items.push({ kind: 'pending', count: pending });
  const failed = count('Needs attention');
  if (failed) items.push({ kind: 'failed', count: failed });
  if (!accounts.length) items.push({ kind: 'noConnection', count: 1 });
  const reconnect = accounts.filter((account) => account.needsReconnect).length;
  if (reconnect) items.push({ kind: 'reconnect', count: reconnect });
  const disabled =
    profile?.eventTypes.filter((event) => !event.enabled).length ?? 0;
  if (disabled) items.push({ kind: 'disabled', count: disabled });
  return items;
}
