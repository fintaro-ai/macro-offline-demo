import type { Label } from '@service-email/generated/schemas/label';
import { emailDocument } from '../../assets/email/documents';
import { EMAIL_IMAGES, emailImageUrl } from '../../assets/email/images';
import { status } from '../../runtime/reply';
import { defineRoutes, type DemoCtx } from '../../runtime/router';
import {
  emailTables,
  linkFromHeaders,
  threadAccess,
  toBase64,
  type EmailAttachmentRow,
} from './model';
import { invitationResolutions } from './invitations';
import { restThread } from './projection';

function link(ctx: DemoCtx) {
  return linkFromHeaders(ctx.store, ctx.store.session.userId ?? '', ctx.headers);
}

function assetUrl(ctx: DemoCtx, file: EmailAttachmentRow) {
  if (file.dataUrl) return file.dataUrl;
  const key = file.asset?.slice(4) ?? '';
  if (file.asset?.startsWith('pdf:')) {
    const pdf = emailDocument(key, ctx.locale);
    return pdf ? 'data:application/pdf;base64,' + toBase64(pdf.bytes) : null;
  }
  if (file.asset?.startsWith('png:') && EMAIL_IMAGES[key]) return emailImageUrl(key);
  return null;
}

defineRoutes('email', (r) => {
  r.get('/email/labels', (ctx) => {
    const inbox = link(ctx);
    if (!inbox) return status(404);
    const labels = emailTables(ctx.store).labels.list((l) => l.linkId === inbox.id);
    return {
      labels: labels.map((l): Label => ({
        id: l.id,
        name: l.name,
        link_id: l.linkId,
        provider_label_id: l.providerLabelId,
        type_: l.type,
        label_list_visibility: l.labelListVisibility,
        message_list_visibility: l.messageListVisibility,
        created_at: l.createdAt,
      })),
    };
  });
  r.get('/email/threads/:threadId', (ctx) => {
    const thread = emailTables(ctx.store).threads.get(ctx.params.threadId);
    const access =
      thread && threadAccess(ctx.store, ctx.store.session.userId ?? '', thread);
    if (!thread || !access) return status(404);
    const offset = Math.max(0, Number(ctx.query.get('offset')) || 0);
    const limit = Math.min(100, Math.max(1, Number(ctx.query.get('limit')) || 5));
    return { thread: restThread(ctx.store, thread, access.access, offset, limit) };
  });
  r.get('/email/threads/:threadId/calendar-invitations', (ctx) => {
    const thread = emailTables(ctx.store).threads.get(ctx.params.threadId);
    if (!thread || !threadAccess(ctx.store, ctx.store.session.userId ?? '', thread))
      return {};
    return invitationResolutions(ctx, thread);
  });
  // Onboarding ranks the people to invite by how much mail each domain sent.
  r.post('/email/senders/domain-counts', async (ctx) => {
    const body = await ctx.json<{ domains?: string[] }>();
    const received = ctx.store.session.userId
      ? emailTables(ctx.store).messages.list((row) => !row.isSent && !row.isDraft)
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
  r.get('/email/attachments/:id', (ctx) => {
    const db = emailTables(ctx.store);
    for (const m of db.messages.list()) {
      const file = m.attachments.find((a) => a.id === ctx.params.id);
      if (!file) continue;
      const thread = db.threads.get(m.threadId);
      if (!thread || !threadAccess(ctx.store, ctx.store.session.userId ?? '', thread))
        break;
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
    }
    return status(404);
  });
});
