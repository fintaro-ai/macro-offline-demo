/**
 * GraphQL for channels and notifications: the CHANNEL and CHANNEL_MESSAGE
 * (thread) Soup entities, the Notifications inbox, Home's work feed,
 * notification state mutations and their live subscriptions.
 */
import { publish } from '../../graphql/pubsub';
import {
  type DemoGraphqlContext,
  registerPlaceholderResolvers,
  registerResolvers,
  registerSubscriptionSource,
} from '../../graphql/resolvers';
import { registerSoupEntity, type SoupEntity } from '../../graphql/soup/entities';
import { ids } from '../../store/ids';
import { deleted, registerEntityActions } from '../storage-drive-projects/entity-actions';
import { directMessageChannelId } from './channels';
import { channelEntity, gqlNotification, threadEntity } from './entities';
import { recordActivity } from './messages';
import {
  COMMS_KV,
  type ChannelRow,
  commsTables,
  isParticipant,
  type NotificationRow,
  nowIso,
  timeOf,
} from './model';
import {
  activeNotifications,
  feedsChanged,
  findNotification,
  foreignNotifications,
  inboxUnreadSource,
  notificationInboxPage,
  notificationsOfInboxRows,
  notificationsOfWorkItems,
  setNotificationState,
  workFeedPage,
} from './notify';

const OWNER = 'channels-calls-notifications';

/* ------------------------------------------------------------ visibility */

function visibleChannels(context: DemoGraphqlContext): ChannelRow[] {
  const viewer = context.viewerId;
  return commsTables(context.store).channels.list((channel) => {
    if (channel.deletedAt) return false;
    if (channel.channelType === 'private' || channel.channelType === 'direct_message') {
      return isParticipant(channel, viewer) || channel.participants.some((p) => p.userId === viewer);
    }
    return true;
  });
}

function latestNotificationAt(entity: SoupEntity, context: DemoGraphqlContext): number | null {
  const edge = entity.notifications;
  const rows = typeof edge === 'function' ? (edge as (args: unknown) => { createdAt: string }[])({}) : [];
  if (!context.viewerId) return null;
  return rows.length ? timeOf(rows[0]!.createdAt) : null;
}

function channelMessages(context: DemoGraphqlContext, channelId: string) {
  return commsTables(context.store).messages.list(
    (row) => row.parentType === 'channel' && row.parentId === channelId && !row.deletedAt
  );
}

registerSoupEntity('CHANNEL', {
  filterKey: 'channelFilter',
  list: (context) => visibleChannels(context).map((channel) => channelEntity(context.store, channel, context.viewerId)),
  literals: {
    channelType: (entity, value) => entity.channelType === value,
    teamId: (entity, value) => entity.teamId === value,
    organizationId: (entity) => entity.organizationId !== null,
    isParticipant: (entity, value) => entity.isParticipant === value,
    sender: (entity, value, context) =>
      channelMessages(context, entity.id).some((row) => row.senderId === value),
    mention: (entity, value, context) =>
      channelMessages(context, entity.id).some((row) =>
        row.mentions.some((mention) => mention.entity_id === value)
      ),
    threadId: (entity, value, context) =>
      commsTables(context.store).messages.get(String(value))?.parentId === entity.id,
    importance: (entity, value) =>
      (entity.channelType === 'DIRECT_MESSAGE' || entity.channelType === 'PRIVATE') === value,
  },
  sortValue: (entity, method, context) =>
    method === 'NOTIFIED_AT' ? latestNotificationAt(entity, context) : undefined,
});

function threadRoots(context: DemoGraphqlContext) {
  const channels = new Map(visibleChannels(context).map((channel) => [channel.id, channel]));
  const replyCounts = new Map<string, number>();
  for (const row of commsTables(context.store).messages.list((candidate) => Boolean(candidate.threadId) && !candidate.deletedAt)) {
    replyCounts.set(row.threadId!, (replyCounts.get(row.threadId!) ?? 0) + 1);
  }
  return commsTables(context.store).messages.list(
    (row) =>
      row.parentType === 'channel' &&
      !row.threadId &&
      row.kind === 'message' &&
      channels.has(row.parentId) &&
      (replyCounts.get(row.id) ?? 0) > 0
  );
}

