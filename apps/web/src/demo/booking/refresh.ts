/**
 * What the server's push would do after a booking or a calendar sync made
 * elsewhere: the scheduling queries read again and the calendar refreshes
 * (`refresh_calendar` on the gateway). Used by the booking bridge.
 */
import { schedulingKeys } from '@app/features/scheduling/queries/keys';
import { queryClient } from '@app/lib/queries/client';
import { nudgeCalendar } from '../handlers/calendar-contacts-crm/calendar/store';
import type { DemoStore } from '../store/store';

export function refreshBookingViews(store: DemoStore): void {
  queryClient.invalidateQueries({ queryKey: schedulingKeys._def });
  nudgeCalendar(store);
}
