/**
 * Comments and discussions on documents: `/messages/document/{id}/…` (the
 * margin threads anchored to comment marks, the Discussion panel's
 * unanchored roots, PDF highlight and spreadsheet cell threads). Posts,
 * edits, deletes, reactions, resolve and typing are stored and pushed to
 * the app as gateway `message_update` frames; a comment by Lena gets a
 * colleague's answer a few seconds later.
 */
import type { Message } from '@service-storage/generated/schemas/message';
import type { MessageListItem } from '@service-storage/generated/schemas/messageListItem';
import type { ThreadState } from '@service-storage/generated/schemas/threadState';
import { status } from '../../../runtime/reply';
import type { DemoCtx } from '../../../runtime/router';
import { scheduleDemoEvent } from '../../../runtime/timing';
import { emitGateway } from '../../../runtime/ws/gateway';
import type {
  DemoDocMessage,
  DemoDocThread,
} from '../../../seed/documents-editors/rows';
import { DEMO_PEOPLE, findDemoPerson } from '../../../seed/world';
import type { DemoStore } from '../../../store/store';
import { DOCS_TABLES, findDocument, viewerId } from '../model';
import { docRoutes } from '../routes';

const PREVIEW_REPLIES = 3;
const DEFAULT_LIMIT = 50;

function messages(store: DemoStore) {
  return store.table<DemoDocMessage>(DOCS_TABLES.messages);
}

function threads(store: DemoStore) {
  return store.table<DemoDocThread>(DOCS_TABLES.threads);
}

function toMessage(row: DemoDocMessage): Message {
  const { documentId: _documentId, ...message } = row;
  return message;
}

function toThreadState(row: DemoDocThread): ThreadState {
  const { id: _id, documentId: _documentId, ...state } = row;
  return state;
}

function byTime(a: Message, b: Message): number {
  return a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
}

function repliesOf(store: DemoStore, rootId: string): Message[] {
  return messages(store)
    .list((row) => row.thread_id === rootId && !row.deleted_at)
    .map(toMessage)
    .sort(byTime);
}

function stateOf(store: DemoStore, root: Message, documentId: string) {
  const row = threads(store).get(root.id);
  if (row) return toThreadState(row);
  return {
    root_id: root.id,
    user_id: root.sender_id,
    created_at: root.created_at,
    updated_at: root.updated_at,
    resolved: false,
    anchor: null,
    ...(documentId ? {} : {}),
  } satisfies ThreadState;
}

function listItem(
  store: DemoStore,
  row: DemoDocMessage
): MessageListItem {
  const replies = repliesOf(store, row.id);
  return {
    ...toMessage(row),
    state: stateOf(store, toMessage(row), row.documentId),
    thread: {
      reply_count: replies.length,
      preview: replies.slice(-PREVIEW_REPLIES),
      latest_reply_at: replies.at(-1)?.created_at ?? null,
    },
  } as MessageListItem;
}

type Selection = {
  ids?: string[];
  anchored?: boolean | null;
  limit?: number | null;
  cursor?: string | null;
  direction?: 'older' | 'newer' | null;
  around?: string | null;
  include_deleted_threads?: boolean;
};

function readSelection(ctx: DemoCtx): Selection {
  try {
    return JSON.parse(ctx.query.get('selection') ?? '{}') as Selection;
  } catch {
    return {};
  }
}

function rootsOf(ctx: DemoCtx, documentId: string, selection: Selection) {
  const ids = selection.ids ? new Set(selection.ids) : undefined;
  return messages(ctx.store)
    .list(
      (row) =>
        row.documentId === documentId &&
        !row.thread_id &&
        (!ids || ids.has(row.id))
    )
    .filter((row) => {
      const state = threads(ctx.store).get(row.id);
      if (state?.deleted_at && !selection.include_deleted_threads) return false;
      if (row.deleted_at && !repliesOf(ctx.store, row.id).length) {
        return Boolean(selection.include_deleted_threads);
      }
      if (selection.anchored === true) return Boolean(state?.anchor);
      if (selection.anchored === false) return !state?.anchor;
      return true;
    })
    .sort((a, b) => byTime(b, a));
}

