/**
 * Default evaluators for every filter literal of `GraphqlEntityFilterAst`
 * (storage report, Appendix A), per filter key, read from the fields of the
 * schema's `GraphqlSoup*` types. A mapper's own `literals` win; these run
 * before the shared ones (`id`, `owner`, dates, …), so no literal passes
 * unevaluated just because a domain did not write a rule for it.
 */
import type { DemoGraphqlContext } from '../resolvers';
import type { SoupEntity, SoupFilterKey, SoupLiteralEvaluator } from './entities';

type Literals = Record<string, SoupLiteralEvaluator>;

function read(entity: SoupEntity, field: string): unknown {
  if (field in entity) {
    const value = entity[field];
    return typeof value === 'function' ? undefined : value;
  }
  const metadata = entity.metadata;
  if (typeof metadata === 'object' && metadata !== null && field in metadata) {
    return (metadata as Record<string, unknown>)[field];
  }
  return undefined;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function lower(value: unknown): string {
  return str(value).toLocaleLowerCase();
}

function time(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** `GraphqlEmailValue`: `{ partial }`, `{ complete }` or `{ domain }`. */
export function emailValueMatches(address: unknown, value: unknown): boolean {
  const email = lower(address);
  if (!email || typeof value !== 'object' || value === null) return false;
  const match = value as Record<string, unknown>;
  if (typeof match.complete === 'string') return email === match.complete.toLowerCase();
  if (typeof match.domain === 'string') {
    return email.endsWith(`@${match.domain.toLowerCase().replace(/^@/, '')}`);
  }
  if (typeof match.partial === 'string') return email.includes(match.partial.toLowerCase());
  return false;
}

function notificationStates(entity: SoupEntity, context: DemoGraphqlContext): string[] {
  const value =
    typeof entity.notifications === 'function'
      ? entity.notifications({}, context)
      : entity.notifications;
  return list(value).flatMap((item) =>
    typeof item === 'object' && item !== null && typeof (item as { state?: unknown }).state === 'string'
      ? [(item as { state: string }).state]
      : []
  );
}

/** Important: an outstanding (not done) notification, or the field itself. */
function importance(entity: SoupEntity, value: unknown, context: DemoGraphqlContext): boolean {
  const flagged =
    read(entity, 'isImportant') === true ||
    read(entity, 'isSignal') === true ||
    notificationStates(entity, context).some((state) => state !== 'DONE');
  return flagged === Boolean(value);
}

const equals =
  (field: string): SoupLiteralEvaluator =>
  (entity, value) =>
    read(entity, field) === value;

const flag =
  (field: string): SoupLiteralEvaluator =>
  (entity, value) =>
    Boolean(read(entity, field)) === Boolean(value);

function participantIds(entity: SoupEntity): string[] {
  const ids = list(read(entity, 'participantIds')).map(String);
  for (const participant of list(read(entity, 'participants'))) {
    if (typeof participant === 'object' && participant !== null) {
      const record = participant as Record<string, unknown>;
      if (typeof record.userId === 'string') ids.push(record.userId);
      if (typeof record.email === 'string') ids.push(record.email);
    }
  }
  return ids;
}

function eventBound(entity: SoupEntity, which: 'start' | 'end'): number | undefined {
  const value = read(entity, 'time');
  if (typeof value === 'string') return time(value);
  if (typeof value !== 'object' || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const raw =
    record[which] ??
    record[`${which}Time`] ??
    record[`${which}At`] ??
    (which === 'end' ? (record.until ?? record.start) : undefined);
  if (typeof raw === 'object' && raw !== null) {
    const nested = raw as Record<string, unknown>;
    return time(nested.dateTime ?? nested.date ?? nested.value);
  }
  return time(raw);
}

function emailAddresses(entity: SoupEntity, role: 'sender' | 'recipient' | 'cc' | 'bcc'): string[] {
  const addresses: string[] = [];
  if (role === 'sender') addresses.push(str(read(entity, 'senderEmail')));
  for (const field of ['participants', 'senders']) {
    for (const person of list(read(entity, field))) {
      if (typeof person !== 'object' || person === null) continue;
      const record = person as Record<string, unknown>;
      const kind = lower(record.role ?? record.kind ?? record.type);
      const email = str(record.email ?? record.emailAddress);
      if (!email) continue;
      if (field === 'senders' && role === 'sender') addresses.push(email);
      else if (field === 'participants' && (kind === role || (!kind && role === 'recipient'))) {
        addresses.push(email);
      }
    }
  }
  for (const address of list(read(entity, `${role}s`))) addresses.push(str(address));
  return addresses.filter(Boolean);
}

const emailRole =
  (role: 'sender' | 'recipient' | 'cc' | 'bcc'): SoupLiteralEvaluator =>
  (entity, value) =>
    emailAddresses(entity, role).some((address) => emailValueMatches(address, value));

function labelIds(entity: SoupEntity): string[] {
  return list(read(entity, 'labels')).flatMap((label) => {
    if (typeof label !== 'object' || label === null) return [];
    const record = label as Record<string, unknown>;
    return [record.id, record.providerLabelId, record.name].filter(
      (value): value is string => typeof value === 'string'
    );
  });
}

function sourceMetadata(entity: SoupEntity): Record<string, unknown> {
  const value = read(entity, 'sourceMetadata');
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function metadataPeople(entity: SoupEntity, ...fields: string[]): string[] {
  const metadata = sourceMetadata(entity);
  return fields.flatMap((field) =>
    list(metadata[field] ?? (typeof metadata[field] === 'string' ? [metadata[field]] : [])).flatMap(
      (item) => {
        if (typeof item === 'string' || typeof item === 'number') return [String(item)];
        if (typeof item === 'object' && item !== null) {
          const record = item as Record<string, unknown>;
          return [record.id, record.login, record.userId].flatMap((v) =>
            v === undefined || v === null ? [] : [String(v)]
          );
        }
        return [];
      }
    )
  );
}

function metadataValue(entity: SoupEntity, ...fields: string[]): unknown {
  const metadata = sourceMetadata(entity);
  for (const field of fields) if (metadata[field] !== undefined) return metadata[field];
  return undefined;
}

const TYPE_LITERALS: Partial<Record<SoupFilterKey, Literals>> = {
  calendarEventFilter: {
    status: (entity, value) => lower(read(entity, 'status')) === lower(value),
    startsBefore: (entity, value) => {
      const start = eventBound(entity, 'start');
      const bound = time(value);
      return start !== undefined && bound !== undefined && start < bound;
    },
    endsAfter: (entity, value) => {
      const end = eventBound(entity, 'end');
      const bound = time(value);
      return end !== undefined && bound !== undefined && end > bound;
    },
    attendee: (entity, value) =>
      [...participantIds(entity), ...list(read(entity, 'attendees')).map((a) =>
        typeof a === 'object' && a !== null ? str((a as { email?: unknown }).email) : str(a)
      )].some((email) => lower(email) === lower(value)),
    organizer: (entity, value) =>
      lower(read(entity, 'organizer') ?? read(entity, 'organizerEmail')) === lower(value) ||
      lower(read(entity, 'ownerId')).endsWith(lower(value)),
  },
  documentFilter: {
    importance,
    fileAssoc: (entity, value) => lower(read(entity, 'fileType')) === lower(value),
    isEmailAttachment: flag('isEmailAttachment'),
    includeCbmAtmNc: (entity, value, context) =>
      !value || read(entity, 'ownerId') === context.viewerId || notificationStates(entity, context).length > 0,
    subType: (entity, value) => {
      const typename = str((read(entity, 'subType') as { __typename?: unknown } | null)?.__typename);
      return typename.replace(/^Graphql|SubType$/g, '').toUpperCase() === String(value).replace(/_/g, '');
    },
    emailAttachmentParticipant: (entity, value) =>
      Boolean(read(entity, 'isEmailAttachment')) &&
      emailValueMatches(read(entity, 'attachmentFrom'), value),
    shareSource: equals('shareSource'),
  },
  projectFilter: {
    projectId: equals('parentId'),
    importance,
    shareSource: equals('shareSource'),
  },
  chatFilter: {
    projectId: equals('projectId'),
    role: () => true,
    importance,
  },
  emailFilter: {
    sender: emailRole('sender'),
    recipient: emailRole('recipient'),
    cc: emailRole('cc'),
    bcc: emailRole('bcc'),
    subject: (entity, value) => lower(read(entity, 'name') ?? read(entity, 'subject')).includes(lower(value)),
    projectId: equals('projectId'),
    importance: (entity, value) =>
      (read(entity, 'isImportant') === true || read(entity, 'isSignal') === true) === Boolean(value),
    read: flag('isRead'),
    inboxVisible: flag('inboxVisible'),
    shared: (entity, value) => {
      const shared = read(entity, 'isShared') ?? read(entity, 'shared');
      if (typeof shared === 'string') return shared === value;
      return shared !== undefined ? Boolean(shared) === (value !== 'NONE') : true;
    },
    calendarOnly: (entity, value) => Boolean(read(entity, 'hasCalendarInvite') ?? read(entity, 'calendarInvite')) === Boolean(value),
    attachment: (entity, value) => {
      const count = Number(read(entity, 'attachmentCount') ?? list(read(entity, 'attachments')).length);
      const kind = lower(value);
      if (kind === 'none') return count === 0;
      if (!count) return false;
      if (kind === 'any' || !kind) return true;
      return list(read(entity, 'attachments')).some((attachment) =>
        lower((attachment as { mimeType?: unknown })?.mimeType).includes(kind === 'document' ? 'pdf' : kind)
      );
    },
    label: (entity, value) => labelIds(entity).includes(String(value)),
  },
  channelFilter: {
    mention: (entity, value) => {
      const latest = read(entity, 'latestMessage') as { mentions?: unknown } | null;
      return list(latest?.mentions).map(String).includes(String(value));
    },
    organizationId: (entity, value) => String(read(entity, 'organizationId')) === String(value),
    teamId: equals('teamId'),
    sender: (entity, value) => {
      const latest = read(entity, 'latestMessage') as { senderId?: unknown } | null;
      return latest?.senderId === value;
    },
    channelType: (entity, value) => {
      const type = lower(read(entity, 'channelType'));
      const wanted = lower(value);
      if (wanted === 'direct_message') return type === 'direct_message' || type === 'dm';
      return type === wanted || type.startsWith(wanted);
    },
    importance,
    isParticipant: flag('isParticipant'),
  },
  channelThreadFilter: {
    threadId: (entity, value) => entity.id === value || read(entity, 'threadId') === value,
    channelId: equals('channelId'),
    rootSender: equals('senderId'),
    participant: (entity, value) =>
      read(entity, 'senderId') === value || participantIds(entity).includes(String(value)),
    hasReplies: (entity, value) => (Number(read(entity, 'replyCount') ?? 0) > 0) === Boolean(value),
  },
  callFilter: {
    channelId: equals('channelId'),
    speaker: (entity, value) => participantIds(entity).includes(String(value)),
    status: (entity, value) => lower(read(entity, 'status')) === lower(value),
    attended: flag('attended'),
  },
  crmCompanyFilter: {
    hidden: flag('hidden'),
  },
  crmContactFilter: {
    companyId: (entity, value) => read(entity, 'companyId') === value || read(entity, 'parentCompanyId') === value,
    teamId: equals('teamId'),
    email: (entity, value) =>
      lower(read(entity, 'email') ?? read(entity, 'emailAddress')) === lower(value),
    search: (entity, value) =>
      [read(entity, 'name'), read(entity, 'displayName'), read(entity, 'email'), read(entity, 'emailAddress')]
        .map(lower)
        .some((text) => text.includes(lower(value))),
    hidden: flag('hidden'),
  },
  foreignEntityFilter: {
    foreignEntityId: equals('foreignEntityId'),
    foreignEntitySource: (entity, value) => lower(read(entity, 'foreignEntitySource')) === lower(value),
    includesMe: (entity, value, context) =>
      (read(entity, 'storedForId') === context.viewerId ||
        metadataPeople(entity, 'involves', 'participants', 'assignees', 'reviewers').includes(context.viewerId)) ===
      Boolean(value),
  },
  githubPullRequestFilter: {
    repositoryId: (entity, value) => String(metadataValue(entity, 'repositoryId', 'repository_id', 'repoId')) === String(value),
    author: (entity, value) => metadataPeople(entity, 'author', 'authorId', 'user').includes(String(value)),
    status: (entity, value) => lower(metadataValue(entity, 'state', 'status')) === lower(value),
    involves: (entity, value) =>
      metadataPeople(entity, 'author', 'authorId', 'assignees', 'requestedReviewers', 'reviewers', 'involves').includes(String(value)),
    reviewRequested: (entity, value) =>
      metadataPeople(entity, 'requestedReviewers', 'reviewRequested').includes(String(value)),
    draft: (entity, value) => Boolean(metadataValue(entity, 'draft', 'isDraft')) === Boolean(value),
    assignee: (entity, value) => metadataPeople(entity, 'assignees', 'assignee').includes(String(value)),
    label: (entity, value) =>
      list(metadataValue(entity, 'labels')).some(
        (label) => lower(typeof label === 'object' && label ? (label as { name?: unknown }).name : label) === lower(value)
      ),
    reviewStatus: (entity, value) => lower(metadataValue(entity, 'reviewStatus', 'review_status', 'reviewDecision')) === lower(value),
    reviewedBy: (entity, value) => metadataPeople(entity, 'reviewedBy', 'reviewers').includes(String(value)),
  },
  agentSessionFilter: {
    source: (entity, value) => lower(read(entity, 'source')) === lower(value),
    visibility: (entity, value) => lower(read(entity, 'visibility')) === lower(value),
  },
  initiativeFilter: {
    owner: (entity, value) => read(entity, 'ownerId') === value,
    dueBefore: (entity, value) => {
      const due = time(read(entity, 'dueDate') ?? read(entity, 'dueAt'));
      const bound = time(value);
      return due !== undefined && bound !== undefined && due < bound;
    },
    dueAfter: (entity, value) => {
      const due = time(read(entity, 'dueDate') ?? read(entity, 'dueAt'));
      const bound = time(value);
      return due !== undefined && bound !== undefined && due > bound;
    },
  },
  databaseRowFilter: {
    tableId: equals('tableId'),
  },
};

/** The default evaluator of `key` under `filterKey`, if Appendix A names one. */
export function typeLiteral(filterKey: string, key: string): SoupLiteralEvaluator | undefined {
  return TYPE_LITERALS[filterKey as SoupFilterKey]?.[key];
}

type FavoriteLookup = (entity: SoupEntity, context: DemoGraphqlContext) => boolean;

let favoriteLookup: FavoriteLookup | undefined;

/** The domain that stores favorites answers `favoritesOnly` for every type. */
export function registerFavoriteLookup(lookup: FavoriteLookup): void {
  favoriteLookup = lookup;
}

export function isFavoriteEntity(entity: SoupEntity, context: DemoGraphqlContext): boolean {
  return entity.isFavorited === true || Boolean(favoriteLookup?.(entity, context));
}
