/**
 * Notifications: creation (with mutes), state changes, and the two feeds
 * built from them — the Notifications inbox (`notificationInbox`) and Home's
 * work feed (`workFeed`) — plus their live updates over the Soup socket.
 * Every reader derives from the one `comms_notifications` table, so dots,
 * counts, rows and stacks always agree.
 */
import { findSoupEntity } from '../../graphql/soup/engine';
import { soupEntityMappers } from '../../graphql/soup/entities';
import { publish, subscribeTopic } from '../../graphql/pubsub';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import { getDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import {
  callEntity,
  channelEntity,
  gqlNotification,
  threadEntity,
} from './entities';
import {
  activeParticipants,
  avatarOf,
  COMMS_KV,
  commsTables,
  displayNameOf,
  type NotificationRow,
  nowIso,
  timeOf,
  viewerId,
} from './model';

/* ------------------------------------------------------------ row types */

export type InboxRowType =
  | 'CHANNEL_MENTION'
  | 'CHANNEL_MESSAGES'
  | 'CHANNEL_THREAD'
  | 'DISCUSSION_MENTION'
  | 'DISCUSSION_MESSAGES'
  | 'DISCUSSION_THREAD'
  | 'TASK'
  | 'EMAIL'
  | 'CALENDAR_EVENT'
  | 'CALENDAR_JOIN_REQUEST'
  | 'ACCESS_REQUESTED'
  | 'ACCESS_GRANTED'
  | 'AGENT'
  | 'PULL_REQUEST';

function inboxRowType(row: NotificationRow): InboxRowType {
  const channel = row.entityType === 'CHANNEL';
  switch (row.eventType) {
    case 'channel_mention':
      return 'CHANNEL_MENTION';
    case 'channel_message_reply':
      return 'CHANNEL_THREAD';
    case 'channel_message_send':
    case 'channel_message_reaction':
    case 'channel_invite':
    case 'call_started':
      return channel ? 'CHANNEL_MESSAGES' : 'DISCUSSION_MESSAGES';
    case 'channel_access_requested':
    case 'entity_access_requested':
      return 'ACCESS_REQUESTED';
    case 'entity_access_granted':
      return 'ACCESS_GRANTED';
    case 'task_assigned':
      return 'TASK';
    case 'new_email':
      return 'EMAIL';
    case 'calendar_event_join_request':
      return 'CALENDAR_JOIN_REQUEST';
    case 'calendar_event_reminder':
      return 'CALENDAR_EVENT';
    case 'document_mention':
    case 'mentioned_in_document_comment':
      return 'DISCUSSION_MENTION';
    case 'replied_to_document_comment_thread':
      return 'DISCUSSION_THREAD';
    case 'commented_on_document':
    case 'initiative_discussion':
    case 'crm_discussion':
      return row.threadId ? 'DISCUSSION_THREAD' : 'DISCUSSION_MESSAGES';
    case 'agent_session_settled':
    case 'agent_session_waiting_for_input':
    case 'agent_session_mentioned':
      return 'AGENT';
    default:
      return channel ? 'CHANNEL_MESSAGES' : 'DISCUSSION_MESSAGES';
  }
}

type StackKind =
  | 'CHANNEL_THREAD'
  | 'CHANNEL_MENTION'
  | 'CHANNEL_MESSAGES'
  | 'CHANNEL_REACTIONS'
  | 'COMMENT_THREAD'
  | 'COMMENT_MENTION'
  | 'COMMENTS'
  | 'DOCUMENT_MENTIONS'
  | 'DISCUSSION'
  | 'EVENT';

function stackKind(row: NotificationRow): StackKind {
  switch (row.eventType) {
    case 'channel_mention':
      return 'CHANNEL_MENTION';
    case 'channel_message_reply':
      return 'CHANNEL_THREAD';
    case 'channel_message_reaction':
      return 'CHANNEL_REACTIONS';
    case 'channel_message_send':
    case 'channel_invite':
    case 'call_started':
    case 'channel_access_requested':
      return 'CHANNEL_MESSAGES';
    case 'commented_on_document':
      return row.threadId ? 'COMMENT_THREAD' : 'COMMENTS';
    case 'mentioned_in_document_comment':
      return 'COMMENT_MENTION';
    case 'replied_to_document_comment_thread':
      return 'COMMENT_THREAD';
    case 'document_mention':
      return 'DOCUMENT_MENTIONS';
    case 'initiative_discussion':
    case 'crm_discussion':
      return 'DISCUSSION';
    default:
      return 'EVENT';
  }
}

/* ------------------------------------------------------------- live */

/** Active (not done, not cleared) rows of the viewer. */
export function activeNotifications(store: DemoStore, userId: string): NotificationRow[] {
  return [
    ...commsTables(store).notifications.list(
      (row) => row.userId === userId && row.state !== 'DONE' && !row.clearedBy
    ),
    ...foreignNotifications(store, userId).filter((row) => row.state !== 'DONE'),
  ];
}

/* ------------------------------------------- other domains' notifications */

const OWN_TYPES = new Set(['CHANNEL', 'CHANNEL_MESSAGE', 'CALL']);

type ForeignState = { state: NotificationRow['state']; updatedAt: string };

function foreignStates(store: DemoStore): Record<string, ForeignState> {
  return store.kv.get<Record<string, ForeignState>>(COMMS_KV.foreignStates) ?? {};
}

/**
 * Notifications other domains put on their own Soup entities (new emails,
 * …), so the inbox and Home's work feed list them beside the chat's. Their
 * read and done state is kept here.
 */
let storeVersion = 0;
const watched = new WeakSet<DemoStore>();

/** Bumps on every store write, so derived reads can be cached between writes. */
function versionOf(store: DemoStore): number {
  if (!watched.has(store)) {
    watched.add(store);
    store.on(() => {
      storeVersion += 1;
    });
  }
  return storeVersion;
}

type ForeignCache = {
  store: DemoStore;
  userId: string;
  version: number;
  rows: NotificationRow[];
  entities: Map<string, Record<string, unknown>>;
};

let foreignCache: ForeignCache | undefined;

/** Other domains' entities by `<type>:<id>` and their notifications, cached until the next write. */
function foreignSnapshot(store: DemoStore, userId: string): ForeignCache {
  const version = versionOf(store);
  if (foreignCache && foreignCache.store === store && foreignCache.userId === userId && foreignCache.version === version) {
    return foreignCache;
  }
  const entities = new Map<string, Record<string, unknown>>();
  const rows = collectForeignNotifications(store, userId, entities);
  foreignCache = { store, userId, version, rows, entities };
  return foreignCache;
}

/** Another domain's Soup entity, from the cached snapshot. */
export function foreignEntity(store: DemoStore, userId: string, entityType: string, entityId: string) {
  return foreignSnapshot(store, userId).entities.get(`${entityType}:${entityId}`) ?? null;
}

export function foreignNotifications(store: DemoStore, userId: string): NotificationRow[] {
  return foreignSnapshot(store, userId).rows;
}

function collectForeignNotifications(
  store: DemoStore,
  userId: string,
  entities: Map<string, Record<string, unknown>>
): NotificationRow[] {
  const context: DemoGraphqlContext = {
    store,
    viewerId: userId,
    locale: store.locale,
    now: new Date(),
    operationName: 'comms-foreign-notifications',
  };
  const states = foreignStates(store);
  const rows: NotificationRow[] = [];
  for (const mapper of soupEntityMappers()) {
    if (OWN_TYPES.has(mapper.entityType)) continue;
    let list: readonly Record<string, unknown>[];
    try {
      list = mapper.list(context);
    } catch {
      continue;
    }
    for (const entity of list) {
      if (entity.deletedAt) continue;
      entities.set(`${String(entity.entityType)}:${String(entity.id)}`, entity);
      const edge = entity.notifications;
      let notifications: unknown;
      try {
        notifications = typeof edge === 'function' ? edge.call(entity, {}, context) : edge;
      } catch {
        continue;
      }
      if (!Array.isArray(notifications)) continue;
      for (const item of notifications as Record<string, unknown>[]) {
        if (typeof item?.id !== 'string' || typeof item.createdAt !== 'string') continue;
        const override = states[item.id];
        const entityType = String(item.entityType ?? entity.entityType);
        rows.push({
          id: item.id,
          userId,
          eventType: String(item.eventType ?? ''),
          entityType,
          targetEntityType: String(item.targetEntityType ?? entityType),
          entityId: String(item.entityId ?? entity.id),
          state: override?.state ?? ((item.state as NotificationRow['state']) || 'UNSEEN'),
          createdAt: item.createdAt,
          updatedAt: override?.updatedAt ?? String(item.updatedAt ?? item.createdAt),
          viewedAt: (item.viewedAt as string | null) ?? null,
          senderId: (item.senderId as string | null) ?? null,
          sent: true,
          metadata: (item.metadata as Record<string, unknown>) ?? { __typename: 'GraphqlPingMetadata' },
          threadId: null,
          messageId: null,
        });
      }
    }
  }
  return rows;
}

/** A notification by id, ours or another domain's. */
export function findNotification(store: DemoStore, userId: string, id: string): NotificationRow | undefined {
  return (
    commsTables(store).notifications.get(id) ??
    foreignNotifications(store, userId).find((row) => row.id === id)
  );
}

/** Whether the viewer muted this item (channel mutes cover its mentions only with mentions_only). */
export function muteOf(store: DemoStore, userId: string, itemType: string, itemId: string) {
  const row = commsTables(store).unsubscribes.get(`${itemType}:${itemId}`);
  if (!row || row.userId !== userId) return undefined;
  if (row.snoozed_until && timeOf(row.snoozed_until) < Date.now()) return undefined;
  return row;
}

export type NewNotification = Omit<
  NotificationRow,
  'id' | 'state' | 'createdAt' | 'updatedAt' | 'viewedAt' | 'sent' | 'threadId' | 'messageId' | 'targetEntityType'
> & {
  id?: string;
  state?: NotificationRow['state'];
  createdAt?: string;
  threadId?: string | null;
  messageId?: string | null;
  targetEntityType?: string;
};

export function notificationRow(input: NewNotification): NotificationRow {
  const at = input.createdAt ?? nowIso();
  return {
    ...input,
    id: input.id ?? ids.fresh(),
    targetEntityType: input.targetEntityType ?? input.entityType,
    state: input.state ?? 'UNSEEN',
    createdAt: at,
    updatedAt: at,
    viewedAt: null,
    sent: true,
    threadId: input.threadId ?? null,
    messageId: input.messageId ?? null,
  };
}

/**
 * Files a notification for `userId`, unless they muted the item (a channel
 * set to Only @mentions still gets mentions), and pushes it live.
 */
export function notify(store: DemoStore, input: NewNotification): NotificationRow | undefined {
  const itemType = input.entityType.toLowerCase();
  const mute = muteOf(store, input.userId, itemType === 'channel_message' ? 'channel' : itemType, input.entityId);
  if (mute && !(mute.mentions_only && input.eventType === 'channel_mention')) return undefined;
  if (
    (store.kv.get<string[]>(COMMS_KV.disabledTypes) ?? []).includes(input.eventType)
  ) {
    return undefined;
  }
  const row = notificationRow(input);
  commsTables(store).notifications.insert(row);
  if (row.userId === viewerId(store)) {
    publish('notificationUpdates', {
      __typename: 'GraphqlNewNotification',
      notification: gqlNotification(row),
    });
    feedsChanged(store, [row]);
  }
  return row;
}

/** Changes the state of rows; returns the changed rows. */
export function setNotificationState(
  store: DemoStore,
  rows: readonly NotificationRow[],
  operation: 'MARK_SEEN' | 'MARK_DONE' | 'MARK_UNDONE' | 'MARK_UNSEEN'
): NotificationRow[] {
  const at = nowIso();
  const changed: NotificationRow[] = [];
  const table = commsTables(store).notifications;
  for (const row of rows) {
    const next =
      operation === 'MARK_SEEN'
        ? row.state === 'UNSEEN'
          ? 'SEEN'
          : row.state
        : operation === 'MARK_DONE'
          ? 'DONE'
          : operation === 'MARK_UNSEEN'
            ? 'UNSEEN'
            : row.state === 'DONE'
              ? 'SEEN'
              : row.state;
    if (next === row.state) {
      changed.push(row);
      continue;
    }
    if (!table.get(row.id)) {
      // Another domain's notification: its state lives here.
      store.kv.set(COMMS_KV.foreignStates, { ...foreignStates(store), [row.id]: { state: next, updatedAt: at } });
      changed.push({ ...row, state: next, updatedAt: at });
      continue;
    }
    const updated = table.update(row.id, {
      state: next,
      updatedAt: at,
      viewedAt: next === 'UNSEEN' ? null : (row.viewedAt ?? at),
    });
    if (updated) changed.push(updated);
  }
  const viewer = viewerId(store);
  const mine = changed.filter((row) => row.userId === viewer);
  for (const row of mine) {
    publish('notificationUpdates', {
      __typename: 'GraphqlUpdatedNotification',
      notification: gqlNotification(row),
    });
  }
  if (mine.length) feedsChanged(store, mine);
  return changed;
}

/* --------------------------------------------------------- entities */

/** The Soup entity a notification is filed under, as GraphQL returns it. */
export function feedEntity(
  store: DemoStore,
  entityType: string,
  entityId: string,
  viewer: string,
  context?: DemoGraphqlContext
): Record<string, unknown> | null {
  const tables = commsTables(store);
  if (entityType === 'CHANNEL') {
    const channel = tables.channels.get(entityId);
    return channel ? channelEntity(store, channel, viewer) : null;
  }
  if (entityType === 'CHANNEL_MESSAGE') {
    const root = tables.messages.get(entityId);
    return root ? threadEntity(store, root, viewer) : null;
  }
  if (entityType === 'CALL') {
    const call = tables.calls.get(entityId);
    return call ? callEntity(store, call, viewer) : null;
  }
  const cached = foreignEntity(store, viewer, entityType, entityId);
  if (cached) return cached;
  const graphqlContext: DemoGraphqlContext = context ?? {
    store,
    viewerId: viewer,
    locale: store.locale,
    now: new Date(),
    operationName: 'feed-entity',
  };
  try {
    return findSoupEntity({ entityType, entityId }, graphqlContext);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------- inbox */

type InboxRow = {
  id: string;
  rowType: InboxRowType;
  threadId: string | null;
  rows: NotificationRow[];
};

type InboxGroup = {
  groupId: string;
  entityType: string;
  entityId: string;
  sortAt: string;
  rows: InboxRow[];
};

function rowsByGroup(store: DemoStore, userId: string): InboxGroup[] {
  const groups = new Map<string, InboxGroup>();
  for (const row of activeNotifications(store, userId)) {
    const groupId = `${row.entityType.toLowerCase()}:${row.entityId}`;
    const group =
      groups.get(groupId) ??
      ({ groupId, entityType: row.entityType, entityId: row.entityId, sortAt: row.createdAt, rows: [] } as InboxGroup);
    if (timeOf(row.createdAt) > timeOf(group.sortAt)) group.sortAt = row.createdAt;
    const type = inboxRowType(row);
    const threadId = type === 'CHANNEL_THREAD' || type === 'DISCUSSION_THREAD' ? row.threadId : null;
    const rowId = `${groupId}|${type}|${threadId ?? ''}`;
    let inboxRow = group.rows.find((candidate) => candidate.id === rowId);
    if (!inboxRow) {
      inboxRow = { id: rowId, rowType: type, threadId, rows: [] };
      group.rows.push(inboxRow);
    }
    inboxRow.rows.push(row);
    groups.set(groupId, group);
  }
  for (const group of groups.values()) {
    for (const row of group.rows) {
      row.rows.sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt) || b.id.localeCompare(a.id));
    }
    group.rows.sort((a, b) => timeOf(b.rows[0]!.createdAt) - timeOf(a.rows[0]!.createdAt));
  }
  return [...groups.values()].sort(
    (a, b) => timeOf(b.sortAt) - timeOf(a.sortAt) || b.groupId.localeCompare(a.groupId)
  );
}

function revisionOf(rows: readonly NotificationRow[]): string {
  return rows.map((row) => `${row.id}:${row.state}`).join(',').slice(0, 2000) || 'empty';
}

function shortRevision(rows: readonly NotificationRow[]): string {
  return ids.uuid(`rev:${revisionOf(rows)}`);
}

function inboxActions(row: InboxRow) {
  const latest = row.rows[0]!;
  if (row.rowType === 'ACCESS_REQUESTED') {
    const requestId =
      (latest.metadata.requestId as string | undefined) ?? latest.messageId ?? latest.id;
    return [
      { kind: 'APPROVE', targetId: requestId, url: null },
      { kind: 'DENY', targetId: requestId, url: null },
    ];
  }
  return [{ kind: 'OPEN', targetId: null, url: null }];
}

function gqlInboxRow(row: InboxRow) {
  const latest = row.rows[0]!;
  return {
    __typename: 'NotificationInboxRow',
    id: row.id,
    rowType: row.rowType,
    alsoListedAs: [],
    threadId: row.threadId,
    latestAt: latest.createdAt,
    actor: latest.senderId
      ? { kind: 'USER', principalId: latest.senderId, name: displayNameOf(latest.senderId) }
      : { kind: 'MACRO', principalId: null, name: null },
    actions: inboxActions(row),
    unseen: row.rows.some((candidate) => candidate.state === 'UNSEEN'),
    count: row.rows.length,
    revision: shortRevision(row.rows),
    notifications: (args: { limit?: number | null } = {}) =>
      row.rows.slice(0, args?.limit ?? 20).map(gqlNotification),
  };
}

export type InboxScope = { rowTypes?: string[] | null; unreadOnly?: boolean | null };

function scopedGroups(store: DemoStore, userId: string, scope: InboxScope | null | undefined) {
  const types = scope?.rowTypes?.length ? new Set(scope.rowTypes) : undefined;
  return rowsByGroup(store, userId)
    .map((group) => ({
      ...group,
      rows: group.rows.filter(
        (row) =>
          (!types || types.has(row.rowType)) &&
          (!scope?.unreadOnly || row.rows.some((candidate) => candidate.state === 'UNSEEN'))
      ),
    }))
    .filter((group) => group.rows.length > 0);
}

function gqlInboxEntry(store: DemoStore, group: InboxGroup, viewer: string, context?: DemoGraphqlContext) {
  const entity = feedEntity(store, group.entityType, group.entityId, viewer, context);
  if (!entity) return null;
  return {
    __typename: 'NotificationInboxEntry',
    groupId: group.groupId,
    entity,
    sortAt: group.sortAt,
    rows: group.rows.map(gqlInboxRow),
  };
}

export function notificationInboxPage(
  context: DemoGraphqlContext,
  input: { scope?: InboxScope | null; limit?: number | null; cursor?: string | null } | null | undefined
) {
  const viewer = context.viewerId;
  const groups = scopedGroups(context.store, viewer, input?.scope);
  const offset = input?.cursor ? Number(atob(input.cursor)) || 0 : 0;
  const limit = Math.min(Math.max(input?.limit ?? 50, 1), 200);
  const page = groups
    .slice(offset, offset + limit)
    .map((group) => gqlInboxEntry(context.store, group, viewer, context))
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  const more = offset + limit < groups.length;
  const last = page.at(-1);
  return {
    entries: page,
    nextCursor: more ? btoa(String(offset + limit)) : null,
    nextPosition:
      more && last ? { sortAt: last.sortAt, entityId: last.groupId.split(':')[1] ?? '' } : null,
  };
}

/** Unread rows per kind, for the nav badges (`notificationInboxUnreadUpdates`). */
export function inboxUnreadCounts(store: DemoStore, userId: string) {
  const counts = new Map<InboxRowType, { count: number; chatCount: number }>();
  for (const group of rowsByGroup(store, userId)) {
    for (const row of group.rows) {
      if (!row.rows.some((candidate) => candidate.state === 'UNSEEN')) continue;
      const entry = counts.get(row.rowType) ?? { count: 0, chatCount: 0 };
      entry.count += 1;
      if (row.rowType === 'CHANNEL_MENTION' || row.rowType === 'CHANNEL_MESSAGES') entry.chatCount += 1;
      counts.set(row.rowType, entry);
    }
  }
  return [...counts.entries()].map(([rowType, value]) => ({
    __typename: 'NotificationInboxUnreadCount',
    rowType,
    count: value.count,
    chatCount: value.chatCount,
  }));
}

/** Rows of the inbox selected by row ids (done, seen, undo). */
export function notificationsOfInboxRows(store: DemoStore, userId: string, rowIds: readonly string[]) {
  const wanted = new Set(rowIds);
  return rowsByGroup(store, userId)
    .flatMap((group) => group.rows)
    .filter((row) => wanted.has(row.id))
    .flatMap((row) => row.rows);
}

/* --------------------------------------------------------- work feed */

type WorkItem = {
  id: string;
  entityType: string;
  entityId: string;
  itemType: string;
  rows: NotificationRow[];
  touchedAt: string | null;
};

function workItemType(entityType: string, entity: Record<string, unknown> | null): string {
  switch (entityType) {
    case 'CHANNEL':
      return 'CHANNEL';
    case 'CHANNEL_MESSAGE':
      return 'CHANNEL_THREAD';
    case 'EMAIL_THREAD':
      return 'EMAIL';
    case 'CALENDAR_EVENT':
      return 'CALENDAR_EVENT';
    case 'PROJECT':
      return 'PROJECT';
    case 'INITIATIVE':
      return 'INITIATIVE';
    case 'CHAT':
      return 'CHAT';
    case 'AGENT_SESSION':
      return 'AGENT_SESSION';
    case 'DOCUMENT': {
      const subType = entity?.subType as { __typename?: string } | null | undefined;
      return subType?.__typename === 'GraphqlTaskSubType' ? 'TASK' : 'DOCUMENT';
    }
    default:
      return entityType;
  }
}

/** Work feed items: one per entity with attention, channel threads apart. */
function workItems(store: DemoStore, userId: string, includeDone: boolean): WorkItem[] {
  const items = new Map<string, WorkItem>();
  const rows = [
    ...commsTables(store).notifications.list(
      (row) => row.userId === userId && !row.clearedBy && (includeDone || row.state !== 'DONE')
    ),
    ...foreignNotifications(store, userId).filter((row) => includeDone || row.state !== 'DONE'),
  ];
  for (const row of rows) {
    const thread =
      row.entityType === 'CHANNEL' && row.threadId && row.eventType === 'channel_message_reply';
    const entityType = thread ? 'CHANNEL_MESSAGE' : row.entityType;
    const entityId = thread ? row.threadId! : row.entityId;
    const id = `${entityType.toLowerCase()}:${entityId}`;
    const item =
      items.get(id) ?? { id, entityType, entityId, itemType: '', rows: [], touchedAt: null };
    item.rows.push(row);
    items.set(id, item);
  }
  // Own work: channels the viewer wrote in today and yesterday.
  for (const message of commsTables(store).messages.list(
    (row) => row.senderId === userId && row.parentType === 'channel' && Date.now() - timeOf(row.createdAt) < 2 * 86_400_000
  )) {
    const id = `channel:${message.parentId}`;
    const item =
      items.get(id) ?? { id, entityType: 'CHANNEL', entityId: message.parentId, itemType: '', rows: [], touchedAt: null };
    if (!item.touchedAt || timeOf(message.createdAt) > timeOf(item.touchedAt)) item.touchedAt = message.createdAt;
    items.set(id, item);
  }
  for (const item of items.values()) {
    item.rows.sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt) || b.id.localeCompare(a.id));
  }
  return [...items.values()];
}

