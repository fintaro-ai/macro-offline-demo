import {
  type CalendarEvent,
  DEFAULT_GUEST_POLICY,
  NO_VIEWER_CAPABILITIES,
} from '../calendar/types';
import { type TimeLayerDay, timeLayerDays } from './core/layer';
import {
  type SharedTimeDay,
  TIME_LAYER_SOURCE_ID,
  type TimeLayerMember,
} from './core/model';

const TIME_LAYER_COLOR = 'var(--color-ink-muted)';
/** Prefix of the synthetic event id one day of logged time carries. */
const TIME_LAYER_EVENT_PREFIX = 'team-time-event:';

/**
 * One readable day as a read-only all-day calendar event. All-day because a
 * time entry's date has no time of day; read-only because the layer grants
 * no capability and the viewer owns none of it.
 */
function toCalendarEvent(day: TimeLayerDay): CalendarEvent {
  const calendar = {
    id: day.sourceId,
    name: day.ownerName,
    color: TIME_LAYER_COLOR,
  };

  return {
    id: JSON.stringify([TIME_LAYER_SOURCE_ID, day.ownerId, day.date]),
    eventId: `${TIME_LAYER_EVENT_PREFIX}${day.ownerId}:${day.date}`,
    occurrenceKey: day.date,
    teamProjection: { ownerId: day.ownerId, kind: day.kind },
    isCancelled: false,
    isReadOnly: true,
    attendees: [],
    guestPolicy: DEFAULT_GUEST_POLICY,
    viewerCan: NO_VIEWER_CAPABILITIES,
    recurrenceLines: [],
    sourceCalendarIds: [TIME_LAYER_SOURCE_ID],
    title: day.title,
    start: day.date,
    end: day.endDate,
    allDay: true,
    calendar,
    visibleCalendars: [calendar],
    ...(day.description ? { description: day.description } : {}),
  };
}

/**
 * Shared logged time as calendar events, for the people who share it.
 *
 * Merge the result into the viewer's own events with `mergeCalendarOverlays`,
 * which keeps their own copy of anything authoritative.
 */
export function toTimeLayerEvents(
  days: readonly SharedTimeDay[],
  members: readonly TimeLayerMember[]
): CalendarEvent[] {
  return timeLayerDays(days, members).map(toCalendarEvent);
}