function page<T>(
  items: T[],
  selection: Selection
): { items: T[]; next_cursor?: string } {
  const limit = Math.min(100, Math.max(1, selection.limit ?? DEFAULT_LIMIT));
  const offset = selection.cursor ? Number(atob(selection.cursor)) || 0 : 0;
  const slice = items.slice(offset, offset + limit);
  const next = offset + limit < items.length ? btoa(String(offset + limit)) : undefined;
  return next ? { items: slice, next_cursor: next } : { items: slice };
}

function parentOf(documentId: string) {
  return { type: 'document', id: documentId } as Message['parent'];
}

/** A gateway `message_update` for a document's discussion. */
function pushEvent(
  documentId: string,
  actor: string,
  change: Record<string, unknown>,
  nonce?: string
): void {
  emitGateway({
    type: 'message_update',
    data: JSON.stringify({
      actor,
      parent: parentOf(documentId),
      ...(nonce ? { nonce } : {}),
      change,
    }),
  });
}

function mentionsIn(content: string) {
  const mentions: { entity_id: string; entity_type: string }[] = [];
  for (const match of content.matchAll(/"userId":"([^"]+)"/g)) {
    if (match[1]) mentions.push({ entity_id: match[1], entity_type: 'user' });
  }
  return mentions;
}

/** Inserts a message (root or reply) and announces it. */
export function postDocumentMessage(
  store: DemoStore,
  input: {
    documentId: string;
    senderId: string;
    content: string;
    id: string;
    threadId?: string | null;
    anchor?: ThreadState['anchor'];
    nonce?: string;
    attachments?: Message['attachments'];
    at?: string;
  }
): Message {
  const now = input.at ?? new Date().toISOString();
  const row: DemoDocMessage = {
    id: input.id,
    documentId: input.documentId,
    parent: parentOf(input.documentId),
    sender_id: input.senderId,
    content: input.content,
    mentions: mentionsIn(input.content),
    attachments: input.attachments ?? [],
    reactions: [],
    created_at: now,
    updated_at: now,
    kind: 'message',
    visibility: { type: 'public' } as Message['visibility'],
    ...(input.threadId ? { thread_id: input.threadId } : {}),
  };
  messages(store).upsert(row);
  if (input.threadId) {
    threads(store).update(input.threadId, { updated_at: now });
  } else {
    threads(store).upsert({
      id: row.id,
      documentId: input.documentId,
      root_id: row.id,
      user_id: input.senderId,
      created_at: now,
      updated_at: now,
      resolved: false,
      anchor: input.anchor ?? null,
      visibility: { type: 'public' } as ThreadState['visibility'],
    });
  }
  const message = toMessage(row);
  pushEvent(
    input.documentId,
    input.senderId,
    {
      type: 'posted',
      message,
      mentions: row.mentions,
      notification_policy: 'Default',
    },
    input.nonce
  );
  return message;
}

const REPLIES = {
  de: [
    'Danke für den Hinweis, ich schaue mir das bis morgen an.',
    'Guter Punkt – ich passe den Abschnitt entsprechend an.',
    'Einverstanden. Können wir das im Jour fixe kurz besprechen?',
    'Habe ich ergänzt, bitte noch einmal drüberschauen.',
  ],
  en: [
    'Thanks for flagging this, I will look at it by tomorrow.',
    'Good point – I will adjust the section accordingly.',
    'Agreed. Can we briefly discuss it in the jour fixe?',
    'Added it, please have another look.',
  ],
};

/** A colleague answers Lena's new comment: typing, then a reply. */
function scheduleColleagueReply(
  store: DemoStore,
  documentId: string,
  rootId: string,
  ownerId: string,
  viewer: string
): void {
  const colleague =
    ownerId !== viewer
      ? ownerId
      : (DEMO_PEOPLE.find(
          (person) => person.userId !== viewer && person.key === 'max'
        )?.userId ?? DEMO_PEOPLE[1]!.userId);
  const lines = REPLIES[store.locale];
  const text = lines[rootId.charCodeAt(rootId.length - 1) % lines.length]!;
  scheduleDemoEvent(2500, () => {
    pushEvent(documentId, colleague, {
      type: 'typing',
      active: true,
      thread_id: rootId,
      agent: null,
    });
  });
  scheduleDemoEvent(6500, () => {
    if (!threads(store).get(rootId) || threads(store).get(rootId)?.deleted_at) {
      return;
    }
    pushEvent(documentId, colleague, {
      type: 'typing',
      active: false,
      thread_id: rootId,
      agent: null,
    });
    postDocumentMessage(store, {
      documentId,
      senderId: colleague,
      content: text,
      id: crypto.randomUUID(),
      threadId: rootId,
    });
  });
}