function itemSortAt(item: WorkItem): string {
  const attention = item.rows.find((row) => row.state !== 'DONE')?.createdAt;
  if (!attention) return item.touchedAt ?? item.rows[0]?.createdAt ?? nowIso();
  if (!item.touchedAt) return attention;
  return timeOf(attention) >= timeOf(item.touchedAt) ? attention : item.touchedAt;
}

function gqlWorkEntry(store: DemoStore, item: WorkItem, viewer: string, context?: DemoGraphqlContext) {
  const entity = feedEntity(store, item.entityType, item.entityId, viewer, context);
  if (!entity) return null;
  const active = item.rows.filter((row) => row.state !== 'DONE');
  const stacks = new Map<string, NotificationRow[]>();
  for (const row of active) {
    const kind = stackKind(row);
    const key = `${kind}|${kind === 'CHANNEL_THREAD' || kind === 'COMMENT_THREAD' ? (row.threadId ?? '') : ''}`;
    stacks.set(key, [...(stacks.get(key) ?? []), row]);
  }
  const attentionAt = active[0]?.createdAt ?? null;
  const sortAt = itemSortAt(item);
  const state = active.some((row) => row.state === 'UNSEEN') ? 'UNSEEN' : active.length ? 'SEEN' : 'DONE';
  const stackList = [...stacks.entries()]
    .map(([key, rows]) => ({
      __typename: 'WorkFeedStack',
      kind: key.split('|')[0],
      threadId: key.split('|')[1] || null,
      latestAt: rows[0]!.createdAt,
      unseen: rows.some((row) => row.state === 'UNSEEN'),
      count: rows.length,
      notifications: (args: { limit?: number | null } = {}) =>
        rows.slice(0, args?.limit ?? 100).map(gqlNotification),
    }))
    .sort((a, b) => timeOf(b.latestAt) - timeOf(a.latestAt));
  return {
    __typename: 'WorkFeedEntry',
    sortAt,
    touchedAt: item.touchedAt,
    revision: shortRevision(item.rows),
    primaryReason: attentionAt && (!item.touchedAt || timeOf(attentionAt) >= timeOf(item.touchedAt)) ? 'ATTENTION' : 'OWN_WORK',
    primaryStackIndex: stackList.length ? 0 : null,
    item: {
      __typename: 'WorkFeedItem',
      id: item.id,
      entity,
      state,
      attentionAt,
      unseenCount: active.filter((row) => row.state === 'UNSEEN').length,
      stacks: stackList,
    },
  };
}

