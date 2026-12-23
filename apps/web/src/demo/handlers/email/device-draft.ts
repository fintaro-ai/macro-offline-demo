/**
 * The composer's own copy of a mail draft. Once someone types in a draft the
 * composer keeps it on the device (`@queries/email/local-drafts`) and shows
 * that copy rather than the stored one, and an open composer keeps what it
 * loaded. Demo work that changes a stored draft therefore changes the copy too
 * and lets an open composer read it again.
 */
import { decodeBase64Url, type EmailMessageRow } from './model';
import { encodeBase64Url } from './ops';

type LocalDrafts = typeof import('@queries/email/local-drafts');

/** A copy of the stored draft, for a composer that has none of its own yet. */
async function copyStoredDraft(drafts: LocalDrafts, draft: EmailMessageRow) {
  const session = await drafts.emailStorageSession();
  const local = await drafts.localDraftStore.save(session, {
    key: draft.id,
    draftId: draft.id,
    serverDraftId: draft.id,
    threadId: draft.threadId,
    serverThreadId: draft.threadId,
    accountId: session.accountId,
    generation: await drafts.localDraftStore.generation(session, draft.id),
    expectedRevision: 0,
    status: 'synced',
    inboxId: draft.linkId,
    senderEmail: draft.from?.email,
    attachments: [],
    content: {
      draft_generation: draft.draftGeneration,
      subject: draft.subject ?? '',
      to: draft.to.map(({ email, name }) => ({ email, name })),
      cc: draft.cc.map(({ email, name }) => ({ email, name })),
      bcc: draft.bcc.map(({ email, name }) => ({ email, name })),
      replying_to_id: draft.replyingToId,
      thread_db_id: draft.threadId,
      body_html: draft.bodyHtml && encodeBase64Url(draft.bodyHtml),
      body_text: draft.bodyText,
      body_macro: draft.bodyMacro,
    },
  });
  // The store holds this text already, so there is nothing to send.
  await drafts.localDraftStore.update(session, local.key, (copy) => ({
    ...copy,
    status: 'synced',
    acknowledgedRevision: copy.revision,
  }));
  return local;
}

/** Applies `swap` to the texts of the device's own copy. */
async function rewriteCopy(
  drafts: LocalDrafts,
  key: string,
  swap: (text: string) => string
): Promise<void> {
  const text = (value: string | null | undefined) => value && swap(value);
  await drafts.localDraftStore.update(
    await drafts.emailStorageSession(),
    key,
    (copy) => {
      const html = decodeBase64Url(copy.content.body_html);
      return {
        ...copy,
        content: {
          ...copy.content,
          body_html: html && encodeBase64Url(swap(html)),
          body_text: text(copy.content.body_text),
          body_macro: text(copy.content.body_macro),
        },
      };
    }
  );
}

/** Drops the device's own copy, so that a composer reads the stored draft. */
export async function forgetDeviceDraft(draftId: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const drafts = await import('@queries/email/local-drafts');
  await drafts.flushLocalDrafts();
  await drafts.forgetLocalDraft(draftId);
  // The device retires a forgotten draft; the stored one is still in use.
  await drafts.reviveLocalDraft(draftId);
}

/** Brings the device in step with `draft`, as just stored after `swap`. */
export async function rewriteDeviceDraft(
  draft: EmailMessageRow,
  swap: (text: string) => string
): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const [drafts, { publishDraftRestoration }] = await Promise.all([
    import('@queries/email/local-drafts'),
    import('@queries/email/draft-lifecycle-events'),
  ]);
  await drafts.flushLocalDrafts();
  const own = await drafts.readLocalDraft(draft.id);
  if (own) await rewriteCopy(drafts, own.key, swap);
  const local = own ?? (await copyStoredDraft(drafts, draft));
  publishDraftRestoration({
    draftId: local.serverDraftId ?? local.draftId,
    inboxId: local.inboxId,
    restoration: {
      originalDraftId: local.draftId,
      threadId: draft.threadId,
      replyingToId: draft.replyingToId,
      includeSignature: local.content.include_signature,
    },
  });
}
