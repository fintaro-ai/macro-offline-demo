/**
 * What the server's push would do after a booking or a calendar sync made
 * elsewhere: the scheduling queries read again and the calendar refreshes
 * (`refresh_calendar` on the gateway). Used by the booking bridge and after
 * a calendar connection imports or removes calendars. The calendar queries
 * are marked stale here as well: a sync that lands while the app shows a page
 * without its socket listener (the sign-in callback) would otherwise leave
 * Settings → Calendar on its cached list.
 */
import { schedulingKeys } from '@app/features/scheduling/queries/keys';
import { calendarKeys } from '@app/lib/queries/calendar/keys';
import { queryClient } from '@app/lib/queries/client';
import { nudgeCalendar } from '../handlers/calendar-contacts-crm/calendar/store';
import type { DemoStore } from '../store/store';

export function refreshBookingViews(store: DemoStore): void {
  queryClient.invalidateQueries({ queryKey: schedulingKeys._def });
  queryClient.invalidateQueries({ queryKey: calendarKeys._def });
  nudgeCalendar(store);
}
