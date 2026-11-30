import { GraphQLError } from 'graphql';
import type {
  ActivityFeedInput,
  ActivityOverviewInput,
} from '@service-storage/graphql/generated/graphql';
import { registerResolvers, type DemoGraphqlContext } from '../../graphql/resolvers';
import { findSoupEntity } from '../../graphql/soup/engine';
import { teamMembers, teamOf } from '../auth/model';
import { commsTables, isParticipant } from '../channels-calls-notifications/model';
import {
  activityRow,
  sortedActivity,
  type ActivityRow,
} from '../tasks-projects-databases/activity';

function feedRows(
  ctx: DemoGraphqlContext,
  scope: ActivityFeedInput['scope'],
  actor?: string | null
) {
  if (!ctx.store.session.signedIn || ctx.store.session.userId !== ctx.viewerId) return [];
  if (actor && (scope !== 'TEAM' || actor === ctx.viewerId))
    throw new GraphQLError('actorId requires another member in the TEAM scope');
  const team = teamOf(ctx.store, ctx.viewerId);
  const teammates = new Set(
    team
      ? teamMembers(ctx.store)
          .list((m) => m.team_id === team.id)
          .map((m) => m.user_id)
      : []
  );
  const relevant = (subject: string) =>
    scope === 'MINE'
      ? subject === ctx.viewerId
      : subject !== ctx.viewerId &&
        teammates.has(subject) &&
        (!actor || subject === actor);
  const events = sortedActivity(
    ctx.store,
    (row) =>
      relevant(row.subjectId) && (scope === 'MINE' || Boolean(findSoupEntity(row, ctx)))
  );

  // A channel message is evidence of a performed action, including writes made after seeding.
  const comms = commsTables(ctx.store);
  const channels = new Set(
    comms.channels.list((c) => isParticipant(c, ctx.viewerId)).map((c) => c.id)
  );
  for (const msg of comms.messages.list(
    (m) =>
      m.kind === 'message' &&
      !m.deletedAt &&
      !m.guestName &&
      m.parentType === 'channel' &&
      channels.has(m.parentId) &&
      relevant(m.senderId)
  )) {
    events.push(
      activityRow({
        id: msg.id,
        actorId: msg.senderId,
        entityType: 'CHANNEL',
        entityId: msg.parentId,
        action: { __typename: 'GraphqlActivityMessaged', nothing: true },
        occurredAt: msg.createdAt,
      })
    );
  }
  return events.sort(
    (a, b) =>
      Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.id.localeCompare(a.id)
  );
}

function keyOf(row: Pick<ActivityRow, 'occurredAt' | 'id'>) {
  return { at: Date.parse(row.occurredAt), id: row.id };
}
function cursor(value: string) {
  try {
    const key = JSON.parse(atob(value));
    if (
      Number.isFinite(key.at) &&
      typeof key.id === 'string' &&
      /^[\da-f-]{36}$/i.test(key.id)
    )
      return { at: Number(key.at), id: String(key.id) };
  } catch {
    /* malformed cursor */
  }
  throw new GraphQLError('Invalid activity cursor');
}

function page(ctx: DemoGraphqlContext, input: ActivityFeedInput) {
  const limit = input.limit ?? 25;
  if (limit < 1 || limit > 100)
    throw new GraphQLError('Activity limit must be between 1 and 100');
  const after = input.cursor ? cursor(input.cursor) : null;
  const candidates = feedRows(ctx, input.scope, input.actorId).filter((r) => {
    if (!after) return true;
    const key = keyOf(r);
    return (
      key.at < after.at || (key.at === after.at && key.id.localeCompare(after.id) < 0)
    );
  });
  const items = candidates.slice(0, limit);
  return {
    items,
    nextCursor:
      candidates.length > limit
        ? btoa(JSON.stringify(keyOf(items[items.length - 1]!)))
        : null,
  };
}

function addDays(day: string, days: number) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function overview(ctx: DemoGraphqlContext, input: ActivityOverviewInput) {
  const zone = input.timeZone?.trim() || 'UTC';
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('sv-SE', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    throw new GraphQLError('Invalid timeZone: expected an IANA zone name');
  }
  const to = addDays(format.format(ctx.now), 1),
    from = addDays(to, -365);
  const days = new Map<string, number>();
  const top = new Map<string, { entityType: string; entityId: string; count: number }>();
  let total = 0;
  for (const event of feedRows(ctx, 'MINE')) {
    const date = format.format(new Date(event.occurredAt));
    if (date < from || date >= to) continue;
    days.set(date, (days.get(date) ?? 0) + 1);
    total++;
    const key = event.entityType + ':' + event.entityId;
    const entity = top.get(key) ?? {
      entityType: event.entityType,
      entityId: event.entityId,
      count: 0,
    };
    entity.count++;
    top.set(key, entity);
  }
  return {
    from,
    to,
    timeZone: zone,
    total,
    days: [...days]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count })),
    topEntities: [...top.values()]
      .sort(
        (a, b) =>
          b.count - a.count ||
          a.entityType.localeCompare(b.entityType) ||
          a.entityId.localeCompare(b.entityId)
      )
      .slice(0, 8),
  };
}
registerResolvers(
  {
    User: {
      activity: (_, args, ctx) => page(ctx, args.input as ActivityFeedInput),
      activityOverview: (_, args, ctx) =>
        overview(ctx, args.input as ActivityOverviewInput),
    },
  },
  'activity'
);
