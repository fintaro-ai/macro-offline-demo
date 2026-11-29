/**
 * The unified messages API (`/messages/{parent_type}/{parent_id}/…`):
 * channel and call chat messages, threads, reactions, typing. Channels and
 * calls are served as this domain's routes; any other parent (document,
 * initiative and CRM discussions) as placeholder routes on the same store,
 * which a domain serving its own discussions replaces.
 */
import { definePlaceholderRoutes, defineRoutes, type DemoCtx, type RouteBuilder } from '../../runtime/router';
import { json, noContent, status } from '../../runtime/reply';
import { emitGateway } from '../../runtime/ws/gateway';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import {
  type ActivityRow,
  channelDisplayName,
  commsTables,
  ctxViewer,
  isParticipant,
  type MessageRow,
  mentionedUserIds,
  nowIso,
  plainText,
  type SimpleMention,
  timeOf,
  viewerId,
} from './model';
import { GRAPHQL_CHANNEL_TYPE } from './entities';
import { notificationSender, notify } from './notify';

export type Parent = { type: string; id: string };

/* ----------------------------------------------------------- wire shapes */

export function apiMessage(row: MessageRow) {
  return {
    id: row.id,
    parent: { type: row.parentType, id: row.parentId },
    thread_id: row.threadId,
    kind: row.kind,
    sender_id: row.senderId,
    content: row.deletedAt ? '' : row.content,
    mentions: row.mentions,
    attachments: row.deletedAt ? [] : row.attachments,
    reactions: row.reactions.filter((reaction) => reaction.users.length > 0),
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    edited_at: row.editedAt,
    deleted_at: row.deletedAt,
    link_previews: [],
    ...(row.guestName ? { guest_name: row.guestName } : {}),
  };
}

export function liveReplies(store: DemoStore, rootId: string): MessageRow[] {
  return commsTables(store)
    .messages.list((row) => row.threadId === rootId && !row.deletedAt)
    .sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt) || a.id.localeCompare(b.id));
}

export function threadState(store: DemoStore, root: MessageRow) {
  return {
    root_id: root.id,
    user_id: root.senderId,
    resolved: root.resolved ?? false,
    anchor: null,
    created_at: root.createdAt,
    updated_at: root.updatedAt,
    deleted_at: null,
  };
}

export function listItem(store: DemoStore, root: MessageRow) {
  const replies = liveReplies(store, root.id);
  return {
    ...apiMessage(root),
    state: threadState(store, root),
    thread: {
      reply_count: replies.length,
      latest_reply_at: replies.at(-1)?.createdAt ?? null,
      preview: replies.slice(0, 3).map(apiMessage),
    },
  };
}

/* -------------------------------------------------------------- realtime */

/** `message_update` to every gateway socket (the app drops its own echo by nonce). */
export function emitMessageEvent(
  parent: Parent,
  actor: string,
  change: Record<string, unknown>,
  nonce?: string | null
): void {
  emitGateway({
    type: 'message_update',
    data: JSON.stringify({ actor, parent, nonce: nonce ?? ids.fresh(), change }),
  });
}

export function emitActivity(activity: ActivityRow): void {
  emitGateway({
    type: 'timeline_activity',
    data: JSON.stringify({
      parent: { type: activity.parentType, id: activity.parentId },
      activities: [apiActivity(activity)],
    }),
  });
}

export function apiActivity(activity: ActivityRow) {
  return {
    id: activity.id,
    actor_id: activity.actorId,
    occurred_at: activity.occurredAt,
    action: activity.action,
    payload: activity.payload,
  };
}

export function recordActivity(
  store: DemoStore,
  parent: Parent,
  actorId: string,
  action: string,
  payload: Record<string, unknown>
): ActivityRow {
  const row: ActivityRow = {
    id: ids.fresh(),
    parentType: parent.type,
    parentId: parent.id,
    actorId,
    occurredAt: nowIso(),
    action,
    payload,
  };
  commsTables(store).activities.insert(row);
  emitActivity(row);
  return row;
}

/* ------------------------------------------------------------- writing */

export type PostInput = {
  parent: Parent;
  senderId: string;
  content: string;
  id?: string;
  threadId?: string | null;
  mentions?: SimpleMention[];
  attachments?: { entity_type: string; entity_id: string; width?: number | null; height?: number | null }[];
  nonce?: string | null;
  notificationPolicy?: string | null;
  guestName?: string | null;
  createdAt?: string;
};

/**
 * Stores a message, pushes `posted`, and files notifications for the
 * viewer when someone else wrote in a channel they are in.
 */
