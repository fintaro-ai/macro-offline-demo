/**
 * Calendar events as Soup entities (`CALENDAR_EVENT`): what calendar search,
 * mentions and unified lists find. One entity per event, timed at its next
 * occurrence (or its last, for a past one).
 */
import type { DemoGraphqlContext } from '../../../graphql/resolvers';
import {
  registerSoupEntity,
  type SoupEntity,
} from '../../../graphql/soup/entities';
import { viewerOf } from '../shared/people';
import {
  type CalendarEventRow,
  occurrencesOf,
  timingEndMs,
  timingToEventTime,
} from './model';
import { viewerCalendars } from './store';
import { eventsTable } from './model';

const DAY_MS = 86_400_000;

function nextTiming(row: CalendarEventRow, now: number) {
  if (!row.recurrence.length) return row.timing;
  const around = occurrencesOf(row, now - 60 * DAY_MS, now + 120 * DAY_MS);
  const next = around.find((occurrence) => timingEndMs(occurrence.timing) > now);
  return (next ?? around.at(-1))?.timing ?? row.timing;
}

function toSoupEvent(row: CalendarEventRow, now: number): SoupEntity {
  return {
    __typename: 'GraphqlSoupCalendarEvent',
    id: row.id,
    entityType: 'CALENDAR_EVENT',
    displayName: row.title,
    cacheProjection: null,
    metadata: {
      __typename: 'GraphqlEntityMetadata',
      ownerId: row.ownerId,
      ownerType: 'USER',
      parent: null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      viewedAt: null,
      deletedAt: null,
    },
    ownerId: row.ownerId,
    name: row.title,
    title: row.title,
    description: row.description,
    location: row.location,
    status: row.status,
    time: timingToEventTime(nextTiming(row, now)),
    conferenceUrl: row.conferenceUrl,
    conferenceProvider: row.conferenceProvider,
    isReadOnly: row.readOnly,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    viewedAt: null,
    frecencyScore: null,
    properties: [],
    notifications: [],
    isFavorited: false,
    viewerPermission: {
      __typename: 'GraphqlAccessLevelPermission',
      accessLevel: 'OWNER',
    },
    activity: [],
  };
}

function eventsOf(context: DemoGraphqlContext): SoupEntity[] {
  const viewer = viewerOf(context.store);
  if (!viewer) return [];
  const calendarIds = new Set(
    viewerCalendars(context.store, viewer).map((calendar) => calendar.id)
  );
  const now = context.now.getTime();
  return eventsTable(context.store)
    .list((row) => calendarIds.has(row.calendarId) && row.status !== 'cancelled')
    .map((row) => toSoupEvent(row, now));
}

registerSoupEntity('CALENDAR_EVENT', {
  filterKey: 'calendarEventFilter',
  list: eventsOf,
});