registerSoupEntity('CHANNEL_MESSAGE', {
  filterKey: 'channelThreadFilter',
  list: (context) => threadRoots(context).map((root) => threadEntity(context.store, root, context.viewerId)),
  literals: {
    threadId: (entity, value) => entity.id === value,
    channelId: (entity, value) => entity.channelId === value,
    rootSender: (entity, value) => entity.senderId === value,
    participant: (entity, value) => Array.isArray(entity.participants) && entity.participants.includes(value),
    hasReplies: (entity, value) => (Number(entity.replyCount) > 0) === value,
  },
  sortValue: (entity, method, context) =>
    method === 'NOTIFIED_AT' ? latestNotificationAt(entity, context) : undefined,
});

/* ---------------------------------------------------- entity mutations */

registerEntityActions('CHANNEL', {
  rename: (id, name, context) => {
    const channel = commsTables(context.store).channels.get(id);
    if (!channel) return null;
    const next = commsTables(context.store).channels.update(id, { name: name.trim() || channel.name, updatedAt: nowIso() })!;
    recordActivity(context.store, { type: 'channel', id }, context.viewerId, 'renamed', { to: next.name });
    return channelEntity(context.store, next, context.viewerId) as SoupEntity;
  },
  deletePermanently: (id, context) => {
    const channel = commsTables(context.store).channels.get(id);
    if (!channel) return null;
    commsTables(context.store).channels.update(id, { deletedAt: nowIso() });
    return [deleted({ __typename: 'GraphqlSoupChannel', id })];
  },
  trash: (id, context) => {
    const channel = commsTables(context.store).channels.get(id);
    if (!channel) return null;
    commsTables(context.store).channels.update(id, { deletedAt: nowIso() });
    return [deleted({ __typename: 'GraphqlSoupChannel', id })];
  },
});

/* ------------------------------------------------------------- inbox */

type UndoEntry = { ids: string[]; previous: Record<string, NotificationRow['state']> };

function rememberUndo(context: DemoGraphqlContext, rows: NotificationRow[]): string {
  const token = ids.fresh();
  const undo = context.store.kv.get<Record<string, UndoEntry>>(COMMS_KV.undo) ?? {};
  const kept = Object.entries(undo).slice(-20);
  context.store.kv.set(COMMS_KV.undo, {
    ...Object.fromEntries(kept),
    [token]: { ids: rows.map((row) => row.id), previous: Object.fromEntries(rows.map((row) => [row.id, row.state])) },
  });
  return token;
}

function applyUndo(context: DemoGraphqlContext, token: string): NotificationRow[] {
  const undo = context.store.kv.get<Record<string, UndoEntry>>(COMMS_KV.undo) ?? {};
  const entry = undo[token];
  if (!entry) return [];
  const table = commsTables(context.store).notifications;
  const restored: NotificationRow[] = [];
  for (const id of entry.ids) {
    const row = table.update(id, { state: entry.previous[id] ?? 'SEEN', updatedAt: nowIso() });
    if (row) restored.push(row);
  }
  const { [token]: _used, ...rest } = undo;
  context.store.kv.set(COMMS_KV.undo, rest);
  for (const row of restored) {
    publish('notificationUpdates', { __typename: 'GraphqlUpdatedNotification', notification: gqlNotification(row) });
  }
  feedsChanged(context.store, restored);
  return restored;
}

const INBOX_INVALIDATED = [{ __typename: 'NotificationInboxInvalidated', refresh: true }];
const WORK_FEED_INVALIDATED = [{ __typename: 'WorkFeedInvalidated', refresh: true }];

type ClearRow = {
  id: string;
  userId: string;
  status: 'DONE' | 'UNDONE';
  rowTypes: string[];
  unreadOnly: boolean;
  since: string | null;
  asOf: string;
  rowCount: number;
  restoredCount: number;
  revision: number;
  notificationIds: string[];
};

const CLEARS = 'comms_inbox_clears';

function gqlClear(row: ClearRow) {
  return {
    __typename: 'NotificationInboxClear',
    clearId: row.id,
    status: row.status,
    rowTypes: row.rowTypes,
    unreadOnly: row.unreadOnly,
    since: row.since,
    asOf: row.asOf,
    rowCount: row.rowCount,
    restoredCount: row.restoredCount,
    revision: row.revision,
  };
}