export function postMessage(store: DemoStore, input: PostInput): MessageRow {
  const at = input.createdAt ?? nowIso();
  const mentionIds = mentionedUserIds(input.content);
  const mentions: SimpleMention[] = input.mentions?.length
    ? input.mentions
    : mentionIds.map((id) => ({ entity_type: 'user', entity_id: id }));
  const row: MessageRow = {
    id: input.id ?? ids.fresh(),
    parentType: input.parent.type,
    parentId: input.parent.id,
    threadId: input.threadId ?? null,
    kind: 'message',
    senderId: input.senderId,
    content: input.content,
    mentions,
    attachments: (input.attachments ?? []).map((attachment) => ({
      id: ids.fresh(),
      created_at: at,
      entity_type: attachment.entity_type,
      entity_id: attachment.entity_id,
      width: attachment.width ?? null,
      height: attachment.height ?? null,
    })),
    reactions: [],
    createdAt: at,
    updatedAt: at,
    editedAt: null,
    deletedAt: null,
    guestName: input.guestName ?? null,
  };
  const tables = commsTables(store);
  tables.messages.insert(row);
  if (row.threadId) {
    tables.messages.update(row.threadId, { updatedAt: at });
  }
  if (input.parent.type === 'channel') {
    tables.channels.update(input.parent.id, (channel) => ({
      updatedAt: at,
      interactedAt: { ...channel.interactedAt, [input.senderId]: at },
      ...(input.senderId === viewerId(store)
        ? { viewedAt: { ...channel.viewedAt, [input.senderId]: at } }
        : {}),
    }));
  }
  emitMessageEvent(
    input.parent,
    input.senderId,
    {
      type: 'posted',
      message: apiMessage(row),
      mentions: row.mentions,
      notification_policy: input.notificationPolicy ?? 'Default',
    },
    input.nonce
  );
  if (input.notificationPolicy !== 'Silent') notifyViewerOfPost(store, row);
  return row;
}

/** What the viewer hears about a colleague's channel message. */
function notifyViewerOfPost(store: DemoStore, row: MessageRow): void {
  if (row.parentType !== 'channel') return;
  const viewer = viewerId(store);
  if (row.senderId === viewer) return;
  const channel = commsTables(store).channels.get(row.parentId);
  if (!channel || !isParticipant(channel, viewer)) return;
  const mentioned = row.mentions.some((mention) => mention.entity_id === viewer);
  const base = {
    userId: viewer,
    entityType: 'CHANNEL',
    entityId: channel.id,
    senderId: row.senderId,
    createdAt: row.createdAt,
    threadId: row.threadId,
    messageId: row.id,
  };
  const channelType = GRAPHQL_CHANNEL_TYPE[channel.channelType];
  const channelName = channelDisplayName(channel, viewer);
  const content = plainText(row.content);
  const hasAttachments = row.attachments.length > 0;
  if (mentioned) {
    notify(store, {
      ...base,
      eventType: 'channel_mention',
      metadata: {
        __typename: 'GraphqlChannelMentionMetadata',
        messageId: row.id,
        messageContent: content,
        hasAttachments,
        threadId: row.threadId,
        channelType,
        channelName,
        ...notificationSender(row.senderId),
      },
    });
    return;
  }
  if (row.threadId) {
    const root = commsTables(store).messages.get(row.threadId);
    const inThread =
      root?.senderId === viewer ||
      liveReplies(store, row.threadId).some((reply) => reply.senderId === viewer);
    if (!inThread) return;
    notify(store, {
      ...base,
      eventType: 'channel_message_reply',
      metadata: {
        __typename: 'GraphqlChannelReplyMetadata',
        threadId: row.threadId,
        messageId: row.id,
        userId: row.senderId,
        messageContent: content,
        hasAttachments,
        threadParentSenderId: root?.senderId ?? null,
        channelType,
        channelName,
        ...notificationSender(row.senderId),
      },
    });
    return;
  }
  notify(store, {
    ...base,
    eventType: 'channel_message_send',
    metadata: {
      __typename: 'GraphqlChannelMessageSendMetadata',
      sender: row.senderId,
      messageContent: content,
      messageId: row.id,
      hasAttachments,
      channelType,
      channelName,
      ...notificationSender(row.senderId),
    },
  });
}

