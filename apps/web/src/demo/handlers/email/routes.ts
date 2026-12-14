import type { Label } from '@service-email/generated/schemas/label';
import { emailDocument } from '../../assets/email/documents';
import { EMAIL_IMAGES, emailImageUrl } from '../../assets/email/images';
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { demoTeamLine } from '../../seed/world';
import { invitationResolutions } from './invitations';
import {
  type EmailAttachmentRow,
  emailTables,
  linkFromHeaders,
  threadAccess,
  toBase64,
} from './model';
import { nowIso } from './ops';
import { restThread } from './projection';

function link(ctx: DemoCtx) {
  return linkFromHeaders(
    ctx.store,
    ctx.store.session.userId ?? '',
    ctx.headers
  );
}

function assetUrl(ctx: DemoCtx, file: EmailAttachmentRow) {
  if (file.dataUrl) return file.dataUrl;
  const key = file.asset?.slice(4) ?? '';
  if (file.asset?.startsWith('pdf:')) {
    const pdf = emailDocument(key, ctx.locale);
    return pdf ? 'data:application/pdf;base64,' + toBase64(pdf.bytes) : null;
  }
  if (file.asset?.startsWith('png:') && EMAIL_IMAGES[key])
    return emailImageUrl(key);
  return null;
}

defineRoutes('email', (r) => {
  r.get('/email/labels', (ctx) => {
    const inbox = link(ctx);
    if (!inbox) return status(404);
    const labels = emailTables(ctx.store).labels.list(
      (l) => l.linkId === inbox.id
    );
    return {
      labels: labels.map(
        (l): Label => ({
          id: l.id,
          name: l.name,
          link_id: l.linkId,
          provider_label_id: l.providerLabelId,
          type_: l.type,
          label_list_visibility: l.labelListVisibility,
          message_list_visibility: l.messageListVisibility,
          created_at: l.createdAt,
        })
      ),
    };
  });
  r.get('/email/threads/:threadId', (ctx) => {
    const thread = emailTables(ctx.store).threads.get(ctx.params.threadId);
    const access =
      thread && threadAccess(ctx.store, ctx.store.session.userId ?? '', thread);
    if (!thread || !access) return status(404);
    const offset = Math.max(0, Number(ctx.query.get('offset')) || 0);
    const limit = Math.min(
      100,
      Math.max(1, Number(ctx.query.get('limit')) || 5)
    );
    return {
      thread: restThread(ctx.store, thread, access.access, offset, limit),
    };
  });
  r.get('/email/threads/:threadId/calendar-invitations', (ctx) => {
    const thread = emailTables(ctx.store).threads.get(ctx.params.threadId);
    if (
      !thread ||
      !threadAccess(ctx.store, ctx.store.session.userId ?? '', thread)
    )
      return {};
    return invitationResolutions(ctx, thread);
  });
  // Onboarding ranks the people to invite by how much mail each domain sent.
  r.post('/email/senders/domain-counts', async (ctx) => {
    const body = await ctx.json<{ domains?: string[] }>();
    const received = ctx.store.session.userId
      ? emailTables(ctx.store).messages.list(
          (row) => !row.isSent && !row.isDraft
        )
      : [];
    return {
      counts: (body?.domains ?? []).map((domain) => ({
        domain,
        messageCount: received.filter((message) =>
          (message.from?.email ?? '')
            .toLowerCase()
            .endsWith(`@${domain.toLowerCase()}`)
        ).length,
      })),
    };
  });
  r.post('/email/links/:linkId/resync', (ctx) => {
    if (!emailTables(ctx.store).links.get(ctx.params.linkId ?? ''))
      return status(404, { error: 'not found' });
    return { already_in_progress: false, backfill_job_id: ctx.ids.fresh() };
  });
  // Settings → Email: take over the signature of the connected Gmail account.
  r.post('/email/settings/import-signature', (ctx) => {
    const inbox = link(ctx);
    if (!inbox || inbox.provider !== 'GMAIL')
      return status(404, { error: 'no signature' });
    const name = inbox.demo?.displayName ?? inbox.email_address;
    const signature = `<div><b>${name}</b><br>${demoTeamLine()}<br>${inbox.email_address}</div>`;
    emailTables(ctx.store).links.update(inbox.id, {
      settings: { ...inbox.settings, signature },
      updated_at: nowIso(),
    });
    return { settings: { ...inbox.settings, signature } };
  });
  const visibleAttachment = (ctx: DemoCtx) => {
    const db = emailTables(ctx.store);
    for (const m of db.messages.list()) {
      const file = m.attachments.find((a) => a.id === ctx.params.id);
      if (!file) continue;
      const thread = db.threads.get(m.threadId);
      if (
        !thread ||
        !threadAccess(ctx.store, ctx.store.session.userId ?? '', thread)
      )
        break;
      return file;
    }
  };
  r.get('/email/attachments/:id/document_id', (ctx) => {
    const file = visibleAttachment(ctx);
    if (!file?.documentId) return status(404, { error: 'No linked document' });
    return { attachment_id: file.id, document_id: file.documentId };
  });
  r.get('/email/attachments/:id', (ctx) => {
    const file = visibleAttachment(ctx);
    if (!file) return status(404);
    const data = assetUrl(ctx, file);
    if (!data) return status(404, { error: 'Attachment bytes unavailable' });
    return {
      attachment: {
        db_id: file.id,
        provider_id: file.providerId,
        filename: file.filename,
        mime_type: file.mimeType,
        data_url: data,
        size_bytes: Math.floor(
          (data.slice(data.indexOf(',') + 1).replace(/=+$/, '').length * 3) / 4
        ),
      },
    };
  });
});
