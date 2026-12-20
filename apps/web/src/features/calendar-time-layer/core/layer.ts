import { addDays, format, parseISO } from 'date-fns';
import {
  type CalendarEvent,
  DEFAULT_GUEST_POLICY,
  NO_VIEWER_CAPABILITIES,
} from '../../calendar/types';
import { formatLength } from '../../time-tracking/core/format-length';
import {
  type SharedTimeDay,
  TIME_LAYER_SOURCE_ID,
  type TimeLayerMember,
  timeLayerSourceId,
} from './model';

const TIME_LAYER_COLOR = 'var(--color-ink-muted)';
const TIME_LAYER_FALLBACK_NAME = 'Teammate';
/** Prefix of the synthetic event id one day of logged time carries. */
const TIME_LAYER_EVENT_PREFIX = 'team-time-event:';

/**
 * The people the layer may draw: only those who share a total or its details.
 * Everyone else is absent, so no empty row can hint at what they did.
 */
export function drawableMembers(
  members: readonly TimeLayerMember[]
): TimeLayerMember[] {
  return members.filter((member) => member.sharing !== 'none');
}

/** Tasks shown under the total, longest first, for `details` sharing only. */
function describeTasks(day: SharedTimeDay, member: TimeLayerMember): string {
  if (member.sharing !== 'details' || !day.tasks?.length) return '';
  return [...day.tasks]
    .sort((left, right) => right.minutes - left.minutes)
    .map((task) => `${task.name}: ${formatLength(task.minutes)}`)
    .join('\n');
}

/**
 * One day of logged time as a read-only all-day event. The end is exclusive,
 * as every provider's all-day end is, so one day spans the next date.
 */
function toLayerEvent(
  day: SharedTimeDay,
  member: TimeLayerMember
): CalendarEvent | undefined {
  const start = parseISO(day.date);
  if (Number.isNaN(start.getTime()) || day.minutes <= 0) return undefined;

  const name = member.name || TIME_LAYER_FALLBACK_NAME;
  const calendar = {
    id: timeLayerSourceId(member.userId),
    name,
    color: TIME_LAYER_COLOR,
  };
  const description = describeTasks(day, member);

  return {
    id: JSON.stringify([TIME_LAYER_SOURCE_ID, member.userId, day.date]),
    eventId: `${TIME_LAYER_EVENT_PREFIX}${member.userId}:${day.date}`,
    occurrenceKey: day.date,
    teamProjection: {
      ownerId: member.userId,
      kind: member.sharing === 'details' ? 'details' : 'busy',
    },
    isCancelled: false,
    isReadOnly: true,
    attendees: [],
    guestPolicy: DEFAULT_GUEST_POLICY,
    viewerCan: NO_VIEWER_CAPABILITIES,
    recurrenceLines: [],
    sourceCalendarIds: [TIME_LAYER_SOURCE_ID],
    title: `${name}: ${formatLength(day.minutes)}`,
    start: day.date,
    end: format(addDays(start, 1), 'yyyy-MM-dd'),
    allDay: true,
    calendar,
    visibleCalendars: [calendar],
    ...(description ? { description } : {}),
  };
}

/**
 * Logged time as calendar events, for the people who share it. A day whose
 * person does not share, or that carries no minutes, draws nothing.
 *
 * Merge the result into the viewer's own events with `mergeCalendarOverlays`,
 * which keeps their own copy of anything authoritative.
 */
export function toTimeLayerEvents(
  days: readonly SharedTimeDay[],
  members: readonly TimeLayerMember[]
): CalendarEvent[] {
  const byId = new Map(
    drawableMembers(members).map((member) => [member.userId, member])
  );
  return days
    .flatMap((day) => {
      const member = byId.get(day.userId);
      const event = member ? toLayerEvent(day, member) : undefined;
      return event ? [event] : [];
    })
    .sort(
      (left, right) =>
        left.start.localeCompare(right.start) ||
        left.title.localeCompare(right.title)
    );
}
