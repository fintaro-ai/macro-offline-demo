/**
 * The lead-hunt scene's mail writer: six outreach drafts that appear in the
 * viewer's Drafts and grow while two agents type at once. It writes the same
 * mailbox rows the app's own composer would (`saveDraft` of `handlers/email/ops.ts`)
 * and tells open clients with `refresh_email`, as the real backend does.
 * Nothing here ever sends: no `submitSend`, so no `email_sends` row and no
 * `scriptReply` (which only answers a sent mail).
 *
 * Spike S1 (does an open list or reader follow `saveDraft` + `emitRefreshEmail`),
 * result of the static part, 2026-12-09, from the app's code, not yet from a browser:
 * - Mail's list handles `refresh_email` in `features/email-view/queries/use-email-list-refresh.ts`.
 *   Only `upsert_message`, `update_labels`, `delete_message`, `backfill`, `backfill_progress`
 *   and `link_removed` count, for the link the open list belongs to. The list then reads
 *   again through `createVisibleRefresh` with `intervalMs` 5000 (0 only for a finished
 *   backfill): a change after a quiet period refreshes at once, later ones at most every
 *   5 s, and a hidden tab waits until it is visible. So `refresh_email` alone moves a
 *   Drafts row at most about every 5 s: too slow for "a row changes at least every 1.5 s".
 * - The app's normalized GraphQL cache follows `soupUpdates` patches without that throttle
 *   (`variants/bridge-refresh.ts` does exactly this for writes from another document).
 *   `email-surface.ts` exports `draftThreadPatches` / `publishDraftPatches` (a `SoupUpdated`
 *   per draft thread, as the Drafts view lists it) and this writer calls `onFlush` after every
 *   flush with the thread ids, so the wiring (WP-W) passes `publishDraftPatches` there.
 *   Default of the writer: only `refresh_email`, as the spec says.
 * - Ladder (spec S1): L1 Drafts list row snippet grows, with the patches above;
 *   L2 if the browser gate shows the row changes slower than 1.5 s, flush per word
 *   (`minGapMs` 0) and show the list only; L3 the active writer's thread in the reader.
 *   Never open a draft in the composer: it keeps local state and would fight the write.
 * - TO VERIFY IN THE BROWSER GATE: that a `SoupUpdated` patch for an email draft thread
 *   re-renders the open Drafts row (the static read says the cache applies it by id).
 *
 * Spike S4 (Drafts tab deep link and the row selector), from the code: the tab is the
 * `mail` search namespace with `tab: 'drafts'` (`email-route.ts`), the row carries
 * `data-entity-id="<thread id>"` (`features/entity/core/Root.tsx`). `email-surface.ts`
 * has both; the fallback of the spec (open `/mail`, press the Drafts tab once) is
 * `findDraftsTab`.
 */
import { currentUser } from '../handlers/auth/model';
import { emailTables, escapeHtml, primaryLink } from '../handlers/email/model';
import {
  EmailOpError,
  emitRefreshEmail,
  encodeBase64Url,
  saveDraft,
} from '../handlers/email/ops';
import { getDemoStore } from '../store/current';
import type { DemoStore } from '../store/store';
import { leadHuntIds } from './ids';
import type { Lead } from './types';

/** The scene has at most six leads (`Lead.n` is 1..6). */
export const LEAD_COUNT = 6;

/** Fields the agents type into. */
export type EmailField = 'subject' | 'body';

/** The signature that closes a finished draft: a dash line and the viewer's first name. */
export function signatureOf(firstName: string): string {
  return `—\n${firstName}`;
}

export interface EmailWriter {
  /** Removes every lead-hunt draft and thread (deterministic ids); idempotent. */
  purge(): void;
  /** Creates the draft: recipient and an empty subject and body. */
  open(lead: Lead, viewerFirstName: string): void;
  /** Appends typed text (buffered). */
  insert(lead: number, field: EmailField, text: string): void;
  /** Deletes `count` characters from the end (buffered). */
  remove(lead: number, field: EmailField, count: number): void;
  /** Writes the exact final text and the signature, then flushes. Never sends. */
  done(lead: number): void;
  /** Writes everything pending and stops the timer. */
  flushAll(): void;
}

export type EmailWriterOptions = {
  /** The store to write to, read at every write; the page's demo store by default. */
  store?: () => DemoStore;
  /** Quiet time before buffered text is written, ms. */
  flushMs?: number;
  /** Least time between two writes triggered by a word end, ms. */
  minGapMs?: number;
  now?: () => number;
  /** After each write round: the draft threads that changed (for `soupUpdates` patches). */
  onFlush?: (store: DemoStore, threadIds: readonly string[]) => void;
  /** Reports a lead that was skipped (discarded or sent by the visitor), once per lead. */
  onSkip?: (lead: number, reason: string) => void;
};

const DEFAULT_FLUSH_MS = 400;
const DEFAULT_MIN_GAP_MS = 200;
const WORD_END = /[\s.,;:!?)]$/;

type Draft = {
  lead: Lead;
  firstName: string;
  subject: string;
  body: string;
  /** True once `done` ran: the body carries the signature. */
  signed: boolean;
  dirty: boolean;
  skipped: boolean;
  /** The row was written at least once (so a missing row later means the visitor discarded it). */
  created: boolean;
};

/** The viewer's first name, for the signature; empty when nobody is signed in. */
export function viewerFirstName(store: DemoStore): string {
  return currentUser({ store })?.firstName ?? '';
}

