import { sanitizeEmailHtml } from '@macro-inc/email-renderer';
import type {
  SaveEmailDraftInput,
  DeleteEmailDraftInput,
  SaveEmailDraftContactInput,
} from '@service-storage/graphql/generated/graphql';
import { GraphQLError } from 'graphql';
import { registerResolvers, type DemoGraphqlContext } from '../../graphql/resolvers';
import { ids } from '../../store/ids';
import {
  decodeBase64Url,
  emailTables,
  escapeHtml,
  htmlToText,
  primaryLink,
  snippetOf,
  type EmailMessageRow,
  type EmailThreadRow,
} from './model';
import { graphqlMessage } from './projection';
import { findThread } from './threads';

function refuse(code: string, message: string): never {
  throw new GraphQLError(message, { extensions: { code } });
}

function contacts(input: SaveEmailDraftContactInput[] | null | undefined) {
  return (input ?? []).map((p) => ({
    email: p.email,
    name: p.name ?? null,
    photoUrl: p.photoUrl ?? null,
  }));
}

function editable(row: EmailMessageRow, generation: number | null | undefined) {
  if (!row.isDraft) refuse('DRAFT_ALREADY_SENT', 'This message is no longer a draft');
  if (row.scheduledSendStatus)
    refuse('INVALID', 'Cancel the scheduled delivery before editing');
  if (row.draftGeneration !== (generation ?? 0))
    refuse('DRAFT_VERSION_CONFLICT', 'The draft changed');
}

export function saveDraft(ctx: DemoGraphqlContext, input: SaveEmailDraftInput) {
  const db = emailTables(ctx.store);
  const id = String(input.draftId);
  const old = db.messages.get(id);
  const link =
    input.linkId != null
      ? db.links.get(String(input.linkId))
      : old
        ? db.links.get(old.linkId)
        : primaryLink(ctx.store, ctx.viewerId);
  if (!link || link.macro_id !== ctx.viewerId || (old && old.linkId !== link.id))
    refuse('FORBIDDEN', 'Mailbox unavailable');
  if (old) editable(old, input.draftGeneration);
  if (
    input.senderEmail &&
    input.senderEmail.toLowerCase() !== link.email_address.toLowerCase()
  )
    refuse('INVALID', 'Sender is not configured for this synthetic inbox');
  const reply =
    input.replyingToId == null ? null : db.messages.get(String(input.replyingToId));
  if (input.replyingToId != null && (!reply || reply.isDraft || reply.linkId !== link.id))
    refuse('INVALID', 'Reply target unavailable');
  const threadId =
    old?.threadId ??
    reply?.threadId ??
    (input.threadDbId == null
      ? ids.uuid('email-compose:' + link.id + ':' + id)
      : String(input.threadDbId));
  const thread = db.threads.get(threadId);
  if (thread && thread.linkId !== link.id) refuse('FORBIDDEN', 'Thread unavailable');
  const now = ctx.now.toISOString();
  const decoded = decodeBase64Url(input.bodyHtml);
  const html =
    decoded == null ? escapeHtml(input.bodyText ?? '') : sanitizeEmailHtml(decoded);
  const plain = input.bodyText ?? htmlToText(html);
  const row: EmailMessageRow = {
    id,
    threadId,
    linkId: link.id,
    providerId: old?.providerId ?? null,
    subject: input.subject,
    snippet: snippetOf(plain),
    from: { email: link.email_address, name: null, photoUrl: null },
    to: contacts(input.to),
    cc: contacts(input.cc),
    bcc: contacts(input.bcc),
    internalDateTs: null,
    sentAt: null,
    isRead: true,
    isStarred: old?.isStarred ?? false,
    isSent: false,
    isDraft: true,
    draftGeneration: old?.draftGeneration ?? 0,
    providerIsPrimary: true,
    inJunk: false,
    inTrash: false,
    labelIds: ['DRAFT'],
    bodyHtml: html,
    bodyReplyless: html,
    bodyText: plain,
    bodyMacro: input.bodyMacro ?? null,
    attachments: old?.attachments ?? [],
    attachmentsDraft: old?.attachmentsDraft ?? [],
    attachmentsForwarded: old?.attachmentsForwarded ?? [],
    calendarInvitations: [],
    scheduledSendTime: null,
    scheduledSendStatus: null,
    replyingToId: reply?.id ?? null,
    macroDraft: true,
    readReceipt: null,
    createdAt: old?.createdAt ?? now,
    updatedAt: now,
  };
  const newThread: EmailThreadRow = thread
    ? { ...thread, updatedAt: now }
    : {
        id: threadId,
        linkId: link.id,
        ownerId: ctx.viewerId,
        providerId: null,
        projectId: null,
        inboxVisible: false,
        reminderReturnedAt: null,
        viewedAt: null,
        favorited: false,
        focus: null,
        createdAt: now,
        updatedAt: now,
      };
  db.threads.upsert(newThread);
  db.messages.upsert(row);
  return {
    draftId: id,
    draft: graphqlMessage(ctx.store, row),
    thread: findThread(ctx, threadId),
  };
}