export type WorkFeedScope = { mode?: string | null; types?: string[] | null; includeSnippets?: boolean | null };

function scopedWorkEntries(
  store: DemoStore,
  viewer: string,
  scope: WorkFeedScope | null | undefined,
  state: string | null | undefined,
  context?: DemoGraphqlContext
) {
  const work = scope?.mode !== 'ATTENTION';
  const types = scope?.types?.length ? new Set(scope.types) : undefined;
  return workItems(store, viewer, false)
    .filter((item) => work || item.rows.some((row) => row.state !== 'DONE'))
    .map((item) => gqlWorkEntry(store, item, viewer, context))
    .filter((entry): entry is NonNullable<typeof entry> => {
      if (!entry) return false;
      if (!entry.item.attentionAt && !entry.touchedAt) return false;
      const itemType = workItemType(
        entry.item.entity.entityType as string,
        entry.item.entity as Record<string, unknown>
      );
      if (types && !types.has(itemType)) return false;
      if (state && entry.item.state !== state) return false;
      return true;
    })
    .sort((a, b) => timeOf(b.sortAt) - timeOf(a.sortAt) || b.item.id.localeCompare(a.item.id));
}

export function workFeedPage(
  context: DemoGraphqlContext,
  input: { scope?: WorkFeedScope | null; state?: string | null; limit?: number | null; cursor?: string | null } | null | undefined
) {
  const entries = scopedWorkEntries(context.store, context.viewerId, input?.scope, input?.state, context);
  const offset = input?.cursor ? Number(atob(input.cursor)) || 0 : 0;
  const limit = Math.min(Math.max(input?.limit ?? 50, 1), 200);
  const page = entries.slice(offset, offset + limit);
  const more = offset + limit < entries.length;
  const last = page.at(-1);
  return {
    entries: page,
    nextCursor: more ? btoa(String(offset + limit)) : null,
    nextPosition: more && last ? { sortAt: last.sortAt, entityId: last.item.id } : null,
  };
}

