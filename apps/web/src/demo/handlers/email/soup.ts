/**
 * Email threads in Soup: every mail list (Signal, Noise, Drafts, Sent, All,
 * Archived, Shared, Spam, Trash, labels, saved views, search hits) is a Soup
 * query whose `emailView` picks the mailbox and the row each thread shows.
 * Literal semantics follow `crates/email/src/outbound/email_pg_repo/dynamic/filters.rs`.
 */
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import {
  registerSoupEntity,
  type SoupEntity,
  type SoupListInput,
} from '../../graphql/soup/entities';
import type { DemoStore } from '../../store/store';
import {
  attachmentKind,
  type EmailContact,
  type EmailMessageRow,
  isMemberOfView,
  type MailView,
  parseMailView,
  type ThreadFacts,
  visibleThreads,
} from './model';
import { runDueWorkSync } from './ops';
import { type ThreadEntityHidden, threadEntity } from './projection';

/** The Drive domain keeps favorites for every entity type. */
const FAVORITES_TABLE = 'drive_favorites';

export function isThreadFavorited(
  store: DemoStore,
  viewerId: string,
  threadId: string
): boolean {
  return Boolean(
    store
      .table<{ id: string }>(FAVORITES_TABLE)
      .get(`${viewerId}|EMAIL_THREAD|${threadId}`)
  );
}

function viewerEmail(context: DemoGraphqlContext): string | null {
  return context.viewerId.startsWith('macro|')
    ? context.viewerId.slice('macro|'.length)
    : null;
}

type ThreadEntity = SoupEntity & ThreadEntityHidden;

/** Thread entities for one view; `members` keeps only the view's threads. */
export function threadEntities(
  context: DemoGraphqlContext,
  view: MailView,
  members: boolean
): ThreadEntity[] {
  const store = context.store;
  const email = viewerEmail(context);
  return visibleThreads(store, context.viewerId).flatMap(
    ({ thread, shared, access }) => {
      const entity = threadEntity(store, thread, {
        view,
        access,
        shared,
        viewerEmail: email,
        isFavorited: isThreadFavorited(store, context.viewerId, thread.id),
      }) as ThreadEntity;
      if (members && !isMemberOfView(view, thread, entity.__facts)) return [];
      return [entity];
    }
  );
}

let lastDueCheck = 0;

function listThreads(
  context: DemoGraphqlContext,
  input: SoupListInput | undefined
): readonly SoupEntity[] {
  // Sends past their undo window and reminders that came due, on demand.
  if (Date.now() - lastDueCheck > 1_000) {
    lastDueCheck = Date.now();
    runDueWorkSync(context.store);
  }

  if (!input) {
    // Lookups by id and the search corpus: every thread, with Spam and Trash
    // marked deleted so search leaves them out (lookups still find them).
    return threadEntities(context, 'ALL', false).map((entity) => {
      const facts = entity.__facts;
      const removed = facts.messages.every(
        (message) => message.inJunk || message.inTrash
      );
      return removed ? { ...entity, deletedAt: facts.updatedAt } : entity;
    });
  }
  if (context.soupRestriction) {
    return threadEntities(context, parseMailView(input.emailView) ?? 'ALL', false);
  }
  return threadEntities(context, parseMailView(input.emailView) ?? 'INBOX', true);
}

// --- literals -------------------------------------------------------------------------

type EmailValue = { partial?: string | null; complete?: string | null; domain?: string | null };

function contactMatches(contact: EmailContact, value: EmailValue): boolean {
  const address = contact.email.toLowerCase();
  if (value.complete) return address === value.complete.toLowerCase();
  if (value.domain) {
    const domain = value.domain.toLowerCase().replace(/^@/, '');
    return address.endsWith(`@${domain}`) || address.endsWith(`.${domain}`);
  }
  if (value.partial) {
    const needle = value.partial.toLowerCase();
    return (
      address.includes(needle) ||
      (contact.name ?? '').toLowerCase().includes(needle)
    );
  }
  return false;
}