export function toggleReaction(
  store: DemoStore,
  message: MessageRow,
  actor: string,
  emoji: string,
  add: boolean,
  nonce?: string | null
): MessageRow {
  const reactions = message.reactions.map((reaction) => ({ ...reaction, users: [...reaction.users] }));
  let reaction = reactions.find((candidate) => candidate.emoji === emoji);
  if (!reaction) {
    reaction = { emoji, users: [] };
    reactions.push(reaction);
  }
  const has = reaction.users.includes(actor);
  if (add && !has) reaction.users.push(actor);
  if (!add && has) reaction.users = reaction.users.filter((user) => user !== actor);
  const updated = commsTables(store).messages.update(message.id, {
    reactions: reactions.filter((candidate) => candidate.users.length > 0),
  })!;
  emitMessageEvent(
    { type: message.parentType, id: message.parentId },
    actor,
    { type: 'reaction_changed', added: add, emoji, message: apiMessage(updated) },
    nonce
  );
  const viewer = viewerId(store);
  if (add && actor !== viewer && message.senderId === viewer && message.parentType === 'channel') {
    const channel = commsTables(store).channels.get(message.parentId);
    if (channel) {
      notify(store, {
        userId: viewer,
        eventType: 'channel_message_reaction',
        entityType: 'CHANNEL',
        entityId: channel.id,
        senderId: actor,
        threadId: message.threadId,
        messageId: message.id,
        metadata: {
          __typename: 'GraphqlChannelMessageReactionMetadata',
          messageId: message.id,
          threadId: message.threadId,
          messageContent: plainText(message.content),
          emoji,
          channelType: GRAPHQL_CHANNEL_TYPE[channel.channelType],
          channelName: channelDisplayName(channel, viewer),
          senderProfilePictureUrl: null,
        },
      });
    }
  }
  return updated;
}

/* ------------------------------------------------------------- timeline */

type Selection = {
  limit?: number | null;
  cursor?: { created_at: string; id: string } | null;
  direction?: 'older' | 'newer' | null;
  around?: string | null;
  ids?: string[] | null;
};

function readSelection(ctx: DemoCtx): Selection {
  try {
    return JSON.parse(ctx.query.get('selection') ?? '{}') as Selection;
  } catch {
    return {};
  }
}

type Entry = { at: string; id: string; value: Record<string, unknown> };

function callEntryStatus(store: DemoStore, rootId: string) {
  const call = commsTables(store).calls.get(rootId);
  if (!call) return { state: 'record_deleted' };
  if (call.isActive) return { state: 'live' };
  return {
    state: 'ended',
    ended_at: call.endedAt ?? call.startedAt,
    duration_ms: Math.max(0, timeOf(call.endedAt) - timeOf(call.startedAt)),
  };
}

function timelineEntries(store: DemoStore, parent: Parent): Entry[] {
  const tables = commsTables(store);
  const entries: Entry[] = [];
  for (const root of tables.messages.list(
    (row) => row.parentType === parent.type && row.parentId === parent.id && !row.threadId
  )) {
    if (root.deletedAt && liveReplies(store, root.id).length === 0) continue;
    const item = listItem(store, root);
    entries.push({
      at: root.createdAt,
      id: root.id,
      value:
        root.kind === 'call_root'
          ? { type: 'call', message: item, status: callEntryStatus(store, root.id) }
          : { type: 'message', message: item },
    });
  }
  for (const activity of tables.activities.list(
    (row) => row.parentType === parent.type && row.parentId === parent.id
  )) {
    entries.push({ at: activity.occurredAt, id: activity.id, value: { type: 'activity', activity: apiActivity(activity) } });
  }
  return entries.sort((a, b) => timeOf(b.at) - timeOf(a.at) || b.id.localeCompare(a.id));
}

function compareToCursor(entry: Entry, cursor: { created_at: string; id: string }): number {
  return timeOf(entry.at) - timeOf(cursor.created_at) || entry.id.localeCompare(cursor.id);
}

function cursorOf(entry: Entry | undefined) {
  return entry ? { created_at: entry.at, id: entry.id } : null;
}

