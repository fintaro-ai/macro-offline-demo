/**
 * Small repairs on every world load that make the calendar look connected:
 * the viewer's inbox carries calendar data, and a German workspace's week
 * starts on Monday unless the viewer chose otherwise.
 */
import type { Link } from '@service-email/generated/schemas/link';
import { EMAIL_LINKS_TABLE } from '../../../seed/auth';
import { registerLoadHook } from '../../../store/hooks';
import { viewerOf } from '../shared/people';
import { calendarsTable } from './model';

/** The app's own calendar preferences key (`features/calendar/calendar-preferences.ts`). */
const CALENDAR_PREFERENCES_KEY = 'macro:pref:calendar:settings';

registerLoadHook((store) => {
  try {
    const viewer = viewerOf(store);
    if (!viewer) return;
    const hasCalendar = calendarsTable(store).count(
      (calendar) => calendar.ownerId === viewer.userId
    );
    if (!hasCalendar) return;
    const links = store.table<Link & { id: string }>(EMAIL_LINKS_TABLE);
    for (const link of links.list()) {
      if (link.macro_id !== viewer.userId || link.has_calendar_data) continue;
      links.update(link.id, { has_calendar_data: true });
    }
  } catch (error) {
    console.error('[demo] calendar inbox flags could not be set', error);
  }
});

registerLoadHook(() => {
  try {
    if (localStorage.getItem(CALENDAR_PREFERENCES_KEY) !== null) return;
    localStorage.setItem(
      CALENDAR_PREFERENCES_KEY,
      JSON.stringify({ weekStartsOn: 1, periodView: 'week' })
    );
  } catch {
    // Storage blocked: the app keeps its own defaults.
  }
});
