/**
 * The email service's REST surface (`/email/email/…`): inboxes, labels,
 * thread pages, folder and label state, drafts and their attachments
 * (uploads land in the demo store), scheduled sends, attachment downloads,
 * sender filters and blocks, settings and signatures.
 */
import { emailDocument } from '../../assets/email/documents';
import { EMAIL_IMAGES } from '../../assets/email/images';
import { DEMO_ORIGIN } from '../../mode';
import { bytes, json, noContent, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { DEMO_DOMAIN, DEMO_TEAM, demoTeamLine } from '../../seed/world';
import { currentUser } from '../auth/model';
import { invitationResolutions } from './invitations';
import {
  dataUrlBytes,
  deriveThread,
  type EmailAttachmentRow,
  type EmailLinkRow,
  type EmailMessageRow,
  emailTables,
  linkFromHeaders,
  restLink,
  threadAccess,
  threadMessages,
  toBase64,
  viewerLinks,
} from './model';
import {
  deleteDraft,
  EmailOpError,
  emitRefreshEmail,
  markThreadRead,
  nowIso,
  runDueWorkSync,
  saveDraft,
  setThreadArchived,
  setThreadFolder,
  setThreadLabel,
  setThreadStarred,
  submitSend,
} from './ops';
import { restMessage, restPlainMessage, restThread } from './projection';

const OWNER = 'email';

function viewerId(ctx: DemoCtx): string | undefined {
  return currentUser(ctx)?.id;
}

function unauthorized() {
  return status(401, { error: 'unauthorized' });
}

function failure(error: unknown) {
  if (error instanceof EmailOpError) {
    const code = error.code === 'NOT_FOUND' || error.code === 'INBOX_NOT_FOUND' ? 404 : 400;
    return status(code, { code: error.code, message: error.message });
  }
  throw error;
}

function visibleThread(ctx: DemoCtx, threadId: string) {
  const viewer = viewerId(ctx);
  if (!viewer) return undefined;
  const thread = emailTables(ctx.store).threads.get(threadId);
  if (!thread) return undefined;
  const access = threadAccess(ctx.store, viewer, thread);
  return access ? { thread, access } : undefined;
}

/** The bytes of an attachment: uploads keep a data URL, seeded files are written now. */
export function attachmentBytes(
  ctx: Pick<DemoCtx, 'locale'>,
  attachment: Pick<EmailAttachmentRow, 'dataUrl' | 'asset' | 'mimeType' | 'filename'>
): { bytes: Uint8Array; mimeType: string } | undefined {
  if (attachment.dataUrl) {
    return { bytes: dataUrlBytes(attachment.dataUrl), mimeType: attachment.mimeType };
  }
  const asset = attachment.asset ?? '';
  const [kind, ...rest] = asset.split(':');
  const key = rest.join(':');
  if (kind === 'pdf') {
    const doc = emailDocument(key, ctx.locale);
    return doc ? { bytes: doc.bytes, mimeType: 'application/pdf' } : undefined;
  }
  if (kind === 'png') {
    const image = EMAIL_IMAGES[key];
    return image
      ? { bytes: dataUrlBytes(`data:image/png;base64,${image}`), mimeType: 'image/png' }
      : undefined;
  }
  if (kind === 'ics') {
    return { bytes: new TextEncoder().encode(icsPlaceholder(attachment.filename)), mimeType: 'text/calendar' };
  }
  // Other seeded files (spreadsheets, CSV): a readable stand-in.
  return {
    bytes: new TextEncoder().encode(
      attachment.mimeType === 'text/csv'
        ? 'Firma;Ansprechpartner;Ort;Interesse\nPölzl Haustechnik GmbH;Gerhard Pölzl;Graz;Einsatzplanung\nNordlicht Energie GmbH;Jan Petersen;Hamburg;Wartung Windparks\n'
        : `${attachment.filename}\n`
    ),
    mimeType: attachment.mimeType,
  };
}

function icsPlaceholder(name: string): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${DEMO_TEAM.shortName}//Demo//DE`,
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${name}@${DEMO_DOMAIN}`,
    `SUMMARY:${DEMO_TEAM.shortName}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

function findAttachment(
  ctx: DemoCtx,
  attachmentId: string
): { attachment: EmailAttachmentRow; message: EmailMessageRow } | undefined {
  for (const message of emailTables(ctx.store).messages.list()) {
    const attachment = message.attachments.find((candidate) => candidate.id === attachmentId);
    if (attachment) return { attachment, message };
  }
  return undefined;
}

function eml(message: EmailMessageRow): string {
  const address = (contact: { email: string; name: string | null }) =>
    contact.name ? `"${contact.name}" <${contact.email}>` : contact.email;
  return [
    `From: ${message.from ? address(message.from) : ''}`,
    `To: ${message.to.map(address).join(', ')}`,
    message.cc.length ? `Cc: ${message.cc.map(address).join(', ')}` : '',
    `Subject: ${message.subject ?? ''}`,
    `Date: ${new Date(message.internalDateTs ?? message.updatedAt).toUTCString()}`,
    `Message-ID: <${message.id}@${DEMO_DOMAIN}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    '',
    message.bodyHtml ?? message.bodyText ?? '',
  ]
    .filter((line, index) => line !== '' || index > 6)
    .join('\r\n');
}

function requireLink(ctx: DemoCtx): EmailLinkRow | undefined {
  const viewer = viewerId(ctx);
  if (!viewer) return undefined;
  return linkFromHeaders(ctx.store, viewer, ctx.headers);
}

defineRoutes(
  'email',
  (r) => {
    // --- inboxes -----------------------------------------------------------------
    r.get('/email/links', (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      runDueWorkSync(ctx.store);
      return { links: viewerLinks(ctx.store, viewer).map(restLink) };
    });

    r.post('/email/links/health-check', () => ({}));

    r.get('/email/links/suggestion', (ctx) => {
      const user = currentUser(ctx);
      return { email: user?.email ?? '', offer: 'none' };
    });

    r.delete('/email/links/:linkId', (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      const tables = emailTables(ctx.store);
      const link = tables.links.get(ctx.params.linkId ?? '');
      if (!link) return status(404, { error: 'not found' });
      if (link.macro_id !== viewer) {
        // A delegate leaves a shared inbox; the inbox stays for the others.
        tables.links.update(link.id, {
          demo: link.demo
            ? { ...link.demo, delegates: link.demo.delegates.filter((id) => id !== viewer) }
            : link.demo,
        });
      } else {
        for (const thread of tables.threads.list((row) => row.linkId === link.id)) {
          for (const message of threadMessages(ctx.store, thread.id)) tables.messages.remove(message.id);
          tables.threads.remove(thread.id);
        }
        for (const label of tables.labels.list((row) => row.linkId === link.id)) tables.labels.remove(label.id);
        tables.links.remove(link.id);
      }
      setTimeout(() => emitRefreshEmail('link_removed', link.id), 600);
      return {};
    });

    r.delete('/email/links/:linkId/calendar', (ctx) => {
      const link = emailTables(ctx.store).links.get(ctx.params.linkId ?? '');
      if (!link) return status(404, { error: 'not found' });
      emailTables(ctx.store).links.update(link.id, {
        calendar_disabled: true,
        has_calendar_data: false,
        updated_at: nowIso(),
      });
      return {};
    });

    r.post('/email/links/:linkId/resync', (ctx) => {
      const link = emailTables(ctx.store).links.get(ctx.params.linkId ?? '');
      if (!link) return status(404, { error: 'not found' });
      return { already_in_progress: false, backfill_job_id: ctx.ids.fresh() };
    });

    // --- labels ------------------------------------------------------------------
    r.get('/email/labels', (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      const links = new Set(viewerLinks(ctx.store, viewer).map((link) => link.id));
      return {
        labels: emailTables(ctx.store).labels.list((label) => links.has(label.linkId)),
      };
    });

    r.post('/email/labels', async (ctx) => {
      const link = requireLink(ctx);
      if (!link) return status(404, { error: 'no inbox' });
      const body = await ctx.json<{ name?: string }>();
      const name = body?.name?.trim();
      if (!name) return status(400, { error: 'name required' });
      const id = ctx.ids.fresh();
      const label = emailTables(ctx.store).labels.insert({
        id,
        linkId: link.id,
        providerLabelId: `Label_${id.slice(0, 6)}`,
        name,
        type: 'User',
        labelListVisibility: 'LabelShow',
        messageListVisibility: 'Show',
        createdAt: nowIso(),
      });
      return { label };
    });

    r.delete('/email/labels/:id', (ctx) => {
      const tables = emailTables(ctx.store);
      const label = tables.labels.get(ctx.params.id ?? '');
      if (!label) return status(404, { error: 'not found' });
      for (const message of tables.messages.list((row) => row.labelIds.includes(label.providerLabelId))) {
        tables.messages.update(message.id, {
          labelIds: message.labelIds.filter((id) => id !== label.providerLabelId),
        });
      }
      tables.labels.remove(label.id);
      return {};
    });

    // --- threads -----------------------------------------------------------------
    r.get('/email/threads/previews/cursor/:view', (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      const limit = Number(ctx.query.get('limit') ?? 20);
      const offset = Number(ctx.query.get('cursor') ?? 0) || 0;
      const rows = emailTables(ctx.store)
        .threads.list((thread) => Boolean(threadAccess(ctx.store, viewer, thread)))
        .map((thread) => {
          const facts = deriveThread(ctx.store, thread);
          const preview = facts.messages.filter((m) => !m.isDraft && !m.inTrash && !m.inJunk).at(-1);
          return { thread, facts, preview };
        })
        .filter(({ preview }) => preview)
        .sort((a, b) => (b.facts.latestNonSpamMessageTs ?? '').localeCompare(a.facts.latestNonSpamMessageTs ?? ''));
      const page = rows.slice(offset, offset + limit).map(({ thread, facts, preview }) => ({
        id: thread.id,
        createdAt: facts.createdAt,
        updatedAt: facts.updatedAt,
        viewedAt: thread.viewedAt ?? undefined,
        inboxVisible: thread.inboxVisible,
        isDraft: facts.isDraft,
        isImportant: facts.isSignal,
        isRead: facts.isRead,
        linkId: thread.linkId,
        ownerId: thread.ownerId,
        providerId: thread.providerId ?? undefined,
        name: preview?.subject ?? undefined,
        snippet: preview?.snippet ?? undefined,
        senderEmail: preview?.from?.email,
        senderName: preview?.from?.name ?? undefined,
        senderPhotoUrl: preview?.from?.photoUrl ?? undefined,
        sortTs: facts.latestNonSpamMessageTs ?? facts.updatedAt,
        frecency_score: null,
      }));
      const next = offset + limit;
      return { items: page, next_cursor: next < rows.length ? String(next) : null };
    });

    r.get('/email/threads/:threadId', (ctx) => {
      runDueWorkSync(ctx.store);
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return status(404, { error: 'thread not found' });
      const offset = Number(ctx.query.get('offset') ?? 0) || 0;
      const limit = Number(ctx.query.get('limit') ?? 20) || 20;
      return { thread: restThread(ctx.store, found.thread, found.access.access, offset, limit) };
    });

    r.get('/email/threads/:threadId/messages', (ctx) => {
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return status(404, { error: 'thread not found' });
      return {
        messages: threadMessages(ctx.store, found.thread.id).map((message) => restMessage(ctx.store, message)),
      };
    });

    r.get('/email/threads/:threadId/operations', () => []);

    r.get('/email/threads/:threadId/read-receipts', (ctx) => {
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return { receipts: [] };
      return {
        receipts: threadMessages(ctx.store, found.thread.id)
          .filter((message) => message.isSent && message.readReceipt)
          .map((message) => ({
            message_id: message.id,
            open_count: message.readReceipt?.openCount ?? 0,
            first_opened_at: message.readReceipt?.firstOpenedAt ?? undefined,
            last_opened_at: message.readReceipt?.lastOpenedAt ?? undefined,
          })),
      };
    });

    r.get('/email/threads/:threadId/calendar-invitations', (ctx) => {
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return {};
      return invitationResolutions(ctx, found.thread);
    });

    r.patch('/email/threads/:threadId/state', async (ctx) => {
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return status(404, { error: 'thread not found' });
      const body = await ctx.json<{ field: 'read' | 'starred' | 'trashed' | 'junk'; value: boolean }>();
      try {
        if (body.field === 'read') markThreadRead(ctx.store, found.thread.id, body.value);
        else if (body.field === 'starred') setThreadStarred(ctx.store, found.thread.id, body.value);
        else setThreadFolder(ctx.store, found.thread.id, body.field === 'trashed' ? 'TRASHED' : 'JUNK', body.value);
      } catch (error) {
        return failure(error);
      }
      return {};
    });

    r.patch('/email/threads/:threadId/labels', async (ctx) => {
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return status(404, { error: 'thread not found' });
      const body = await ctx.json<{ label_id: string; value: boolean }>();
      try {
        setThreadLabel(ctx.store, found.thread.id, body.label_id, body.value);
      } catch (error) {
        return failure(error);
      }
      return { failed_ids: [], successful_ids: [found.thread.id] };
    });

    r.patch('/email/threads/:threadId/archived', async (ctx) => {
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return status(404, { error: 'thread not found' });
      const body = await ctx.json<{ value?: boolean; archived?: boolean }>();
      setThreadArchived(ctx.store, found.thread.id, Boolean(body?.value ?? body?.archived));
      emitRefreshEmail('upsert_message', found.thread.linkId);
      return {};
    });

    r.patch('/email/threads/archived', async (ctx) => {
      const body = await ctx.json<{ thread_ids?: string[]; value?: boolean }>();
      const failed: string[] = [];
      for (const threadId of body?.thread_ids ?? []) {
        const found = visibleThread(ctx, threadId);
        if (!found) {
          failed.push(threadId);
          continue;
        }
        if (setThreadArchived(ctx.store, threadId, Boolean(body?.value)).failed) failed.push(threadId);
      }
      return { failed_ids: failed };
    });

    r.post('/email/threads/:threadId/seen', (ctx) => {
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return status(404, { error: 'thread not found' });
      markThreadRead(ctx.store, found.thread.id, true);
      return {};
    });

    r.patch('/email/threads/:threadId/project', async (ctx) => {
      const found = visibleThread(ctx, ctx.params.threadId ?? '');
      if (!found) return status(404, { error: 'thread not found' });
      const body = await ctx.json<{ project_id?: string | null }>();
      emailTables(ctx.store).threads.update(found.thread.id, { projectId: body?.project_id ?? null });
      return {};
    });

    // --- messages ----------------------------------------------------------------
    r.get('/email/messages/:id', (ctx) => {
      const message = emailTables(ctx.store).messages.get(ctx.params.id ?? '');
      if (!message || !visibleThread(ctx, message.threadId)) return status(404, { error: 'not found' });
      return {
        bcc: message.bcc,
        body_parsed: message.bodyText,
        cc: message.cc,
        db_id: message.id,
        draft_generation: message.draftGeneration,
        from: message.from ?? undefined,
        internal_date_ts: message.internalDateTs ?? undefined,
        labels: [],
        link_id: message.linkId,
        subject: message.subject ?? undefined,
        thread_db_id: message.threadId,
        to: message.to,
      };
    });

    r.get('/email/messages/:id/eml', (ctx) => {
      const message = emailTables(ctx.store).messages.get(ctx.params.id ?? '');
      if (!message || !visibleThread(ctx, message.threadId)) return status(404, { error: 'not found' });
      return bytes(new TextEncoder().encode(eml(message)), 'message/rfc822');
    });

    r.patch('/email/messages/labels', () => ({}));
    r.post('/email/messages/batch', () => ({ messages: [] }));

    // A legacy REST send: the composer sends through GraphQL.
    r.post('/email/messages', async (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      const body = await ctx.json<{ message?: Record<string, unknown> }>();
      const draft = body?.message ?? {};
      try {
        const send = submitSend(ctx.store, viewer, {
          attempt: { attemptId: ctx.ids.fresh(), linkId: linkFromHeaders(ctx.store, viewer, ctx.headers)?.id ?? '' },
          message: {
            draftId: String(draft.db_id ?? ctx.ids.fresh()),
            subject: String(draft.subject ?? ''),
            to: (draft.to as { email: string }[] | undefined) ?? [],
            cc: (draft.cc as { email: string }[] | undefined) ?? [],
            bcc: (draft.bcc as { email: string }[] | undefined) ?? [],
            bodyHtml: (draft.body_html as string | undefined) ?? null,
            bodyText: (draft.body_text as string | undefined) ?? null,
            replyingToId: (draft.replying_to_id as string | undefined) ?? null,
            threadDbId: (draft.thread_db_id as string | undefined) ?? null,
          },
        });
        return { message: { db_id: send.messageId, link_id: send.linkId, thread_db_id: send.threadId, subject: String(draft.subject ?? ''), draft_generation: 1 } };
      } catch (error) {
        return failure(error);
      }
    });

    // --- drafts --------------------------------------------------------------------
    r.post('/email/drafts', async (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      const body = await ctx.json<{ draft: Record<string, unknown>; send_time?: string | null }>();
      const draft = body?.draft ?? {};
      try {
        const saved = saveDraft(ctx.store, viewer, {
          draftId: String(draft.db_id ?? ctx.ids.fresh()),
          linkId: linkFromHeaders(ctx.store, viewer, ctx.headers)?.id,
          subject: String(draft.subject ?? ''),
          to: (draft.to as { email: string }[] | undefined) ?? [],
          cc: (draft.cc as { email: string }[] | undefined) ?? [],
          bcc: (draft.bcc as { email: string }[] | undefined) ?? [],
          bodyHtml: (draft.body_html as string | undefined) ?? null,
          bodyText: (draft.body_text as string | undefined) ?? null,
          bodyMacro: (draft.body_macro as string | undefined) ?? null,
          replyingToId: (draft.replying_to_id as string | undefined) ?? null,
          threadDbId: (draft.thread_db_id as string | undefined) ?? null,
          sendTime: body?.send_time ?? null,
        });
        return {
          draft: {
            db_id: saved.draft.id,
            link_id: saved.draft.linkId,
            thread_db_id: saved.thread.id,
            subject: saved.draft.subject ?? '',
            draft_generation: saved.draft.draftGeneration,
            send_time: saved.draft.scheduledSendTime ?? undefined,
          },
        };
      } catch (error) {
        return failure(error);
      }
    });

    r.delete('/email/drafts/:id', (ctx) => {
      try {
        deleteDraft(ctx.store, ctx.params.id ?? '');
      } catch (error) {
        return failure(error);
      }
      return {};
    });

    r.get('/email/drafts/:id/operation', () => ({ operation: null }));
    r.post('/email/drafts/:id/resolve', () => ({}));

    r.post('/email/drafts/:id/transfer', async (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      const body = await ctx.json<{ destination_link_id: string }>();
      const tables = emailTables(ctx.store);
      const draft = tables.messages.get(ctx.params.id ?? '');
      const destination = viewerLinks(ctx.store, viewer).find((link) => link.id === body?.destination_link_id);
      if (!draft || !draft.isDraft || !destination) return status(404, { error: 'not found' });
      const thread = tables.threads.get(draft.threadId);
      let threadId = draft.threadId;
      if (thread && thread.linkId !== destination.id) {
        const onlyDraft = threadMessages(ctx.store, thread.id).length === 1;
        if (onlyDraft) {
          tables.threads.update(thread.id, { linkId: destination.id, ownerId: destination.macro_id });
        } else {
          threadId = ctx.ids.fresh();
          tables.threads.insert({ ...thread, id: threadId, linkId: destination.id, ownerId: destination.macro_id, inboxVisible: false, focus: null, favorited: false });
        }
      }
      tables.messages.update(draft.id, {
        linkId: destination.id,
        threadId,
        from: { email: destination.email_address, name: destination.demo?.displayName ?? null, photoUrl: null },
      });
      return {
        attachments: draft.attachmentsDraft.map((attachment) => ({
          id: attachment.id,
          draft_id: attachment.draftId,
          file_name: attachment.fileName,
          content_type: attachment.contentType,
          sha: attachment.sha,
          size: attachment.size,
          s3_key: attachment.s3Key,
          upload_pending: attachment.uploadPending,
          is_inline: attachment.isInline,
        })),
        message_id: draft.id,
        source_id: draft.id,
        source_thread_id: draft.threadId,
        thread_id: threadId,
      };
    });

    r.post('/email/draft-transfers/:id/recover', () => ({ committed: null }));

    r.post('/email/drafts/:id/attachments', async (ctx) => {
      const tables = emailTables(ctx.store);
      const draft = tables.messages.get(ctx.params.id ?? '');
      if (!draft || !draft.isDraft) return status(404, { error: 'draft not found' });
      const body = await ctx.json<{ file_name: string; sha: string; size: number }>();
      const id = ctx.ids.fresh();
      const contentType = contentTypeFor(body.file_name);
      tables.uploads.insert({
        id,
        draftId: draft.id,
        fileName: body.file_name,
        contentType,
        size: body.size,
        sha: body.sha,
        dataUrl: null,
        uploadPending: true,
        createdAt: nowIso(),
      });
      tables.messages.update(draft.id, (row) => ({
        attachmentsDraft: [
          ...row.attachmentsDraft,
          {
            id,
            draftId: draft.id,
            fileName: body.file_name,
            contentType,
            sha: body.sha,
            size: body.size,
            s3Key: `drafts/${draft.id}/${id}`,
            uploadPending: true,
            contentId: null,
            isInline: false,
            dataUrl: null,
          },
        ],
        draftGeneration: row.draftGeneration + 1,
      }));
      return {
        attachment_id: id,
        content_type: contentType,
        upload_url: `${DEMO_ORIGIN}/email/demo-upload/${id}`,
      };
    });

    // The presigned upload: the bytes stay in the demo store.
    r.put('/demo-upload/:id', async (ctx) => {
      const tables = emailTables(ctx.store);
      const upload = tables.uploads.get(ctx.params.id ?? '');
      if (!upload) return status(404, { error: 'upload not found' });
      const buffer = new Uint8Array(await ctx.arrayBuffer());
      const type = ctx.headers.get('content-type') || upload.contentType;
      tables.uploads.update(upload.id, {
        dataUrl: `data:${type};base64,${toBase64(buffer)}`,
        contentType: type,
        size: buffer.byteLength,
      });
      return noContent();
    });

    r.post('/email/drafts/:id/attachments/:attachmentId/complete', (ctx) => {
      const tables = emailTables(ctx.store);
      const upload = tables.uploads.get(ctx.params.attachmentId ?? '');
      tables.uploads.update(ctx.params.attachmentId ?? '', { uploadPending: false });
      tables.messages.update(ctx.params.id ?? '', (row) => ({
        attachmentsDraft: row.attachmentsDraft.map((attachment) =>
          attachment.id === ctx.params.attachmentId
            ? { ...attachment, uploadPending: false, dataUrl: upload?.dataUrl ?? null }
            : attachment
        ),
        draftGeneration: row.draftGeneration + 1,
      }));
      return {};
    });

    r.delete('/email/drafts/:id/attachments/:attachmentId', (ctx) => {
      const tables = emailTables(ctx.store);
      tables.uploads.remove(ctx.params.attachmentId ?? '');
      tables.messages.update(ctx.params.id ?? '', (row) => ({
        attachmentsDraft: row.attachmentsDraft.filter((attachment) => attachment.id !== ctx.params.attachmentId),
        draftGeneration: row.draftGeneration + 1,
      }));
      return {};
    });

    r.post('/email/drafts/:id/forwarded-attachments', async (ctx) => {
      const tables = emailTables(ctx.store);
      const draft = tables.messages.get(ctx.params.id ?? '');
      if (!draft || !draft.isDraft) return status(404, { error: 'draft not found' });
      const body = await ctx.json<{ attachment_id: string }>();
      const source = findAttachment(ctx, body.attachment_id);
      if (!source) return status(404, { error: 'attachment not found' });
      const attachmentId = ctx.ids.fresh();
      tables.messages.update(draft.id, (row) => ({
        attachmentsForwarded: [
          ...row.attachmentsForwarded,
          {
            attachmentId,
            draftId: draft.id,
            providerAttachmentId: source.attachment.providerId,
            messageProviderId: source.message.providerId ?? source.message.id,
            filename: source.attachment.filename,
            mimeType: source.attachment.mimeType,
            sizeBytes: source.attachment.sizeBytes,
            sourceAttachmentId: source.attachment.id,
          },
        ],
        draftGeneration: row.draftGeneration + 1,
      }));
      return {
        attachment_id: attachmentId,
        filename: source.attachment.filename,
        mime_type: source.attachment.mimeType,
        size_bytes: source.attachment.sizeBytes,
      };
    });

    r.delete('/email/drafts/:id/forwarded-attachments/:attachmentId', (ctx) => {
      emailTables(ctx.store).messages.update(ctx.params.id ?? '', (row) => ({
        attachmentsForwarded: row.attachmentsForwarded.filter(
          (attachment) => attachment.attachmentId !== ctx.params.attachmentId
        ),
        draftGeneration: row.draftGeneration + 1,
      }));
      return {};
    });

    // --- scheduled sends -----------------------------------------------------------
    r.get('/email/drafts/scheduled', (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      runDueWorkSync(ctx.store);
      const requested = ctx.headers.get('x-email-link-id');
      const links = new Set(
        viewerLinks(ctx.store, viewer)
          .filter((link) => !requested || link.id === requested)
          .map((link) => link.id)
      );
      const offset = Number(ctx.query.get('offset') ?? 0) || 0;
      const limit = Number(ctx.query.get('limit') ?? 50) || 50;
      const messages = emailTables(ctx.store)
        .messages.list(
          (message) =>
            links.has(message.linkId) &&
            message.isDraft &&
            !message.inTrash &&
            message.scheduledSendStatus === 'PENDING' &&
            Boolean(message.scheduledSendTime) &&
            Date.parse(message.scheduledSendTime ?? '') - Date.now() > 30_000
        )
        .sort((a, b) => (a.scheduledSendTime ?? '').localeCompare(b.scheduledSendTime ?? ''))
        .slice(offset, offset + limit)
        .map((message) => restPlainMessage(ctx.store, message));
      return { messages };
    });

    r.put('/email/drafts/scheduled/:id', async (ctx) => {
      const tables = emailTables(ctx.store);
      const draft = tables.messages.get(ctx.params.id ?? '');
      if (!draft || !draft.isDraft) return status(404, { error: 'draft not found' });
      const body = await ctx.json<{ send_time: string }>();
      tables.messages.update(draft.id, (row) => ({
        scheduledSendTime: body.send_time,
        scheduledSendStatus: 'PENDING',
        draftGeneration: row.draftGeneration + 1,
        updatedAt: nowIso(),
      }));
      return { message_id: draft.id, send_time: body.send_time };
    });

    r.delete('/email/drafts/scheduled/:id', (ctx) => {
      const tables = emailTables(ctx.store);
      const draft = tables.messages.get(ctx.params.id ?? '');
      if (!draft) return status(404, { error: 'not found' });
      if (!draft.isDraft) return status(400, { error: 'already sent' });
      tables.messages.update(draft.id, (row) => ({
        scheduledSendTime: null,
        scheduledSendStatus: null,
        draftGeneration: row.draftGeneration + 1,
        updatedAt: nowIso(),
      }));
      for (const send of tables.sends.list((row) => row.messageId === draft.id && row.status === 'ACCEPTED')) {
        tables.sends.update(send.id, { status: 'CANCELLED', updatedAt: nowIso() });
      }
      return {};
    });

    // --- attachments -----------------------------------------------------------------
    r.get('/email/attachments/:id', (ctx) => {
      const found = findAttachment(ctx, ctx.params.id ?? '');
      if (!found || !visibleThread(ctx, found.message.threadId)) {
        return status(404, { error: 'attachment not found' });
      }
      const file = attachmentBytes(ctx, found.attachment);
      if (!file) return status(404, { error: 'attachment not found' });
      return {
        attachment: {
          db_id: found.attachment.id,
          data_url: `data:${file.mimeType};base64,${toBase64(file.bytes)}`,
          filename: found.attachment.filename,
          mime_type: found.attachment.mimeType,
          size_bytes: file.bytes.byteLength,
          provider_id: found.attachment.providerId ?? undefined,
          content_id: found.attachment.contentId ?? undefined,
        },
      };
    });

    // --- senders, filters, blocks ------------------------------------------------------
    r.get('/email/filters', (ctx) => {
      const link = requireLink(ctx);
      if (!link) return { filters: [] };
      return {
        filters: emailTables(ctx.store)
          .filters.list((filter) => filter.linkId === link.id)
          .map((filter) => ({
            id: filter.id,
            created_at: filter.createdAt,
            email_address: filter.emailAddress ?? undefined,
            email_domain: filter.emailDomain ?? undefined,
            is_important: filter.isImportant,
          })),
      };
    });

    r.put('/email/filters', async (ctx) => {
      const link = requireLink(ctx);
      if (!link) return status(404, { error: 'no inbox' });
      const body = await ctx.json<{ email_address?: string | null; email_domain?: string | null; is_important: boolean }>();
      const address = body.email_address?.toLowerCase() ?? null;
      const domain = body.email_domain?.toLowerCase() ?? null;
      const tables = emailTables(ctx.store);
      const existing = tables.filters.list(
        (filter) =>
          filter.linkId === link.id &&
          Boolean(
            (address && filter.emailAddress === address) ||
              (domain && filter.emailDomain === domain)
          )
      )[0];
      const filter = {
        id: existing?.id ?? ctx.ids.fresh(),
        linkId: link.id,
        emailAddress: address,
        emailDomain: address ? null : domain,
        isImportant: body.is_important,
        createdAt: existing?.createdAt ?? nowIso(),
      };
      tables.filters.upsert(filter);
      emitRefreshEmail('upsert_message', link.id);
      return {
        filter: {
          id: filter.id,
          created_at: filter.createdAt,
          email_address: filter.emailAddress ?? undefined,
          email_domain: filter.emailDomain ?? undefined,
          is_important: filter.isImportant,
        },
        push_was_capped: false,
      };
    });

    r.delete('/email/filters/:id', (ctx) => {
      const filter = emailTables(ctx.store).filters.get(ctx.params.id ?? '');
      emailTables(ctx.store).filters.remove(ctx.params.id ?? '');
      if (filter) emitRefreshEmail('upsert_message', filter.linkId);
      return { push_was_capped: false };
    });

    r.post('/email/contacts/block', async (ctx) => {
      const link = requireLink(ctx);
      if (!link) return status(404, { error: 'no inbox' });
      const body = await ctx.json<{ email_address: string }>();
      const address = body.email_address.toLowerCase();
      const tables = emailTables(ctx.store);
      const junked: string[] = [];
      for (const message of tables.messages.list(
        (row) => row.linkId === link.id && row.from?.email.toLowerCase() === address && !row.inJunk && !row.isSent
      )) {
        tables.messages.update(message.id, { inJunk: true });
        junked.push(message.id);
      }
      const existing = tables.blocks.list((row) => row.linkId === link.id && row.emailAddress === address)[0];
      tables.blocks.upsert({
        id: existing?.id ?? ctx.ids.fresh(),
        linkId: link.id,
        emailAddress: address,
        createdAt: nowIso(),
        junkedMessageIds: [...(existing?.junkedMessageIds ?? []), ...junked],
      });
      emitRefreshEmail('delete_message', link.id);
      return {};
    });

    r.post('/email/contacts/unblock', async (ctx) => {
      const link = requireLink(ctx);
      if (!link) return status(404, { error: 'no inbox' });
      const body = await ctx.json<{ email_address: string }>();
      const address = body.email_address.toLowerCase();
      const tables = emailTables(ctx.store);
      for (const block of tables.blocks.list((row) => row.linkId === link.id && row.emailAddress === address)) {
        for (const id of block.junkedMessageIds) tables.messages.update(id, { inJunk: false });
        tables.blocks.remove(block.id);
      }
      emitRefreshEmail('upsert_message', link.id);
      return {};
    });

    r.get('/email/contacts/blocked', (ctx) => {
      const link = requireLink(ctx);
      return {
        blocked_emails: link
          ? emailTables(ctx.store)
              .blocks.list((row) => row.linkId === link.id)
              .map((row) => row.emailAddress)
          : [],
      };
    });

    r.get('/email/contacts', (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return { contacts: {} };
      const contacts: Record<string, { email: string; name?: string; last_interaction?: string }[]> = {};
      for (const link of viewerLinks(ctx.store, viewer)) {
        const seen = new Map<string, { email: string; name?: string; last_interaction?: string }>();
        for (const message of emailTables(ctx.store).messages.list((row) => row.linkId === link.id && !row.isDraft)) {
          for (const contact of [message.from, ...message.to, ...message.cc]) {
            if (!contact || contact.email === link.email_address) continue;
            seen.set(contact.email.toLowerCase(), {
              email: contact.email,
              name: contact.name ?? undefined,
              last_interaction: message.internalDateTs ?? undefined,
            });
          }
        }
        contacts[link.id] = [...seen.values()];
      }
      return { contacts };
    });

    r.post('/email/senders/domain-counts', async (ctx) => {
      const viewer = viewerId(ctx);
      const body = await ctx.json<{ domains?: string[] }>();
      const messages = viewer
        ? emailTables(ctx.store).messages.list((row) => !row.isSent && !row.isDraft)
        : [];
      return {
        counts: (body?.domains ?? []).map((domain) => ({
          domain,
          messageCount: messages.filter((message) =>
            (message.from?.email ?? '').toLowerCase().endsWith(`@${domain.toLowerCase()}`)
          ).length,
        })),
      };
    });

    // --- settings and signatures -----------------------------------------------------------
    r.get('/email/settings/operations', () => []);

    r.patch('/email/settings', async (ctx) => {
      const link = requireLink(ctx);
      if (!link) return status(404, { error: 'no inbox' });
      const body = await ctx.json<{
        settings: { signature?: string | null; signature_on_replies_forwards?: boolean | null; read_receipts_enabled?: boolean | null };
      }>();
      const next = { ...link.settings };
      if (typeof body.settings.signature === 'string') next.signature = body.settings.signature;
      if (typeof body.settings.signature_on_replies_forwards === 'boolean') {
        next.signature_on_replies_forwards = body.settings.signature_on_replies_forwards;
      }
      if (typeof body.settings.read_receipts_enabled === 'boolean') {
        next.read_receipts_enabled = body.settings.read_receipts_enabled;
      }
      emailTables(ctx.store).links.update(link.id, {
        settings: next,
        updated_at: nowIso(),
        demo: link.demo
          ? {
              ...link.demo,
              signatureOnRepliesForwards:
                next.signature_on_replies_forwards ?? link.demo.signatureOnRepliesForwards,
            }
          : link.demo,
      });
      return { settings: next };
    });

    r.post('/email/settings/import-signature', (ctx) => {
      const link = requireLink(ctx);
      if (!link || link.provider !== 'GMAIL') return status(404, { error: 'no signature' });
      const name = link.demo?.displayName ?? link.email_address;
      const signature = `<div><b>${name}</b><br>${demoTeamLine()}<br>${link.email_address}</div>`;
      emailTables(ctx.store).links.update(link.id, {
        settings: { ...link.settings, signature },
        updated_at: nowIso(),
      });
      return { settings: { ...link.settings, signature } };
    });

    // --- sync and backfill ------------------------------------------------------------------
    r.get('/email/backfill/gmail', () => ({ jobs: [] }));
    r.get('/email/backfill/gmail/active', () => ({ job: null }));
    r.get('/email/backfill/gmail/:id', () => status(404, { error: 'not found' }));
    r.delete('/email/backfill/gmail', () => ({}));
    r.post('/email/sync', () => ({}));
    r.delete('/email/sync', () => ({}));

    // --- the agent mailbox (agent teammates) ------------------------------------------------
    r.get('/email/agent-mailbox', () => status(404, { error: 'no agent mailbox' }));
    r.get('/email/agent-mailbox/messages', () => ({ messages: [] }));

    // --- a calendar invitation forwarded by mail ---------------------------------------------
    r.post('/email/calendar-events/:eventId/forward', async (ctx) => {
      const viewer = viewerId(ctx);
      if (!viewer) return unauthorized();
      const body = await ctx.json<{ to?: { email: string; name?: string | null }[]; bodyText?: string | null }>();
      if (!body?.to?.length) return status(400, { code: 'invalid_input', message: 'No recipients.' });
      const html = `<div dir="ltr"><p>${(body.bodyText ?? '').replace(/</g, '&lt;')}</p></div>`;
      try {
        const send = submitSend(ctx.store, viewer, {
          attempt: { attemptId: ctx.ids.fresh(), linkId: '' },
          message: {
            draftId: ctx.ids.fresh(),
            subject: ctx.locale === 'de' ? 'Weitergeleitete Einladung' : 'Forwarded invitation',
            to: body.to,
            bodyHtml: html,
            bodyText: body.bodyText ?? '',
          },
        });
        return json({ messageId: send.messageId, threadId: send.threadId });
      } catch (error) {
        return failure(error);
      }
    });
  },
  OWNER
);

function contentTypeFor(fileName: string): string {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  const types: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    txt: 'text/plain',
    csv: 'text/csv',
    ics: 'text/calendar',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    zip: 'application/zip',
  };
  return types[extension] ?? 'application/octet-stream';
}