function timeline(store: DemoStore, parent: Parent, selection: Selection) {
  const all = timelineEntries(store, parent);
  const limit = Math.min(Math.max(selection.limit ?? 50, 1), 100);
  let start = 0;
  let end = 0;
  if (selection.around) {
    const message = commsTables(store).messages.get(selection.around);
    const anchorId = message?.threadId ?? selection.around;
    const index = all.findIndex((entry) => entry.id === anchorId);
    if (index === -1) {
      end = Math.min(limit, all.length);
    } else {
      const before = Math.floor((limit - 1) / 2);
      start = Math.max(0, index - (limit - 1 - before));
      end = Math.min(all.length, index + before + 1);
    }
  } else if (selection.cursor) {
    const cursor = selection.cursor;
    if (selection.direction === 'newer') {
      const newer = all.filter((entry) => compareToCursor(entry, cursor) > 0);
      // newest first: take the `limit` entries just after the cursor.
      const slice = newer.slice(Math.max(0, newer.length - limit));
      start = all.indexOf(slice[0]!);
      end = start + slice.length;
      if (!slice.length) {
        start = 0;
        end = 0;
      }
    } else {
      start = all.findIndex((entry) => compareToCursor(entry, cursor) < 0);
      if (start === -1) start = all.length;
      end = Math.min(all.length, start + limit);
    }
  } else {
    end = Math.min(limit, all.length);
  }
  const page = all.slice(start, end);
  const hasOlder = end < all.length;
  const hasNewer = start > 0 && Boolean(selection.cursor || selection.around);
  return {
    entries: page.map((entry) => entry.value),
    next_cursor: hasOlder ? cursorOf(page.at(-1) ?? all[start]) : null,
    previous_cursor: hasNewer ? cursorOf(page[0]) : null,
  };
}

/* -------------------------------------------------------------- routes */

function parentOf(ctx: DemoCtx, type?: string): Parent {
  return { type: type ?? ctx.params.parentType ?? 'channel', id: ctx.params.parentId ?? '' };
}

function findMessage(ctx: DemoCtx, parent: Parent): MessageRow | undefined {
  const row = commsTables(ctx.store).messages.get(ctx.params.messageId ?? '');
  if (!row || row.parentId !== parent.id) return undefined;
  return row;
}

type PostBody = {
  id?: string;
  content: string;
  thread_id?: string | null;
  mentions?: SimpleMention[];
  attachments?: { entity_type: string; entity_id: string; width?: number; height?: number }[];
  nonce?: string;
  notification_policy?: string;
};