/** Rows of work feed items (by item id) for done and undo. */
export function notificationsOfWorkItems(store: DemoStore, userId: string, itemIds: readonly string[]) {
  const wanted = new Set(itemIds);
  return workItems(store, userId, true)
    .filter((item) => wanted.has(item.id))
    .flatMap((item) => item.rows);
}

/* --------------------------------------------------- live feed patches */

const UNREAD_TOPIC = 'demo:comms:inbox-unread';

/** Pushes the inbox, work feed and badge changes that `rows` cause. */
export function feedsChanged(store: DemoStore, rows: readonly NotificationRow[]): void {
  const viewer = viewerId(store);
  const groupIds = new Set(rows.map((row) => `${row.entityType.toLowerCase()}:${row.entityId}`));
  publish(
    'notificationInboxUpdates',
    [...groupIds].map((groupId) => ({ __typename: 'NotificationInboxInvalidated', refresh: true, groupId })),
  );
  publish('workFeedUpdates', [{ __typename: 'WorkFeedInvalidated', refresh: true }]);
  publish(UNREAD_TOPIC, inboxUnreadCounts(store, viewer));
}

/** `notificationInboxUnreadUpdates`: the counts at once, then on every change. */
export async function* inboxUnreadSource(
  _args: Record<string, unknown>,
  context: DemoGraphqlContext
): AsyncGenerator<unknown> {
  yield inboxUnreadCounts(context.store, context.viewerId);
  const events = subscribeTopic(UNREAD_TOPIC, {});
  try {
    for await (const event of events) yield event[UNREAD_TOPIC];
  } finally {
    await events.return?.();
  }
}

/** Notification metadata helpers shared by the channel and call handlers. */
// People are named from their user id; only bots and agents carry a name.
export const notificationSender = (userId: string) => ({
  senderDisplayName: null as string | null,
  senderProfilePictureUrl: avatarOf(userId),
  senderClientKind: null,
});

export function channelMembersExcept(store: DemoStore, channelId: string, except: string): string[] {
  const channel = commsTables(store).channels.get(channelId);
  if (!channel) return [];
  return activeParticipants(channel)
    .map((participant) => participant.userId)
    .filter((userId) => userId !== except);
}

export function demoStore(): DemoStore {
  return getDemoStore();
}
