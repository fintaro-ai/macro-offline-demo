/**
 * The Activity view (`activity`, `activityOverview`) and the activity of
 * databases and forms. The feed reads are placeholders: another domain that
 * records activity of its own may take them over.
 */
import {
  registerPlaceholderResolvers,
  registerResolvers,
} from '../../graphql/resolvers';
import { registerLoadHook } from '../../store/hooks';
import { containerActivity, sortedActivity } from './activity';
import { isRecord, OWNER, snapToMidnight, TPD } from './model';
import type { PropsRow } from './properties';

function dayKey(time: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(time));
  } catch {
    return new Date(time).toISOString().slice(0, 10);
  }
}

registerPlaceholderResolvers({
  GraphqlUser: {
    activity: (_source, args, context) => {
      const input = isRecord(args.input) ? args.input : {};
      const scope = input.scope === 'TEAM' ? 'TEAM' : 'MINE';
      const actor = typeof input.actorId === 'string' ? input.actorId : null;
      const now = Date.now();
      const rows = sortedActivity(
        context.store,
        (row) =>
          Date.parse(row.occurredAt) <= now &&
          (actor
            ? row.actorId === actor
            : scope === 'MINE'
              ? row.actorId === context.viewerId
              : row.actorId !== context.viewerId)
      );
      const offset = Number(input.cursor ?? 0) || 0;
      const limit = Math.min(typeof input.limit === 'number' ? input.limit : 25, 100);
      const next = offset + limit;
      return {
        items: rows.slice(offset, next),
        nextCursor: next < rows.length ? String(next) : null,
      };
    },
    activityOverview: (_source, args, context) => {
      const input = isRecord(args.input) ? args.input : {};
      const timeZone =
        typeof input.timeZone === 'string' && input.timeZone
          ? input.timeZone
          : 'Europe/Vienna';
      const to = Date.now();
      const from = to - 365 * 86_400_000;
      const rows = sortedActivity(
        context.store,
        (row) =>
          row.actorId === context.viewerId &&
          Date.parse(row.occurredAt) >= from &&
          Date.parse(row.occurredAt) <= to
      );
      const days = new Map<string, number>();
      const entities = new Map<string, { entityType: string; entityId: string; count: number }>();
      for (const row of rows) {
        const key = dayKey(Date.parse(row.occurredAt), timeZone);
        days.set(key, (days.get(key) ?? 0) + 1);
        const entity = entities.get(row.entityId) ?? {
          entityType: row.entityType,
          entityId: row.entityId,
          count: 0,
        };
        entity.count += 1;
        entities.set(row.entityId, entity);
      }
      return {
        from: dayKey(from, timeZone),
        to: dayKey(to, timeZone),
        timeZone,
        total: rows.length,
        days: [...days.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, count]) => ({ date, count })),
        topEntities: [...entities.values()]
          .sort((a, b) => b.count - a.count)
          .slice(0, 8)
          .map((entity) => ({ __typename: 'GraphqlActivityEntityRank', ...entity })),
      };
    },
  },
});

registerResolvers(
  {
    GraphqlUser: {
      databaseActivity: (_source, args, context) =>
        containerActivity(context.store, String(args.databaseId), args.limit),
      formActivity: (_source, args, context) =>
        containerActivity(context.store, String(args.formId), args.limit),
    },
  },
  OWNER
);

// Whole-day dates move with the world's age; put them back on midnight.
registerLoadHook((store) => {
  const table = store.table<PropsRow>(TPD.props);
  for (const row of table.list()) {
    let changed = false;
    const values = { ...row.values };
    for (const [definitionId, assignment] of Object.entries(values)) {
      const value = assignment.value;
      if (value?.__typename !== 'GraphqlDatePropertyValue' || value.hasTime) continue;
      const snapped = snapToMidnight(String(value.value));
      if (snapped === value.value) continue;
      values[definitionId] = { ...assignment, value: { ...value, value: snapped } };
      changed = true;
    }
    if (changed) table.upsert({ ...row, values });
  }
});
