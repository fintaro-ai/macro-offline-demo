/**
 * The email domain's writes, shared by GraphQL and REST: read state, Done,
 * folders (Spam/Trash), drafts, sending through the journal (undo window,
 * scheduled sends), sender filters, blocks, reminders and inbound mail. Each
 * write tells open clients what changed, as the real backend does: a
 * `refresh_email` gateway frame, and a `new_email` notification for mail
 * that arrives.
 */
import { publish } from '../../graphql/pubsub';
import { getDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { DEMO_FAST, detach } from '../../runtime/timing';
import { emitGateway } from '../../runtime/ws/gateway';
import {
  deriveThread,
  type EmailContact,
  type EmailMessageRow,
  type EmailSendRow,
  type EmailThreadRow,
  emailTables,
  decodeBase64Url,
  htmlToText,
  isInbound,
  type EmailLinkRow,
  linkDisplayName,
  snippetOf,
  threadMessages,
  viewerLinks,
  primaryLink,
} from './model';

/** How long a send can be undone (the server's `undo_send_window`). */
export const UNDO_WINDOW_MS = DEMO_FAST ? 2_000 : 10_000;

export class EmailOpError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

// --- events ----------------------------------------------------------------------

/** `refresh_email` on the connection gateway (data is double-encoded). */
export function emitRefreshEmail(
  event: 'upsert_message' | 'update_labels' | 'delete_message' | 'link_removed' | 'focus_updated',
  linkId: string
): void {
  emitGateway({
    type: 'refresh_email',
    data: JSON.stringify({ event, link_id: linkId }),
  });
}

/** A live `new_email` notification, so lists and Home pick the thread up. */
export function publishNewEmail(
  thread: EmailThreadRow,
  message: EmailMessageRow,
  viewerEmail: string
): void {
  publish('notificationUpdates', {
    __typename: 'GraphqlNewNotification',
    notification: {
      __typename: 'GraphqlNotification',
      id: ids.uuid(`email-notification:${message.id}`),
      eventType: 'new_email',
      entityType: 'EMAIL_THREAD',
      targetEntityType: 'EMAIL_THREAD',
      entityId: thread.id,
      sent: true,
      state: 'UNSEEN',
      createdAt: message.internalDateTs ?? nowIso(),
      viewedAt: null,
      updatedAt: message.internalDateTs ?? nowIso(),
      senderId: null,
      metadata: {
        __typename: 'GraphqlNewEmailMetadata',
        sender: message.from?.name ?? message.from?.email ?? null,
        toEmail: viewerEmail,
        threadId: thread.id,
        subject: message.subject ?? '',
        snippet: message.snippet ?? '',
        senderPhotoUrl: message.from?.photoUrl ?? null,
      },
    },
  });
}

// --- lookups ------------------------------------------------------------------------

export function requireThread(store: DemoStore, threadId: string): EmailThreadRow {
  const thread = emailTables(store).threads.get(threadId);
  if (!thread) throw new EmailOpError('NOT_FOUND', 'Thread not found');
  return thread;
}

function touchThread(store: DemoStore, threadId: string, patch: Partial<EmailThreadRow> = {}) {
  emailTables(store).threads.update(threadId, { ...patch, updatedAt: nowIso() });
}

function updateMessages(
  store: DemoStore,
  threadId: string,
  pick: (message: EmailMessageRow) => boolean,
  patch: (message: EmailMessageRow) => Partial<EmailMessageRow>
): number {
  let changed = 0;
  for (const message of threadMessages(store, threadId).filter(pick)) {
    emailTables(store).messages.update(message.id, (row) => ({
      ...patch(row),
      updatedAt: nowIso(),
    }));
    changed += 1;
  }
  return changed;
}

// --- read state, Done, folders ------------------------------------------------------------

export function markThreadRead(store: DemoStore, threadId: string, read: boolean): EmailThreadRow {
  const thread = requireThread(store, threadId);
  if (read) {
    updateMessages(store, threadId, (m) => isInbound(m) && !m.isRead, () => ({ isRead: true }));
    emailTables(store).threads.update(threadId, { viewedAt: nowIso() });
  } else {
    const latest = threadMessages(store, threadId).filter(isInbound).at(-1);
    if (latest) emailTables(store).messages.update(latest.id, { isRead: false });
  }
  return emailTables(store).threads.get(thread.id) ?? thread;
}

export function setThreadStarred(store: DemoStore, threadId: string, starred: boolean) {
  requireThread(store, threadId);
  const latest = threadMessages(store, threadId).filter((m) => !m.isDraft).at(-1);
  if (starred && latest) {
    emailTables(store).messages.update(latest.id, { isStarred: true });
  } else if (!starred) {
    updateMessages(store, threadId, (m) => m.isStarred, () => ({ isStarred: false }));
  }
}

/** Done (archive) or back to the inbox; only mail that was received can return. */
export function setThreadArchived(
  store: DemoStore,
  threadId: string,
  archived: boolean
): { thread: EmailThreadRow; failed: boolean } {
  const thread = requireThread(store, threadId);
  if (!archived && !deriveThread(store, thread).hasReceivedMail) {
    return { thread, failed: true };
  }
  emailTables(store).threads.update(threadId, { inboxVisible: !archived });
  if (!archived) {
    // Back in the inbox: a pending reminder is no longer needed.
    const reminder = emailTables(store).reminders.get(threadId);
    if (reminder && !reminder.returnedAt) emailTables(store).reminders.remove(threadId);
  }
  return { thread: emailTables(store).threads.get(threadId) ?? thread, failed: false };
}

/** Moves every message of the thread in or out of Spam or Trash. */
export function setThreadFolder(
  store: DemoStore,
  threadId: string,
  folder: 'TRASHED' | 'JUNK',
  value: boolean
): EmailThreadRow {
  const thread = requireThread(store, threadId);
  if (folder === 'TRASHED') {
    updateMessages(store, threadId, () => true, () => ({ inTrash: value }));
  } else {
    updateMessages(store, threadId, () => true, () => ({ inJunk: value }));
  }
  if (!value) {
    // Restored mail with received messages goes back to the inbox.
    const facts = deriveThread(store, emailTables(store).threads.get(threadId) ?? thread);
    if (facts.hasReceivedMail) emailTables(store).threads.update(threadId, { inboxVisible: true });
  }
  touchThread(store, threadId);
  emitRefreshEmail(value ? 'delete_message' : 'upsert_message', thread.linkId);
  return emailTables(store).threads.get(threadId) ?? thread;
}

export function setThreadLabel(
  store: DemoStore,
  threadId: string,
  labelId: string,
  value: boolean
): EmailThreadRow {
  const thread = requireThread(store, threadId);
  const label = emailTables(store).labels.get(labelId);
  if (!label) throw new EmailOpError('NOT_FOUND', 'Label not found');
  updateMessages(
    store,
    threadId,
    (m) => !m.isDraft,
    (m) => ({
      labelIds: value
        ? [...new Set([...m.labelIds, label.providerLabelId])]
        : m.labelIds.filter((id) => id !== label.providerLabelId),
    })
  );
  emitRefreshEmail('update_labels', thread.linkId);
  return emailTables(store).threads.get(threadId) ?? thread;
}

// --- drafts ---------------------------------------------------------------------------

export type DraftContactInput = { email: string; name?: string | null; photoUrl?: string | null };

export type SaveDraftInput = {
  draftGeneration?: number | null;
  senderEmail?: string | null;
  draftId: string;
  linkId?: string | null;
  replyingToId?: string | null;
  threadDbId?: string | null;
  subject: string;
  to?: DraftContactInput[] | null;
  cc?: DraftContactInput[] | null;
  bcc?: DraftContactInput[] | null;
  bodyText?: string | null;
  bodyHtml?: string | null;
  bodyMacro?: string | null;
  sendTime?: string | null;
};

function contact(input: DraftContactInput): EmailContact {
  return { email: input.email, name: input.name ?? null, photoUrl: input.photoUrl ?? null };
}

export function resolveSendingLink(
  store: DemoStore,
  viewerId: string,
  linkId: string | null | undefined
): EmailLinkRow {
  const links = viewerLinks(store, viewerId);
  const link = linkId ? links.find((candidate) => candidate.id === linkId) : primaryLink(store, viewerId);
  if (!link) throw new EmailOpError('INBOX_NOT_FOUND', 'No inbox to send from');
  return link;
}

/** Creates or updates a draft (and a new thread for a fresh message). */
export function saveDraft(
  store: DemoStore,
  viewerId: string,
  input: SaveDraftInput
): { draft: EmailMessageRow; thread: EmailThreadRow } {
  const tables = emailTables(store);
  const existing = tables.messages.get(input.draftId);
  if (existing && !existing.isDraft) {
    throw new EmailOpError('DRAFT_ALREADY_SENT', 'This draft has already been sent');
  }
  const link = resolveSendingLink(store, viewerId, input.linkId ?? existing?.linkId);
  const now = nowIso();

  let thread =
    (input.threadDbId ? tables.threads.get(input.threadDbId) : undefined) ??
    (existing ? tables.threads.get(existing.threadId) : undefined);
  if (!thread && input.replyingToId) {
    const replied = tables.messages.get(input.replyingToId);
    thread = replied ? tables.threads.get(replied.threadId) : undefined;
  }
  if (!thread) {
    const threadId = input.threadDbId ?? ids.fresh();
    thread = tables.threads.insert({
      id: threadId,
      linkId: link.id,
      ownerId: link.macro_id,
      providerId: `thr-${threadId.slice(0, 13)}`,
      projectId: null,
      inboxVisible: false,
      reminderReturnedAt: null,
      viewedAt: now,
      favorited: false,
      focus: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  const html = decodeBase64Url(input.bodyHtml);
  const text = input.bodyText ?? (html ? htmlToText(html) : null);
  const senderEmail = input.senderEmail ?? link.email_address;
  const draft: EmailMessageRow = {
    id: input.draftId,
    threadId: thread.id,
    linkId: link.id,
    providerId: existing?.providerId ?? null,
    subject: input.subject,
    snippet: snippetOf(text),
    from: { email: senderEmail, name: linkDisplayName(link), photoUrl: null },
    to: (input.to ?? []).map(contact),
    cc: (input.cc ?? []).map(contact),
    bcc: (input.bcc ?? []).map(contact),
    internalDateTs: null,
    sentAt: null,
    isRead: true,
    isStarred: existing?.isStarred ?? false,
    isSent: false,
    isDraft: true,
    draftGeneration: Math.max(existing?.draftGeneration ?? 0, input.draftGeneration ?? 0) + 1,
    providerIsPrimary: true,
    inJunk: false,
    inTrash: false,
    labelIds: ['DRAFT'],
    bodyHtml: html,
    bodyText: text,
    bodyReplyless: html,
    bodyMacro: input.bodyMacro ?? null,
    attachments: existing?.attachments ?? [],
    attachmentsDraft: existing?.attachmentsDraft ?? [],
    attachmentsForwarded: existing?.attachmentsForwarded ?? [],
    calendarInvitations: [],
    scheduledSendTime: input.sendTime ?? existing?.scheduledSendTime ?? null,
    scheduledSendStatus: (input.sendTime ?? existing?.scheduledSendTime) ? 'PENDING' : null,
    replyingToId: input.replyingToId ?? existing?.replyingToId ?? null,
    macroDraft: true,
    readReceipt: null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  tables.messages.upsert(draft);
  touchThread(store, thread.id);
  return { draft, thread: tables.threads.get(thread.id) ?? thread };
}

export function deleteDraft(
  store: DemoStore,
  draftId: string
): { deleted: boolean; threadDeleted: boolean; thread: EmailThreadRow | null; threadId: string | null } {
  const tables = emailTables(store);
  const draft = tables.messages.get(draftId);
  if (!draft) return { deleted: false, threadDeleted: false, thread: null, threadId: null };
  if (!draft.isDraft) throw new EmailOpError('DRAFT_ALREADY_SENT', 'This draft has already been sent');
  tables.messages.remove(draftId);
  for (const upload of tables.uploads.list((row) => row.draftId === draftId)) {
    tables.uploads.remove(upload.id);
  }
  const rest = threadMessages(store, draft.threadId);
  if (rest.length === 0) {
    tables.threads.remove(draft.threadId);
    tables.reminders.remove(draft.threadId);
    return { deleted: true, threadDeleted: true, thread: null, threadId: draft.threadId };
  }
  touchThread(store, draft.threadId);
  return {
    deleted: true,
    threadDeleted: false,
    thread: tables.threads.get(draft.threadId) ?? null,
    threadId: draft.threadId,
  };
}

// --- sending --------------------------------------------------------------------------------

export type SendInput = {
  attempt: { attemptId: string; linkId: string };
  message: SaveDraftInput;
  attachmentIds?: string[] | null;
  forwardedAttachmentIds?: string[] | null;
  includeSignature?: boolean | null;
  signatureHtml?: string | null;
  restoreBodyHtml?: string | null;
  restoreBodyText?: string | null;
  restoreBodyMacro?: string | null;
};

const TIMERS = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleFinalize(attemptId: string, sendTime: string): void {
  if (TIMERS.has(attemptId)) return;
  const wait = Math.max(0, Date.parse(sendTime) - Date.now()) + 50;
  // Scheduled sends far ahead are finished when the demo next looks.
  if (wait > 6 * 3_600_000) return;
  TIMERS.set(
    attemptId,
    setTimeout(() => {
      TIMERS.delete(attemptId);
      detach(runDueWork(getDemoStore()), 'email send');
    }, wait)
  );
}

export function submitSend(
  store: DemoStore,
  viewerId: string,
  input: SendInput
): EmailSendRow {
  const tables = emailTables(store);
  const known = tables.sends.get(input.attempt.attemptId);
  if (known) return known;

  const link = resolveSendingLink(
    store,
    viewerId,
    input.attempt.linkId || input.message.linkId || null
  );
  let html = decodeBase64Url(input.message.bodyHtml);
  const signature = input.includeSignature ? (input.signatureHtml ?? link.settings?.signature ?? null) : null;
  if (signature && html && !html.includes(signature)) {
    html = `${html}<br><br>${signature}`;
  }
  const { draft, thread } = saveDraft(store, viewerId, {
    ...input.message,
    linkId: link.id,
    bodyHtml: html ? encodeBase64Url(html) : input.message.bodyHtml,
  });

  // Only the attachments this send names go out.
  const attachmentIds = new Set(input.attachmentIds ?? []);
  const forwardedIds = new Set(input.forwardedAttachmentIds ?? []);
  tables.messages.update(draft.id, (row) => ({
    attachmentsDraft: row.attachmentsDraft.filter((a) => attachmentIds.size === 0 || attachmentIds.has(a.id)),
    attachmentsForwarded: row.attachmentsForwarded.filter(
      (a) => forwardedIds.size === 0 || forwardedIds.has(a.attachmentId)
    ),
  }));

  const scheduled = input.message.sendTime ? Date.parse(input.message.sendTime) : Number.NaN;
  const sendTime = new Date(
    Number.isFinite(scheduled) && scheduled > Date.now() ? scheduled : Date.now() + UNDO_WINDOW_MS
  ).toISOString();
  tables.messages.update(draft.id, { scheduledSendTime: sendTime, scheduledSendStatus: 'PENDING' });

  const now = nowIso();
  const send: EmailSendRow = {
    id: input.attempt.attemptId,
    linkId: link.id,
    messageId: draft.id,
    threadId: thread.id,
    status: 'ACCEPTED',
    sendTime,
    createdAt: now,
    updatedAt: now,
    restoreBodyHtml: decodeBase64Url(input.restoreBodyHtml) ?? html,
    restoreBodyText: input.restoreBodyText ?? draft.bodyText,
    restoreBodyMacro: input.restoreBodyMacro ?? draft.bodyMacro,
  };
  tables.sends.insert(send);
  scheduleFinalize(send.id, sendTime);
  return send;
}

export function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function cancelSend(store: DemoStore, attemptId: string): EmailSendRow {
  const tables = emailTables(store);
  const send = tables.sends.get(attemptId);
  if (!send) throw new EmailOpError('NOT_FOUND', 'Unknown send attempt');
  runDueWorkSync(store);
  const current = tables.sends.get(attemptId) ?? send;
  if (current.status !== 'ACCEPTED') return current;

  const message = tables.messages.get(current.messageId);
  if (message?.isDraft) {
    tables.messages.update(message.id, (row) => ({
      scheduledSendTime: null,
      scheduledSendStatus: null,
      bodyHtml: current.restoreBodyHtml ?? row.bodyHtml,
      bodyReplyless: current.restoreBodyHtml ?? row.bodyReplyless,
      bodyText: current.restoreBodyText ?? row.bodyText,
      bodyMacro: current.restoreBodyMacro ?? row.bodyMacro,
      draftGeneration: row.draftGeneration + 1,
      updatedAt: nowIso(),
    }));
  }
  const timer = TIMERS.get(attemptId);
  if (timer) clearTimeout(timer);
  TIMERS.delete(attemptId);
  return tables.sends.update(attemptId, { status: 'CANCELLED', updatedAt: nowIso() }) ?? current;
}

/** Turns the draft into sent mail (the provider accepted it). */
function finalizeSend(store: DemoStore, send: EmailSendRow): void {
  const tables = emailTables(store);
  const message = tables.messages.get(send.messageId);
  const at = send.sendTime && Date.parse(send.sendTime) <= Date.now() ? send.sendTime : nowIso();
  if (message?.isDraft) {
    const uploads = new Map(tables.uploads.list().map((upload) => [upload.id, upload]));
    tables.messages.update(message.id, (row) => ({
      isDraft: false,
      isSent: true,
      macroDraft: false,
      internalDateTs: at,
      sentAt: at,
      scheduledSendTime: null,
      scheduledSendStatus: null,
      labelIds: ['SENT'],
      providerId: row.providerId ?? `msg-${row.id.slice(0, 13)}`,
      attachments: [
        ...row.attachments,
        ...row.attachmentsDraft.map((attachment) => ({
          id: attachment.id,
          providerId: `att-${attachment.id.slice(0, 8)}`,
          filename: attachment.fileName,
          mimeType: attachment.contentType,
          sizeBytes: attachment.size,
          contentId: null,
          dataUrl: uploads.get(attachment.id)?.dataUrl ?? attachment.dataUrl,
          asset: null,
          createdAt: at,
        })),
        ...row.attachmentsForwarded.map((attachment) => {
          const source = tables.messages
            .list()
            .flatMap((candidate) => candidate.attachments)
            .find((candidate) => candidate.id === attachment.sourceAttachmentId);
          return {
            id: attachment.attachmentId,
            providerId: `att-${attachment.attachmentId.slice(0, 8)}`,
            filename: attachment.filename ?? source?.filename ?? 'attachment',
            mimeType: attachment.mimeType ?? source?.mimeType ?? 'application/octet-stream',
            sizeBytes: attachment.sizeBytes ?? source?.sizeBytes ?? 0,
            contentId: null,
            dataUrl: source?.dataUrl ?? null,
            asset: source?.asset ?? null,
            createdAt: at,
          };
        }),
      ],
      attachmentsDraft: [],
      attachmentsForwarded: [],
      readReceipt: { openCount: 0, firstOpenedAt: null, lastOpenedAt: null },
      updatedAt: at,
    }));
    touchThread(store, send.threadId);
  }
  tables.sends.update(send.id, { status: 'SENT', updatedAt: nowIso() });
  emitRefreshEmail('upsert_message', send.linkId);
  answerSentMail(store, send);
}

/** Lets the scripted answer to a mail that just went out run on its own. */
export function answerSentMail(store: DemoStore, send: EmailSendRow): void {
  detach(scriptReplyAfterSend(store, send), 'email scripted reply');
}

/** Hook for scripted replies (set by `scripted.ts`). */
let replyScript: (store: DemoStore, send: EmailSendRow) => Promise<void> = async () => undefined;

export function setReplyScript(script: typeof replyScript): void {
  replyScript = script;
}

async function scriptReplyAfterSend(store: DemoStore, send: EmailSendRow): Promise<void> {
  await replyScript(store, send);
}

/** Due sends, scheduled drafts and reminders, done now. */
export function runDueWorkSync(store: DemoStore): void {
  const tables = emailTables(store);
  const now = Date.now();
  for (const send of tables.sends.list((row) => row.status === 'ACCEPTED' || row.status === 'SENDING')) {
    if (send.sendTime && Date.parse(send.sendTime) <= now) finalizeSend(store, send);
    else if (send.sendTime) scheduleFinalize(send.id, send.sendTime);
  }
  // Seeded scheduled drafts (Send later) that came due.
  for (const message of tables.messages.list(
    (row) => row.isDraft && row.scheduledSendStatus === 'PENDING' && Boolean(row.scheduledSendTime)
  )) {
    if (Date.parse(message.scheduledSendTime ?? '') > now) continue;
    if (tables.sends.list((row) => row.messageId === message.id && row.status !== 'CANCELLED').length) continue;
    const send: EmailSendRow = {
      id: ids.fresh(),
      linkId: message.linkId,
      messageId: message.id,
      threadId: message.threadId,
      status: 'ACCEPTED',
      sendTime: message.scheduledSendTime,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      restoreBodyHtml: message.bodyHtml,
      restoreBodyText: message.bodyText,
      restoreBodyMacro: message.bodyMacro,
    };
    tables.sends.insert(send);
    finalizeSend(store, send);
  }
  // Reminders that came due bring their thread back.
  for (const reminder of tables.reminders.list((row) => !row.returnedAt)) {
    if (Date.parse(reminder.remindAt) > now) continue;
    const at = nowIso();
    tables.reminders.update(reminder.id, { returnedAt: at, updatedAt: at });
    const thread = tables.threads.get(reminder.threadId);
    if (thread) {
      tables.threads.update(thread.id, { inboxVisible: true, reminderReturnedAt: at });
      emitRefreshEmail('upsert_message', thread.linkId);
    }
  }
}

export async function runDueWork(store: DemoStore): Promise<void> {
  await store.ready;
  runDueWorkSync(store);
}

// --- inbound mail ------------------------------------------------------------------------------

export type InboundInput = {
  threadId: string;
  from: EmailContact;
  to: EmailContact[];
  cc?: EmailContact[];
  subject: string;
  html: string;
  replyingToId?: string | null;
  providerIsPrimary?: boolean;
};

/** Delivers a message to an existing thread (a customer replies). */
export function deliverInbound(store: DemoStore, input: InboundInput): EmailMessageRow | undefined {
  const tables = emailTables(store);
  const thread = tables.threads.get(input.threadId);
  if (!thread) return undefined;
  const at = nowIso();
  const text = htmlToText(input.html);
  const message: EmailMessageRow = {
    id: ids.fresh(),
    threadId: thread.id,
    linkId: thread.linkId,
    providerId: `msg-${ids.fresh().slice(0, 13)}`,
    subject: input.subject,
    snippet: snippetOf(text),
    from: input.from,
    to: input.to,
    cc: input.cc ?? [],
    bcc: [],
    internalDateTs: at,
    sentAt: null,
    isRead: false,
    isStarred: false,
    isSent: false,
    isDraft: false,
    draftGeneration: 0,
    providerIsPrimary: input.providerIsPrimary ?? true,
    inJunk: false,
    inTrash: false,
    labelIds: ['INBOX', 'CATEGORY_PERSONAL'],
    bodyHtml: input.html,
    bodyText: text,
    bodyReplyless: input.html,
    bodyMacro: null,
    attachments: [],
    attachmentsDraft: [],
    attachmentsForwarded: [],
    calendarInvitations: [],
    scheduledSendTime: null,
    scheduledSendStatus: null,
    replyingToId: input.replyingToId ?? null,
    macroDraft: false,
    readReceipt: null,
    createdAt: at,
    updatedAt: at,
  };
  tables.messages.insert(message);
  tables.threads.update(thread.id, { inboxVisible: true, updatedAt: at });
  const viewerEmail = input.to[0]?.email ?? '';
  emitRefreshEmail('upsert_message', thread.linkId);
  publishNewEmail(thread, message, viewerEmail);
  return message;
}