function participantLiteral(pick: (message: EmailMessageRow) => EmailContact[]) {
  return (entity: SoupEntity, value: unknown) => {
    if (typeof value !== 'object' || value === null) return false;
    const messages = (entity as ThreadEntity).__viewMessages;
    return messages.some((message) =>
      pick(message).some((contact) => contactMatches(contact, value as EmailValue))
    );
  };
}

function facts(entity: SoupEntity): ThreadFacts {
  return (entity as ThreadEntity).__facts;
}

function matchesDate(value: unknown, literal: unknown): boolean {
  if (typeof value !== 'string' || typeof literal !== 'object' || literal === null) {
    return false;
  }
  const time = Date.parse(value);
  const bounds = literal as Record<string, string | undefined>;
  const at = (key: string) => (bounds[key] ? Date.parse(bounds[key]!) : undefined);
  const gt = at('gt');
  const lt = at('lt');
  const gte = at('gte');
  const lte = at('lte');
  if (gt !== undefined && !(time > gt)) return false;
  if (lt !== undefined && !(time < lt)) return false;
  if (gte !== undefined && !(time >= gte)) return false;
  if (lte !== undefined && !(time <= lte)) return false;
  return true;
}

registerSoupEntity('EMAIL_THREAD', {
  filterKey: 'emailFilter',
  list: listThreads,
  literals: {
    sender: participantLiteral((message) => (message.from ? [message.from] : [])),
    recipient: participantLiteral((message) => message.to),
    cc: participantLiteral((message) => message.cc),
    bcc: participantLiteral((message) => message.bcc),
    subject: (entity, value) => {
      const needle = String(value).toLowerCase();
      return (entity as ThreadEntity).__viewMessages.some((message) =>
        (message.subject ?? '').toLowerCase().includes(needle)
      );
    },
    threadId: (entity, value) => entity.id === value,
    owner: (entity, value) => entity.linkId === value,
    projectId: (entity, value) => entity.projectId === value,
    importance: (entity, value) => facts(entity).isSignal === value,
    read: (entity, value) => facts(entity).isRead === value,
    inboxVisible: (entity, value) => entity.inboxVisible === value,
    shared: (entity, value) => {
      const shared = (entity as ThreadEntity).__shared;
      if (value === 'EXCLUDE') return !shared;
      if (value === 'ONLY') return shared;
      return true;
    },
    calendarOnly: (entity, value) =>
      facts(entity).hasCalendarAttachment === Boolean(value),
    attachment: (entity, value) =>
      facts(entity).messages.some(
        (message) =>
          !message.isDraft &&
          !message.inTrash &&
          message.attachments.some(
            (attachment) =>
              attachmentKind(attachment.mimeType, attachment.filename) === value
          )
      ),
    label: (entity, value) => {
      if ((entity as ThreadEntity).__shared) return false;
      const labels = entity.labels as { id: string }[] | undefined;
      return (labels ?? []).some((label) => label.id === value);
    },
    createdAt: (entity, value) => matchesDate(entity.createdAt, value),
    // `ua` is the view's sort timestamp.
    updatedAt: (entity, value) => matchesDate(entity.sortTs, value),
    viewedAt: (entity, value) => matchesDate(entity.viewedAt, value),
  },
  sortValue: (entity, method) => {
    const sortTime = (entity as ThreadEntity).__sortTime;
    if (method === 'UPDATED_AT' || method === 'PROPERTY') return sortTime;
    if (method === 'NOTIFIED_AT') {
      return facts(entity).latestInboundMessageTs
        ? Date.parse(facts(entity).latestInboundMessageTs!)
        : sortTime;
    }
    if (method === 'VIEWED_UPDATED') {
      const viewed = entity.viewedAt ? Date.parse(String(entity.viewedAt)) : 0;
      return Math.max(viewed, sortTime) || null;
    }
    return undefined;
  },
});