function paragraphs(text: string): string {
  return text
    .split('\n')
    .map((line) => (line === '' ? '<p><br></p>' : `<p>${escapeHtml(line)}</p>`))
    .join('');
}

function bodyOf(draft: Draft): string {
  return draft.signed
    ? `${draft.body}\n\n${signatureOf(draft.firstName)}`
    : draft.body;
}

export function createEmailWriter(
  options: EmailWriterOptions = {}
): EmailWriter {
  const storeOf = options.store ?? getDemoStore;
  const flushMs = options.flushMs ?? DEFAULT_FLUSH_MS;
  const minGapMs = options.minGapMs ?? DEFAULT_MIN_GAP_MS;
  const now = options.now ?? Date.now;
  const drafts = new Map<number, Draft>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastFlushAt = Number.NEGATIVE_INFINITY;

  const stopTimer = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
  };

  const skip = (n: number, draft: Draft, reason: string) => {
    if (draft.skipped) return;
    draft.skipped = true;
    draft.dirty = false;
    console.warn(`[demo] lead-hunt draft ${n} skipped: ${reason}`);
    options.onSkip?.(n, reason);
  };

  /** Writes one draft; false when it was skipped. */
  const write = (
    store: DemoStore,
    n: number,
    draft: Draft
  ): string | undefined => {
    if (draft.skipped) return undefined;
    const viewerId = store.session.userId;
    const link = viewerId ? primaryLink(store, viewerId) : undefined;
    if (!viewerId || !link) {
      skip(n, draft, 'no mailbox');
      return undefined;
    }
    const existing = emailTables(store).messages.get(leadHuntIds.draft(n));
    if (draft.created && !existing) {
      // The visitor discarded it: it is not brought back.
      skip(n, draft, 'discarded');
      return undefined;
    }
    if (existing && !existing.isDraft) {
      skip(n, draft, 'sent');
      return undefined;
    }
    const text = bodyOf(draft);
    try {
      saveDraft(store, viewerId, {
        draftId: leadHuntIds.draft(n),
        threadDbId: leadHuntIds.thread(n),
        linkId: link.id,
        subject: draft.subject,
        to: [{ email: draft.lead.email, name: draft.lead.company }],
        bodyText: text,
        bodyHtml: encodeBase64Url(paragraphs(text)),
      });
    } catch (error) {
      if (error instanceof EmailOpError) {
        skip(n, draft, error.code);
        return undefined;
      }
      throw error;
    }
    draft.created = true;
    draft.dirty = false;
    return link.id;
  };

  /** Writes every dirty draft and tells the open clients once per mailbox. */
  const flush = () => {
    stopTimer();
    const store = storeOf();
    const links = new Set<string>();
    const threads: string[] = [];
    for (const [n, draft] of drafts) {
      if (!draft.dirty) continue;
      const link = write(store, n, draft);
      if (!link) continue;
      links.add(link);
      threads.push(leadHuntIds.thread(n));
    }
    lastFlushAt = now();
    for (const link of links) emitRefreshEmail('upsert_message', link);
    if (threads.length > 0) options.onFlush?.(store, threads);
  };

  const schedule = () => {
    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      flush();
    }, flushMs);
  };

  const touch = (draft: Draft, endsWord: boolean) => {
    draft.dirty = true;
    if (endsWord && now() - lastFlushAt >= minGapMs) flush();
    else schedule();
  };

  const typable = (n: number): Draft | undefined => {
    const draft = drafts.get(n);
    return draft && !draft.skipped && !draft.signed ? draft : undefined;
  };

  return {
    purge() {
      stopTimer();
      drafts.clear();
      const store = storeOf();
      const tables = emailTables(store);
      const links = new Set<string>();
      for (let n = 1; n <= LEAD_COUNT; n += 1) {
        const draftId = leadHuntIds.draft(n);
        const threadId = leadHuntIds.thread(n);
        const message = tables.messages.get(draftId);
        const thread = tables.threads.get(threadId);
        if (message) links.add(message.linkId);
        if (thread) links.add(thread.linkId);
        tables.messages.remove(draftId);
        for (const upload of tables.uploads.list(
          (row) => row.draftId === draftId
        )) {
          tables.uploads.remove(upload.id);
        }
        for (const send of tables.sends.list(
          (row) => row.messageId === draftId
        )) {
          tables.sends.remove(send.id);
        }
        tables.threads.remove(threadId);
        tables.reminders.remove(threadId);
      }
      for (const link of links) emitRefreshEmail('delete_message', link);
    },

    open(lead, firstName) {
      const draft: Draft = {
        lead,
        firstName,
        subject: '',
        body: '',
        signed: false,
        dirty: true,
        skipped: false,
        created: false,
      };
      drafts.set(lead.n, draft);
      flush();
    },

    insert(lead, field, text) {
      const draft = typable(lead);
      if (!draft || text === '') return;
      draft[field] += text;
      touch(draft, WORD_END.test(text));
    },

    remove(lead, field, count) {
      const draft = typable(lead);
      if (!draft || count <= 0) return;
      draft[field] = draft[field].slice(
        0,
        Math.max(0, draft[field].length - count)
      );
      touch(draft, false);
    },

    done(lead) {
      const draft = drafts.get(lead);
      if (!draft || draft.skipped) return;
      const locale = storeOf().locale;
      draft.subject = draft.lead.subject[locale];
      draft.body = draft.lead.body[locale];
      draft.signed = true;
      draft.dirty = true;
      flush();
    },

    flushAll() {
      flush();
    },
  };
}