registerResolvers(
  {
    GraphqlUser: {
      notificationInbox: (_source, args, context) =>
        notificationInboxPage(context, args.input as Parameters<typeof notificationInboxPage>[1]),
      notificationInboxClears: (_source, args, context) => {
        const rows = context.store
          .table<ClearRow>(CLEARS)
          .list((row) => row.userId === context.viewerId && (!args.clearId || row.id === args.clearId));
        return rows.filter((row) => Date.now() - timeOf(row.asOf) < 86_400_000).map(gqlClear);
      },
      workFeed: (_source, args, context) => workFeedPage(context, args.input as Parameters<typeof workFeedPage>[1]),
      activeNotificationIds: (_source, args, context) => {
        const types = new Set((args.eventTypes as string[] | undefined) ?? []);
        return activeNotifications(context.store, context.viewerId)
          .filter((row) => types.has(row.eventType))
          .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt))
          .slice(0, Math.min(Number(args.limit ?? 100), 500))
          .map((row) => row.id);
      },
      directMessageChannelId: (_source, args, context) =>
        directMessageChannelId(context.store, context.viewerId, String(args.userId)),
      channelViewedAt: (_source, args, context) =>
        commsTables(context.store).channels.get(String(args.channelId))?.viewedAt[context.viewerId] ?? null,
    },
    Mutation: {
      recordChannelActivity: (_source, args, context) => {
        const input = args.input as { channelId: string; activityType: 'VIEW' | 'INTERACT' };
        const at = nowIso();
        const table = commsTables(context.store).channels;
        const channel = table.get(input.channelId);
        if (channel) {
          table.update(channel.id, {
            viewedAt: { ...channel.viewedAt, [context.viewerId]: at },
            ...(input.activityType === 'INTERACT'
              ? { interactedAt: { ...channel.interactedAt, [context.viewerId]: at } }
              : {}),
          });
        }
        const next = table.get(input.channelId);
        return {
          __typename: 'GraphqlChannelActivity',
          id: ids.uuid(`channel-activity:${input.channelId}:${context.viewerId}`),
          userId: context.viewerId,
          channelId: input.channelId,
          createdAt: channel?.createdAt ?? at,
          updatedAt: at,
          viewedAt: next?.viewedAt[context.viewerId] ?? at,
          interactedAt: next?.interactedAt[context.viewerId] ?? null,
        };
      },
      updateNotifications: (_source, args, context) => {
        const input = args.input as { notificationIds: string[]; operation: 'MARK_SEEN' | 'MARK_DONE' | 'MARK_UNDONE' };
        const rows = input.notificationIds
          .map((id) => findNotification(context.store, context.viewerId, id))
          .filter((row): row is NotificationRow => Boolean(row) && row!.userId === context.viewerId);
        return setNotificationState(context.store, rows, input.operation).map(gqlNotification);
      },
      updateNotificationsForEntity: (_source, args, context) => {
        const input = args.input as {
          entities: { entityType: string; entityId: string }[];
          operation: 'MARK_SEEN' | 'MARK_DONE' | 'MARK_UNDONE';
        };
        const wanted = new Set(input.entities.map((entity) => entity.entityId));
        const rows = [
          ...commsTables(context.store).notifications.list(),
          ...foreignNotifications(context.store, context.viewerId),
        ].filter(
          (row) =>
            row.userId === context.viewerId &&
            (wanted.has(row.entityId) || (row.threadId !== null && wanted.has(row.threadId))) &&
            (input.operation === 'MARK_UNDONE' ? row.state === 'DONE' : row.state !== 'DONE') &&
            (input.operation !== 'MARK_SEEN' || row.state === 'UNSEEN')
        );
        return setNotificationState(context.store, rows, input.operation).map(gqlNotification);
      },
      markNotificationInboxRowsDone: (_source, args, context) => {
        const input = args.input as { rows: { id: string; revision?: string | null }[] };
        const rowIds = input.rows.map((row) => row.id);
        const rows = notificationsOfInboxRows(context.store, context.viewerId, rowIds);
        const token = rememberUndo(context, rows);
        setNotificationState(context.store, rows, 'MARK_DONE');
        return { rowIds, undoToken: token };
      },
      markNotificationInboxNotificationDone: (_source, args, context) => {
        const input = args.input as { rowId: string; notificationId: string };
        const row = findNotification(context.store, context.viewerId, input.notificationId);
        if (!row || row.userId !== context.viewerId) return { patches: INBOX_INVALIDATED, undoToken: ids.fresh() };
        const token = rememberUndo(context, [row]);
        setNotificationState(context.store, [row], 'MARK_DONE');
        return { patches: INBOX_INVALIDATED, undoToken: token };
      },
      undoNotificationInboxRowsDone: (_source, args, context) => {
        applyUndo(context, String((args.input as { undoToken: string }).undoToken));
        return { patches: INBOX_INVALIDATED };
      },
      markNotificationInboxRowsSeen: (_source, args, context) => {
        const input = args.input as { rowIds: string[] };
        const rows = notificationsOfInboxRows(context.store, context.viewerId, input.rowIds).filter(
          (row) => row.state === 'UNSEEN'
        );
        setNotificationState(context.store, rows, 'MARK_SEEN');
        return { patches: INBOX_INVALIDATED };
      },
      clearNotificationInbox: (_source, args, context) => {
        const input = args.input as {
          clearId?: string | null;
          scope?: { rowTypes?: string[] | null; unreadOnly?: boolean | null } | null;
          since?: string | null;
        };
        const page = notificationInboxPage(context, { scope: input.scope, limit: 200 });
        const rowIds = page.entries.flatMap((entry) => entry.rows.map((row) => row.id));
        const rows = notificationsOfInboxRows(context.store, context.viewerId, rowIds).filter(
          (row) => !input.since || timeOf(row.createdAt) >= timeOf(input.since)
        );
        const clear: ClearRow = {
          id: input.clearId ?? ids.fresh(),
          userId: context.viewerId,
          status: 'DONE',
          rowTypes: input.scope?.rowTypes ?? [],
          unreadOnly: Boolean(input.scope?.unreadOnly),
          since: input.since ?? null,
          asOf: nowIso(),
          rowCount: rowIds.length,
          restoredCount: 0,
          revision: 1,
          notificationIds: rows.map((row) => row.id),
        };
        context.store.table<ClearRow>(CLEARS).upsert(clear);
        setNotificationState(context.store, rows, 'MARK_DONE');
        return { clear: gqlClear(clear), rowCount: rowIds.length, undoToken: clear.id, complete: true, nextCursor: null };
      },
      undoNotificationInboxClear: (_source, args, context) => {
        const clearId = String((args.input as { clearId: string }).clearId);
        const table = context.store.table<ClearRow>(CLEARS);
        const clear = table.get(clearId);
        if (!clear) return { clear: null };
        const notifications = commsTables(context.store).notifications;
        const rows = clear.notificationIds
          .map((id) => notifications.get(id))
          .filter((row): row is NotificationRow => Boolean(row));
        setNotificationState(context.store, rows, 'MARK_UNDONE');
        const next = table.update(clearId, { status: 'UNDONE', restoredCount: rows.length, revision: clear.revision + 1 })!;
        return { clear: gqlClear(next) };
      },
      markWorkFeedItemsDone: (_source, args, context) => {
        const input = args.input as { items: { id: string }[] };
        const itemIds = input.items.map((item) => item.id);
        const rows = notificationsOfWorkItems(context.store, context.viewerId, itemIds).filter(
          (row) => row.state !== 'DONE'
        );
        const token = rememberUndo(context, rows);
        setNotificationState(context.store, rows, 'MARK_DONE');
        return { itemIds, undoToken: token };
      },
      undoWorkFeedItemsDone: (_source, args, context) => {
        applyUndo(context, String((args.input as { undoToken: string }).undoToken));
        return { patches: WORK_FEED_INVALIDATED };
      },
    },
  },
  OWNER
);

registerSubscriptionSource('notificationInboxUnreadUpdates', inboxUnreadSource);

// The agents domain lists the bots people can mention; none until it does.
registerPlaceholderResolvers({
  GraphqlUser: { mentionableBots: () => [] },
});
