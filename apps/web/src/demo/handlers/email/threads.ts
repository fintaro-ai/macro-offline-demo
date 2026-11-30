import { registerResolvers, type DemoGraphqlContext } from '../../graphql/resolvers';
import { registerSoupEntity, type SoupEntity } from '../../graphql/soup/entities';
import {
  emailTables,
  visibleThreads,
  parseMailView,
  isMemberOfView,
  threadAccess,
  primaryLink,
  type EmailThreadRow,
  type MailView,
  type EmailContact,
} from './model';
import { threadEntity, type ThreadEntityHidden } from './projection';

export function projectThread(
  ctx: DemoGraphqlContext,
  row: EmailThreadRow,
  view: MailView = 'ALL'
) {
  const access = threadAccess(ctx.store, ctx.viewerId, row);
  if (!access) return null;
  return threadEntity(ctx.store, row, {
    view,
    ...access,
    viewerEmail: primaryLink(ctx.store, ctx.viewerId)?.email_address ?? null,
    isFavorited: row.favorited,
  });
}

export function findThread(ctx: DemoGraphqlContext, id: unknown) {
  const thread = emailTables(ctx.store).threads.get(String(id));
  return thread ? projectThread(ctx, thread) : null;
}

function hidden(entity: SoupEntity) {
  return entity as SoupEntity & ThreadEntityHidden;
}

function hasAddress(contacts: EmailContact[], input: unknown) {
  if (!input || typeof input !== 'object') return false;
  const query = input as { complete?: string; domain?: string; partial?: string };
  return contacts.some(({ email }) => {
    const value = email.toLowerCase();
    if (query.complete) return value === query.complete.toLowerCase();
    if (query.domain) return value.split('@').at(-1) === query.domain.toLowerCase();
    return Boolean(query.partial && value.includes(query.partial.toLowerCase()));
  });
}

registerSoupEntity('EMAIL_THREAD', {
  filterKey: 'emailFilter',
  list(ctx, input) {
    const view = parseMailView(input?.emailView);
    return visibleThreads(ctx.store, ctx.viewerId).flatMap(({ thread }) => {
      const entity = projectThread(ctx, thread, view ?? 'ALL');
      if (!entity || (view && !isMemberOfView(view, thread, entity.__facts))) return [];
      return [entity];
    });
  },
  literals: {
    threadId: (e, v) => e.id === v,
    shared: (e, v) => v === 'INCLUDE' || (v === 'ONLY') === hidden(e).__shared,
    read: (e, v) => e.isRead === v,
    inboxVisible: (e, v) => e.inboxVisible === v,
    importance: (e, v) => e.isSignal === v,
    subject: (e, v) =>
      String(e.displayName ?? '')
        .toLowerCase()
        .includes(String(v).toLowerCase()),
    calendarOnly: (e, v) => hidden(e).__facts.hasCalendarAttachment === v,
    label: (e, v) => hidden(e).__viewMessages.some((m) => m.labelIds.includes(String(v))),
    sender: (e, v) =>
      hidden(e).__viewMessages.some((m) => m.from && hasAddress([m.from], v)),
    recipient: (e, v) => hidden(e).__viewMessages.some((m) => hasAddress(m.to, v)),
    cc: (e, v) => hidden(e).__viewMessages.some((m) => hasAddress(m.cc, v)),
    bcc: (e, v) => hidden(e).__viewMessages.some((m) => hasAddress(m.bcc, v)),
  },
  sortValue: (e, method) => (method === 'UPDATED_AT' ? hidden(e).__sortTime : undefined),
});

registerResolvers(
  {
    User: {
      emailThread: (_, args, ctx) =>
        findThread(ctx, (args.input as { threadId: string }).threadId),
      emailFocus: (_, _args, ctx) =>
        visibleThreads(ctx.store, ctx.viewerId)
          .filter(({ thread, shared }) => thread.focus?.isFocus && !shared)
          .map(({ thread }) => projectThread(ctx, thread)),
    },
  },
  'email'
);
