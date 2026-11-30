/**
 * Activity events of this domain's entities: the Activity view
 * (`activity`, `activityOverview`), entity side panels (`activity` on Soup
 * entities), databases and forms. Every write records one and pushes it on
 * `activityUpdates`, which also refreshes project lists and reads.
 */
import { publish } from '../../graphql/pubsub';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { TPD } from './model';

export type ActivityAction =
  | { __typename: 'GraphqlActivityCreated'; nothing: true }
  | { __typename: 'GraphqlActivityEdited'; nothing: true }
  | { __typename: 'GraphqlActivityOpened'; nothing: true }
  | { __typename: 'GraphqlActivityDeleted'; nothing: true }
  | { __typename: 'GraphqlActivityMessaged'; nothing: true }
  | { __typename: 'GraphqlActivityResponded'; nothing: true }
  | {
      __typename: 'GraphqlActivityPropertyChanged';
      property: string;
      from: unknown;
      to: unknown;
    }
  | { __typename: 'GraphqlActivityParticipantAdded'; participant: string }
  | { __typename: 'GraphqlActivityTaskAdded'; nothing: true }
  | { __typename: 'GraphqlActivityTaskRemoved'; nothing: true }
  | {
      __typename: 'GraphqlActivityTimeLogged';
      minutes: number;
      entryDate: string;
      source: string;
    };

export type ActivityRow = {
  __typename: 'GraphqlActivityEvent';
  id: string;
  actorId: string;
  subjectId: string;
  entityType: string;
  entityId: string;
  /** Set for database rows and form responses: the database or form. */
  containerId?: string | null;
  action: ActivityAction;
  actionTag: string;
  occurredAt: string;
};

const ACTION_TAGS: Record<string, string> = {
  GraphqlActivityCreated: 'created',
  GraphqlActivityEdited: 'edited',
  GraphqlActivityOpened: 'opened',
  GraphqlActivityDeleted: 'deleted',
  GraphqlActivityMessaged: 'messaged',
  GraphqlActivityResponded: 'responded',
  GraphqlActivityPropertyChanged: 'property_changed',
  GraphqlActivityParticipantAdded: 'participant_added',
  GraphqlActivityTaskAdded: 'task_added',
  GraphqlActivityTaskRemoved: 'task_removed',
  GraphqlActivityTimeLogged: 'time_logged',
};

export function activityRow(input: {
  id?: string;
  actorId: string;
  entityType: string;
  entityId: string;
  containerId?: string | null;
  action: ActivityAction;
  occurredAt: string;
}): ActivityRow {
  return {
    __typename: 'GraphqlActivityEvent',
    id: input.id ?? ids.fresh(),
    actorId: input.actorId,
    subjectId: input.actorId,
    entityType: input.entityType,
    entityId: input.entityId,
    containerId: input.containerId ?? null,
    action: input.action,
    actionTag: ACTION_TAGS[input.action.__typename] ?? 'unknown',
    occurredAt: input.occurredAt,
  };
}

/** Records an event the viewer caused and pushes it to open subscriptions. */
export function recordActivity(
  store: DemoStore,
  input: Omit<Parameters<typeof activityRow>[0], 'occurredAt'> & {
    occurredAt?: string;
  }
): ActivityRow {
  const row = activityRow({
    ...input,
    occurredAt: input.occurredAt ?? new Date().toISOString(),
  });
  store.table<ActivityRow>(TPD.activity).insert(row);
  publish('activityUpdates', row);
  return row;
}

function sortNewest(rows: ActivityRow[]): ActivityRow[] {
  return rows.sort(
    (a, b) =>
      Date.parse(b.occurredAt) - Date.parse(a.occurredAt) ||
      b.id.localeCompare(a.id)
  );
}

/** The newest events of one entity (Soup `activity(limit)`). */
export function entityActivity(
  context: Pick<DemoGraphqlContext, 'store'>,
  entityId: string,
  limit: unknown
) {
  const rows = context.store
    .table<ActivityRow>(TPD.activity)
    .list((row) => row.entityId === entityId);
  return sortNewest(rows).slice(0, typeof limit === 'number' ? limit : 20);
}

export function containerActivity(
  store: DemoStore,
  containerId: string,
  limit: unknown
) {
  const rows = store
    .table<ActivityRow>(TPD.activity)
    .list((row) => row.entityId === containerId || row.containerId === containerId);
  return sortNewest(rows).slice(0, typeof limit === 'number' ? limit : 50);
}

export function sortedActivity(store: DemoStore, filter: (row: ActivityRow) => boolean) {
  return sortNewest(store.table<ActivityRow>(TPD.activity).list(filter));
}