docRoutes('dss', (r) => {
  r.get('/messages/document/:id', (ctx) => {
    const documentId = ctx.params.id ?? '';
    const selection = readSelection(ctx);
    const roots = rootsOf(ctx, documentId, selection);
    const result = page(roots, selection);
    return {
      items: result.items.map((row) => listItem(ctx.store, row)),
      ...(result.next_cursor ? { next_cursor: result.next_cursor } : {}),
    };
  });

  r.get('/messages/document/:id/timeline', (ctx) => {
    const documentId = ctx.params.id ?? '';
    const selection = readSelection(ctx);
    const roots = rootsOf(ctx, documentId, selection);
    if (selection.direction === 'newer' && selection.cursor) {
      return { entries: [] };
    }
    const result = page(roots, selection);
    return {
      entries: result.items.map((row) => ({
        type: 'message',
        message: listItem(ctx.store, row),
      })),
      ...(result.next_cursor ? { next_cursor: result.next_cursor } : {}),
    };
  });

  r.get('/messages/document/:id/items/:messageId', (ctx) => {
    const row = messages(ctx.store).get(ctx.params.messageId ?? '');
    if (!row || row.documentId !== ctx.params.id) {
      return status(404, { error: 'not found' });
    }
    return toMessage(row);
  });

  r.get('/messages/document/:id/threads/:rootId', (ctx) => {
    const root = messages(ctx.store).get(ctx.params.rootId ?? '');
    if (!root) return status(404, { error: 'not found' });
    return {
      root: toMessage(root),
      replies: repliesOf(ctx.store, root.id),
      state: stateOf(ctx.store, toMessage(root), root.documentId),
    };
  });

  r.post('/messages/document/:id', async (ctx) => {
    const documentId = ctx.params.id ?? '';
    const body = await ctx.json<{
      content?: string;
      id?: string;
      nonce?: string;
      thread_id?: string | null;
      anchor?: ThreadState['anchor'];
      attachments?: { entity_type: string; entity_id: string }[];
    }>();
    const id = body?.id ?? crypto.randomUUID();
    if (messages(ctx.store).get(id)) {
      return status(409, { error: 'duplicate message id' });
    }
    const now = ctx.now().toISOString();
    const viewer = viewerId(ctx);
    const message = postDocumentMessage(ctx.store, {
      documentId,
      senderId: viewer,
      content: body?.content ?? '',
      id,
      threadId: body?.thread_id ?? null,
      anchor: body?.anchor ?? null,
      nonce: body?.nonce,
      attachments: (body?.attachments ?? []).map((attachment) => ({
        id: crypto.randomUUID(),
        entity_type: attachment.entity_type,
        entity_id: attachment.entity_id,
        created_at: now,
      })),
      at: now,
    });
    if (!body?.thread_id) {
      const doc = findDocument(ctx, documentId);
      scheduleColleagueReply(
        ctx.store,
        documentId,
        id,
        doc?.ownerId ?? viewer,
        viewer
      );
    }
    return message;
  });

  r.patch('/messages/document/:id/items/:messageId', async (ctx) => {
    const row = messages(ctx.store).get(ctx.params.messageId ?? '');
    if (!row) return status(404, { error: 'not found' });
    const body = await ctx.json<{ content?: string; nonce?: string }>();
    const now = ctx.now().toISOString();
    const content = body?.content ?? row.content;
    const updated = messages(ctx.store).update(row.id, {
      content,
      mentions: mentionsIn(content),
      edited_at: now,
      updated_at: now,
    });
    if (!updated) return status(404, { error: 'not found' });
    const message = toMessage(updated);
    pushEvent(
      row.documentId,
      viewerId(ctx),
      {
        type: 'edited',
        message,
        mentions: message.mentions,
        notification_policy: 'Default',
        previous_attachments: [],
      },
      body?.nonce
    );
    return message;
  });

  r.delete('/messages/document/:id/items/:messageId', (ctx) => {
    const row = messages(ctx.store).get(ctx.params.messageId ?? '');
    if (!row) return status(404, { error: 'not found' });
    const now = ctx.now().toISOString();
    const updated = messages(ctx.store).update(row.id, {
      deleted_at: now,
      updated_at: now,
      content: '',
    });
    if (!row.thread_id && !repliesOf(ctx.store, row.id).length) {
      threads(ctx.store).update(row.id, { deleted_at: now, updated_at: now });
    }
    const message = toMessage(updated ?? row);
    pushEvent(
      row.documentId,
      viewerId(ctx),
      { type: 'message_deleted', message },
      ctx.query.get('nonce') ?? undefined
    );
    return message;
  });

  r.post('/messages/document/:id/items/:messageId/reactions', async (ctx) => {
    const row = messages(ctx.store).get(ctx.params.messageId ?? '');
    if (!row) return status(404, { error: 'not found' });
    const body = await ctx.json<{ emoji: string; add: boolean; nonce?: string }>();
    const viewer = viewerId(ctx);
    const reactions = row.reactions
      .map((reaction) =>
        reaction.emoji === body.emoji
          ? {
              ...reaction,
              users: body.add
                ? [...new Set([...reaction.users, viewer])]
                : reaction.users.filter((user) => user !== viewer),
            }
          : reaction
      )
      .filter((reaction) => reaction.users.length > 0);
    if (body.add && !reactions.some((reaction) => reaction.emoji === body.emoji)) {
      reactions.push({ emoji: body.emoji, users: [viewer] });
    }
    const updated = messages(ctx.store).update(row.id, { reactions });
    const message = toMessage(updated ?? row);
    pushEvent(
      row.documentId,
      viewer,
      { type: 'reaction_changed', added: body.add, emoji: body.emoji, message },
      body.nonce
    );
    return message;
  });

  r.delete('/messages/document/:id/items/:messageId/link_previews', (ctx) => {
    const row = messages(ctx.store).get(ctx.params.messageId ?? '');
    if (!row) return status(404, { error: 'not found' });
    return toMessage(row);
  });

  r.patch('/messages/document/:id/threads/:rootId', async (ctx) => {
    const rootId = ctx.params.rootId ?? '';
    const row = threads(ctx.store).get(rootId);
    if (!row) return status(404, { error: 'not found' });
    const body = await ctx.json<{
      resolved?: boolean;
      detach_anchor?: boolean;
      nonce?: string;
    }>();
    const updated = threads(ctx.store).update(rootId, {
      ...(body?.resolved !== undefined ? { resolved: body.resolved } : {}),
      ...(body?.detach_anchor ? { anchor: null } : {}),
      updated_at: ctx.now().toISOString(),
    });
    const state = toThreadState(updated ?? row);
    pushEvent(row.documentId, viewerId(ctx), { type: 'thread_updated', state }, body?.nonce);
    return state;
  });

  r.delete('/messages/document/:id/threads/:rootId', (ctx) => {
    const rootId = ctx.params.rootId ?? '';
    const row = threads(ctx.store).get(rootId);
    if (!row) return status(404, { error: 'not found' });
    const now = ctx.now().toISOString();
    const updated = threads(ctx.store).update(rootId, {
      deleted_at: now,
      updated_at: now,
    });
    const state = toThreadState(updated ?? row);
    pushEvent(row.documentId, viewerId(ctx), { type: 'thread_updated', state });
    return state;
  });

  r.post('/messages/document/:id/typing', () => ({}));

  r.get('/messages/document/:id/legacy/:number', () =>
    status(404, { error: 'not found' })
  );
});

/** For notifications and tests: who wrote a document comment. */
export function commentAuthorName(userId: string): string {
  return findDemoPerson(userId)?.name ?? userId;
}
