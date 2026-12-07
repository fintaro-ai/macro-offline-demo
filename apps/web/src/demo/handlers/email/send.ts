/** The demo delivers only into its own persistent message store. */
import { sanitizeEmailHtml } from '@macro-inc/email-renderer';
import type {
  EmailSendAttemptInput,
  SendEmailAttemptInput,
} from '@service-storage/graphql/generated/graphql';
import { GraphQLError } from 'graphql';
import { registerResolvers, type DemoGraphqlContext } from '../../graphql/resolvers';
import { decodeBase64Url, emailTables, type EmailSendRow } from './model';
import { answerSentMail } from './ops';
import { graphqlMessage } from './projection';
import { findThread } from './threads';
import { saveDraft } from './drafts';

function getAttempt(ctx: DemoGraphqlContext, input: EmailSendAttemptInput) {
  const db = emailTables(ctx.store);
  const id = String(input.attemptId),
    linkId = String(input.linkId);
  if (db.links.get(linkId)?.macro_id !== ctx.viewerId)
    throw new GraphQLError('Mailbox unavailable');
  const row = db.sends.get(id);
  if (row && row.linkId !== linkId)
    throw new GraphQLError('Send attempt belongs to another mailbox');
  return row;
}

function settle(ctx: DemoGraphqlContext, row: EmailSendRow) {
  if (
    row.status !== 'ACCEPTED' ||
    (row.sendTime && Date.parse(row.sendTime) > ctx.now.getTime())
  )
    return row;
  const db = emailTables(ctx.store),
    now = ctx.now.toISOString();
  db.messages.update(row.messageId, {
    isSent: true,
    isDraft: false,
    macroDraft: false,
    labelIds: ['SENT'],
    sentAt: now,
    internalDateTs: now,
    updatedAt: now,
    scheduledSendTime: null,
    scheduledSendStatus: null,
  });
  db.threads.update(row.threadId, { updatedAt: now });
  const sent = db.sends.update(row.id, { status: 'SENT', updatedAt: now })!;
  answerSentMail(ctx.store, sent);
  return sent;
}

function payload(ctx: DemoGraphqlContext, row: EmailSendRow) {
  const s = settle(ctx, row),
    message = emailTables(ctx.store).messages.get(s.messageId);
  return {
    attemptId: s.id,
    status: s.status,
    sendTime: s.sendTime,
    threadId: s.threadId,
    message: message ? graphqlMessage(ctx.store, message) : null,
  };
}

registerResolvers(
  {
    User: {
      emailSendAttempt: (_, a, ctx) => {
        const row = getAttempt(ctx, a.input as EmailSendAttemptInput);
        return row ? payload(ctx, row) : null;
      },
      pendingEmailSends: (_, a, ctx) => {
        const db = emailTables(ctx.store),
          after = typeof a.after === 'string' ? a.after : '';
        const rows = db.sends
          .list(
            (s) =>
              db.links.get(s.linkId)?.macro_id === ctx.viewerId &&
              s.status === 'ACCEPTED' &&
              s.id > after
          )
          .map((s) => settle(ctx, s))
          .filter((s) => s.status === 'ACCEPTED')
          .sort((a, b) => a.id.localeCompare(b.id));
        const page = rows.slice(0, 100);
        return {
          attempts: page.map((s) => ({ linkId: s.linkId, attempt: payload(ctx, s) })),
          nextCursor: rows.length > 100 ? page.at(-1)!.id : null,
        };
      },
    },
    Mutation: {
      sendEmailAttempt: (_, a, ctx) => {
        const i = a.input as SendEmailAttemptInput,
          old = getAttempt(ctx, i.attempt);
        if (old) {
          if (old.messageId !== String(i.message.draftId))
            throw new GraphQLError('Send attempt reused for another draft');
          return { attempt: payload(ctx, old), thread: findThread(ctx, old.threadId) };
        }
        const recipients = [
          ...(i.message.to ?? []),
          ...(i.message.cc ?? []),
          ...(i.message.bcc ?? []),
        ];
        if (!recipients.length)
          throw new GraphQLError('At least one recipient is required');
        const future = i.message.sendTime ?? null;
        if (future && !Number.isFinite(Date.parse(future)))
          throw new GraphQLError('Invalid send time');
        const db = emailTables(ctx.store);
        const saved = saveDraft(ctx, { ...i.message, linkId: i.attempt.linkId }),
          draft = db.messages.get(saved.draftId)!;
        const now = ctx.now.toISOString();
        const row = db.sends.upsert({
          id: String(i.attempt.attemptId),
          status: 'ACCEPTED',
          linkId: draft.linkId,
          messageId: draft.id,
          threadId: draft.threadId,
          createdAt: now,
          updatedAt: now,
          sendTime: future,
          restoreBodyHtml: i.restoreBodyHtml ?? null,
          restoreBodyText: i.restoreBodyText ?? null,
          restoreBodyMacro: i.restoreBodyMacro ?? null,
        });
        db.messages.update(draft.id, {
          draftGeneration: draft.draftGeneration + 1,
          scheduledSendStatus: 'PENDING',
          scheduledSendTime: future,
        });
        return { attempt: payload(ctx, row), thread: findThread(ctx, row.threadId) };
      },
      cancelEmailSend: (_, a, ctx) => {
        const row = getAttempt(ctx, a.input as EmailSendAttemptInput);
        if (!row) throw new GraphQLError('Send attempt is unknown');
        const db = emailTables(ctx.store),
          current = settle(ctx, row);
        if (current.status === 'ACCEPTED') {
          const draft = db.messages.get(row.messageId)!;
          const html = decodeBase64Url(row.restoreBodyHtml);
          db.messages.update(draft.id, {
            scheduledSendTime: null,
            scheduledSendStatus: null,
            draftGeneration: draft.draftGeneration + 1,
            bodyHtml: html == null ? draft.bodyHtml : sanitizeEmailHtml(html),
            bodyText: row.restoreBodyText ?? draft.bodyText,
            bodyMacro: row.restoreBodyMacro ?? draft.bodyMacro,
          });
          db.sends.update(row.id, {
            status: 'CANCELLED',
            updatedAt: ctx.now.toISOString(),
          });
        }
        return {
          attempt: payload(ctx, db.sends.get(row.id)!),
          thread: findThread(ctx, row.threadId),
        };
      },
    },
  },
  'email'
);