export function messageRoutes(type?: string) {
  return (r: RouteBuilder) => {
    const base = type ? `/messages/${type}/:parentId` : '/messages/:parentType/:parentId';

    r.get(`${base}/timeline`, (ctx) => json(timeline(ctx.store, parentOf(ctx, type), readSelection(ctx))));

    r.get(base, (ctx) => {
      const parent = parentOf(ctx, type);
      const selection = readSelection(ctx);
      const tables = commsTables(ctx.store);
      let roots = tables.messages.list(
        (row) => row.parentType === parent.type && row.parentId === parent.id && !row.threadId
      );
      if (selection.ids?.length) {
        const wanted = new Set(selection.ids);
        roots = roots.filter((row) => wanted.has(row.id));
      }
      roots.sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt));
      return { items: roots.slice(0, selection.limit ?? 100).map((root) => listItem(ctx.store, root)), next_cursor: null, previous_cursor: null };
    });

    r.get(`${base}/items/:messageId`, (ctx) => {
      const row = findMessage(ctx, parentOf(ctx, type));
      return row ? apiMessage(row) : status(404, { message: 'message not found' });
    });

    r.get(`${base}/threads/:messageId`, (ctx) => {
      const root = findMessage(ctx, parentOf(ctx, type));
      if (!root) return status(404, { message: 'thread not found' });
      return {
        root: apiMessage(root),
        replies: liveReplies(ctx.store, root.id).map(apiMessage),
        state: threadState(ctx.store, root),
      };
    });

    r.post(base, async (ctx) => {
      const parent = parentOf(ctx, type);
      const body = await ctx.json<PostBody>();
      if (!body || typeof body.content !== 'string') return status(400, { message: 'content required' });
      if (body.id && commsTables(ctx.store).messages.get(body.id)) {
        return status(409, { message: 'message already exists' });
      }
      const row = postMessage(ctx.store, {
        parent,
        senderId: ctxViewer(ctx),
        content: body.content,
        id: body.id,
        threadId: body.thread_id ?? null,
        mentions: body.mentions,
        attachments: body.attachments,
        nonce: body.nonce ?? body.id,
        notificationPolicy: body.notification_policy,
      });
      for (const listener of POST_LISTENERS) listener(ctx.store, row);
      return apiMessage(row);
    });

    r.patch(`${base}/items/:messageId`, async (ctx) => {
      const parent = parentOf(ctx, type);
      const row = findMessage(ctx, parent);
      if (!row) return status(404, { message: 'message not found' });
      const body = await ctx.json<{ content?: string; mentions?: SimpleMention[]; nonce?: string; attachments?: { add?: PostBody['attachments']; remove?: string[] } }>();
      const at = nowIso();
      let attachments = row.attachments;
      if (body?.attachments?.remove?.length) {
        const removed = new Set(body.attachments.remove);
        attachments = attachments.filter((attachment) => !removed.has(attachment.id));
      }
      if (body?.attachments?.add?.length) {
        attachments = [
          ...attachments,
          ...body.attachments.add.map((attachment) => ({
            id: ids.fresh(),
            created_at: at,
            entity_type: attachment.entity_type,
            entity_id: attachment.entity_id,
            width: attachment.width ?? null,
            height: attachment.height ?? null,
          })),
        ];
      }
      const previous = row.attachments;
      const updated = commsTables(ctx.store).messages.update(row.id, {
        content: body?.content ?? row.content,
        mentions:
          body?.mentions ??
          (body?.content ? mentionedUserIds(body.content).map((id) => ({ entity_type: 'user', entity_id: id })) : row.mentions),
        attachments,
        editedAt: body?.content !== undefined ? at : row.editedAt,
        updatedAt: at,
      })!;
      emitMessageEvent(
        parent,
        ctxViewer(ctx),
        {
          type: 'edited',
          message: apiMessage(updated),
          mentions: updated.mentions,
          notification_policy: 'Default',
          previous_attachments: previous,
        },
        body?.nonce
      );
      return apiMessage(updated);
    });

    r.delete(`${base}/items/:messageId`, (ctx) => {
      const parent = parentOf(ctx, type);
      const row = findMessage(ctx, parent);
      if (!row) return status(404, { message: 'message not found' });
      const at = nowIso();
      const updated = commsTables(ctx.store).messages.update(row.id, { deletedAt: at, updatedAt: at })!;
      emitMessageEvent(parent, ctxViewer(ctx), { type: 'message_deleted', message: apiMessage(updated) }, ctx.query.get('nonce'));
      return apiMessage(updated);
    });

    r.post(`${base}/items/:messageId/reactions`, async (ctx) => {
      const parent = parentOf(ctx, type);
      const row = findMessage(ctx, parent);
      if (!row) return status(404, { message: 'message not found' });
      const body = await ctx.json<{ emoji: string; add: boolean; nonce?: string }>();
      return apiMessage(toggleReaction(ctx.store, row, ctxViewer(ctx), body.emoji, body.add, body.nonce));
    });

    r.delete(`${base}/items/:messageId/link_previews`, (ctx) => {
      const row = findMessage(ctx, parentOf(ctx, type));
      return row ? apiMessage(row) : status(404, { message: 'message not found' });
    });

    r.patch(`${base}/threads/:messageId`, async (ctx) => {
      const parent = parentOf(ctx, type);
      const root = findMessage(ctx, parent);
      if (!root) return status(404, { message: 'thread not found' });
      const body = await ctx.json<{ resolved?: boolean; nonce?: string }>();
      const updated = commsTables(ctx.store).messages.update(root.id, {
        resolved: body?.resolved ?? root.resolved ?? false,
        updatedAt: nowIso(),
      })!;
      const state = threadState(ctx.store, updated);
      emitMessageEvent(parent, ctxViewer(ctx), { type: 'thread_updated', state }, body?.nonce);
      return state;
    });

    r.delete(`${base}/threads/:messageId`, (ctx) => {
      const parent = parentOf(ctx, type);
      const root = findMessage(ctx, parent);
      if (!root) return status(404, { message: 'thread not found' });
      const at = nowIso();
      const table = commsTables(ctx.store).messages;
      for (const reply of table.list((row) => row.threadId === root.id)) table.update(reply.id, { deletedAt: at });
      const updated = table.update(root.id, { deletedAt: at, updatedAt: at })!;
      const state = { ...threadState(ctx.store, updated), deleted_at: at };
      emitMessageEvent(parent, ctxViewer(ctx), { type: 'thread_updated', state });
      return state;
    });

    r.post(`${base}/typing`, async (ctx) => {
      // The server only fans typing out to the other participants.
      await ctx.json();
      return noContent();
    });

    r.get(`${base}/legacy/:number`, () => status(404, { message: 'no legacy comment' }));
  };
}

type PostListener = (store: DemoStore, row: MessageRow) => void;
const POST_LISTENERS = new Set<PostListener>();

/** Runs after the viewer posts (scripted replies listen here). */
export function onViewerPost(listener: PostListener): void {
  POST_LISTENERS.add(listener);
}

defineRoutes('dss', messageRoutes('channel'), 'channels-calls-notifications');
defineRoutes('dss', messageRoutes('call'), 'channels-calls-notifications');
// Discussions of other parents (documents, projects, CRM records) until
// their domain answers them.
definePlaceholderRoutes('dss', messageRoutes());
