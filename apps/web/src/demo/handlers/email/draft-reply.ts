/**
 * Draft reply without a model: `POST /email/threads/:id/draft-reply` writes a
 * saved reply draft to the thread's latest message, or, given the composer's
 * text, a new version of it for the composer. The words are
 * `draft-reply-text.ts`'s; this decides whom the reply is to and what it can
 * build on. Nothing leaves the page.
 */
import { status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../runtime/router';
import { delay } from '../../runtime/timing';
import { type DayReply, kiraDay } from '../../seed/kira-day';
import { DEMO_PACK } from '../../seed/world';
import { createRewriter } from '../../seed/world/rewrite';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import type { DemoLocale } from '../../store/types';
import {
  answerSwaps,
  commsTables,
  timeOf,
} from '../channels-calls-notifications/model';
import { splitDraft, writeReply } from './draft-reply-text';
import {
  EMAIL_KV,
  type EmailContact,
  type EmailMessageRow,
  type EmailThreadRow,
  emailTables,
  linkDisplayName,
  paragraphsHtml,
  threadAccess,
  threadMessages,
} from './model';
import { emitRefreshEmail, encodeBase64Url, saveDraft } from './ops';
import { knownContact } from './scripted';

/** How long the reply takes to write. */
export const DRAFT_REPLY_MS = 1_600;

type PreparedDraft = {
  id: string;
  text: string;
  tones: DayReply['tones'][DemoLocale] | undefined;
};

/**
 * The example day's prepared draft for a thread, in this world's names, with
 * what the answers to its requests have changed since, one after the other.
 */
function preparedDraft(
  store: DemoStore,
  threadId: string
): PreparedDraft | undefined {
  const day = kiraDay(DEMO_PACK);
  const spec = day?.threads.find(
    ({ key, messages }) =>
      ids.uuid(`email-thread:${key}`) === threadId && messages.at(-1)?.draft
  );
  const { locale } = store;
  const written = spec?.messages.at(-1)?.body?.[locale];
  if (!spec || !written) return undefined;

  const swaps = commsTables(store)
    .agentApprovals.list((row) => row.answeredAt !== null)
    .sort((a, b) => timeOf(a.answeredAt) - timeOf(b.answeredAt))
    .flatMap(({ followUp, status: answer }) =>
      followUp?.draft?.threadId === threadId
        ? answerSwaps(followUp.draft, answer === 'approved')
        : []
    );
  return {
    id: ids.uuid(`email-message:${spec.key}:${spec.messages.length - 1}`),
    text: swaps.reduce(
      (text, { from, to }) => text.replace(from, () => to),
      createRewriter(DEMO_PACK, locale)?.text(written) ?? written
    ),
    tones: day?.replies[spec.key]?.tones[locale],
  };
}

/** How mail in this thread greets `to`, else how one would. */
function greetingFor(
  store: DemoStore,
  messages: readonly EmailMessageRow[],
  to: EmailContact | undefined
): string {
  const used = messages
    .filter(
      (message) =>
        !message.isDraft &&
        message.from?.email !== to?.email &&
        message.to[0]?.email === to?.email
    )
    .map((message) => splitDraft(message.bodyText ?? '').greeting)
    .findLast(Boolean);
  if (used) return used;

  const de = store.locale === 'de';
  const known = to && knownContact(store, to.email);
  if (!known) return de ? 'Guten Tag,' : 'Hello,';
  if (known.internal) return `${de ? 'Hallo' : 'Hi'} ${known.formal},`;
  return `${de ? 'Guten Tag' : 'Dear'} ${known.formal},`;
}

const writtenDrafts = (store: DemoStore) =>
  store.kv.get<string[]>(EMAIL_KV.draftReplies) ?? [];

/** The thread, where it is in one of the viewer's own inboxes. */
function ownThread(ctx: DemoCtx): EmailThreadRow | undefined {
  const thread = emailTables(ctx.store).threads.get(ctx.params.threadId ?? '');
  const viewer = ctx.store.session.userId ?? '';
  return thread && threadAccess(ctx.store, viewer, thread)?.access === 'OWNER'
    ? thread
    : undefined;
}

async function draftReply(ctx: DemoCtx) {
  const input = await ctx.json<{
    instruction?: string;
    current_draft?: string;
  }>();
  // First, so the reply fits the thread as it is once it is written.
  await delay(DRAFT_REPLY_MS);

  const { store } = ctx;
  const thread = ownThread(ctx);
  if (!thread) return status(404, { error: 'thread_not_found' });
  const messages = threadMessages(store, thread.id);
  const latest = messages.findLast((message) => !message.isDraft);
  if (!latest) return status(409, { error: 'nothing_to_reply' });

  const rewrites = input.current_draft !== undefined;
  const existing = messages.findLast(
    (message) => message.isDraft && message.replyingToId === latest.id
  );
  if (existing && !rewrites)
    return { outcome: 'existing', draft_id: existing.id };

  const link = emailTables(store).links.get(latest.linkId);
  const own = latest.isSent || latest.from?.email === link?.email_address;
  const to = own ? latest.to : [latest.from].filter((from) => from !== null);
  const prepared = own ? undefined : preparedDraft(store, thread.id);
  const tones = prepared?.tones;
  const text = writeReply({
    text: input.current_draft?.trim() || prepared?.text || '',
    prepared: prepared && tones && { text: prepared.text, tones },
    instruction: input.instruction ?? '',
    locale: ctx.locale,
    kind: own ? 'followUp' : 'mail',
    subject: latest.subject ?? '',
    greeting: greetingFor(store, messages, to[0]),
    name: linkDisplayName(link) ?? link?.email_address ?? '',
  });
  if (rewrites) return { outcome: 'rewritten', text };

  const { draft } = saveDraft(store, store.session.userId ?? '', {
    draftId: ctx.ids.fresh(),
    linkId: latest.linkId,
    threadDbId: thread.id,
    replyingToId: latest.id,
    subject: replySubject(latest.subject ?? '', ctx.locale === 'de'),
    to: to.map(({ email, name }) => ({ email, name })),
    bodyHtml: encodeBase64Url(paragraphsHtml(text)),
    bodyText: text,
  });
  store.kv.set(EMAIL_KV.draftReplies, [...writtenDrafts(store), draft.id]);
  emitRefreshEmail('upsert_message', draft.linkId);
  return { outcome: 'created', draft_id: draft.id };
}

function replySubject(subject: string, de: boolean): string {
  return /^(?:re|aw)\s*:/i.test(subject)
    ? subject
    : `${de ? 'AW' : 'Re'}: ${subject}`;
}

defineRoutes('email', (r) => {
  r.post('/email/threads/:threadId/draft-reply', draftReply);

  r.get('/email/threads/:threadId/draft-reply/origins', (ctx) => {
    const thread = ownThread(ctx);
    if (!thread) return status(404, { error: 'thread_not_found' });
    const written = [
      ...writtenDrafts(ctx.store),
      preparedDraft(ctx.store, thread.id)?.id,
    ];
    return {
      origins: threadMessages(ctx.store, thread.id)
        .filter((message) => message.isDraft && written.includes(message.id))
        .map((message) => ({ draft_id: message.id, trigger: 'click' })),
    };
  });
});
