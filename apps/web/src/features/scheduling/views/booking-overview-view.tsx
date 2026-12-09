import { defaultGuestTimeZone } from '@app/demo/booking/guest-defaults';
import { createMemo } from 'solid-js';
import {
  BookingOverview,
  type BookingOverviewData,
} from '../components/booking-overview';
import { useScheduling } from '../context/scheduling-context';
import {
  overviewConnections,
  overviewCounts,
  overviewOpenItems,
} from '../core/booking-overview';
import type { SchedulingOwner } from '../primitives/create-scheduling-owner';

/** Derives the overview from one owner's loaded bookings, links and calendars. */
export function BookingOverviewView(props: {
  owner: SchedulingOwner;
  onShowBookings: () => void;
  onShowLinks: () => void;
}) {
  const capabilities = useScheduling();
  const viewerZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const data = createMemo<BookingOverviewData | undefined>(() => {
    const profile = props.owner.source.profile();
    if (!profile) return undefined;
    const now = Date.now();
    const bookings = props.owner.source.bookings();
    const accounts = capabilities.bookingAccounts();
    return {
      counts: overviewCounts(bookings, profile, now, viewerZone),
      connections: overviewConnections(accounts),
      openItems: overviewOpenItems(bookings, profile, accounts, now),
      viewerZone,
      guestZone: defaultGuestTimeZone(),
    };
  });
  return (
    <BookingOverview
      data={data()}
      onShowBookings={props.onShowBookings}
      onShowLinks={props.onShowLinks}
      onOpenCalendarSettings={capabilities.openCalendarSettings}
    />
  );
}