function deleteDraft(ctx: DemoGraphqlContext, input: DeleteEmailDraftInput) {
  const db = emailTables(ctx.store),
    draftId = String(input.draftId);
  const msg = db.messages.get(draftId);
  if (!msg || db.links.get(msg.linkId)?.macro_id !== ctx.viewerId)
    return {
      draftId,
      deleted: false,
      threadDeleted: false,
      threadId: null,
      thread: null,
    };
  editable(msg, input.draftGeneration);
  db.messages.remove(draftId);
  const threadDeleted = !db.messages.count((m) => m.threadId === msg.threadId);
  if (threadDeleted) db.threads.remove(msg.threadId);
  return {
    draftId,
    deleted: true,
    threadDeleted,
    threadId: msg.threadId,
    thread: findThread(ctx, msg.threadId),
  };
}

function ownerThread(ctx: DemoGraphqlContext, id: unknown) {
  const db = emailTables(ctx.store);
  const row = db.threads.get(String(id));
  if (!row || db.links.get(row.linkId)?.macro_id !== ctx.viewerId)
    refuse('FORBIDDEN', 'Thread unavailable');
  return row;
}

function readState(ctx: DemoGraphqlContext, id: unknown, read: boolean) {
  const thread = ownerThread(ctx, id),
    db = emailTables(ctx.store);
  const inbound = db.messages.list(
    (m) => m.threadId === thread.id && !m.isDraft && !m.isSent && !m.inJunk && !m.inTrash
  );
  for (const m of inbound)
    if (m.isRead !== read) db.messages.update(m.id, { isRead: read });
  db.threads.update(thread.id, { viewedAt: ctx.now.toISOString() });
  return findThread(ctx, thread.id);
}

function archived(ctx: DemoGraphqlContext, id: unknown, value: boolean) {
  const row = ownerThread(ctx, id);
  emailTables(ctx.store).threads.update(row.id, { inboxVisible: !value });
  return findThread(ctx, row.id);
}

registerResolvers(
  {
    Mutation: {
      saveEmailDraft: (_, a, ctx) => saveDraft(ctx, a.input as SaveEmailDraftInput),
      deleteEmailDraft: (_, a, ctx) => deleteDraft(ctx, a.input as DeleteEmailDraftInput),
      markEmailThreadSeen: (_, a, ctx) =>
        readState(ctx, (a.input as { threadId: string }).threadId, true),
      markEmailThreadUnread: (_, a, ctx) =>
        readState(ctx, (a.input as { threadId: string }).threadId, false),
      setEmailThreadArchived: (_, a, ctx) => {
        const i = a.input as { threadId: string; archived: boolean };
        return archived(ctx, i.threadId, i.archived);
      },
      setEmailThreadsArchived: (_, a, ctx) => {
        const i = a.input as { threadIds: string[]; archived: boolean };
        const failedThreadIds: string[] = [];
        const threads = i.threadIds.flatMap((id) => {
          const thread = findThread(ctx, id);
          if (thread && !thread.__shared) return [archived(ctx, id, i.archived)];
          failedThreadIds.push(id);
          return [];
        });
        return { threads, failedThreadIds };
      },
      setEmailThreadFolderStates: (_, a, ctx) => {
        const i = a.input as {
          threadIds: string[];
          field: 'JUNK' | 'TRASHED';
          value: boolean;
        };
        const db = emailTables(ctx.store);
        return i.threadIds.map((threadId) => {
          const current = findThread(ctx, threadId);
          if (!current || current.__shared)
            return { threadId, error: 'Thread unavailable', effect: null };
          const patch = i.field === 'JUNK' ? { inJunk: i.value } : { inTrash: i.value };
          for (const m of db.messages.list((m) => m.threadId === threadId))
            db.messages.update(m.id, patch);
          return { threadId, error: null, effect: findThread(ctx, threadId) };
        });
      },
    },
  },
  'email'
);
