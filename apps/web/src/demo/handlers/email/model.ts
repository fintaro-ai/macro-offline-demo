/**
 * The email domain's store: inbox links (shared `email_links`, REST `Link`
 * rows plus demo extras), threads, messages, labels, sender filters, blocks,
 * send attempts, reminders and uploads. Thread facts the server keeps
 * denormalized (read, Signal, inbox membership, latest timestamps, previews)
 * are derived from the messages on every read, so every write shows up in
 * every list at once.
 */
import type { Link } from '@service-email/generated/schemas/link';
import type { EmailReminderCondition } from '@service-storage/generated/schemas/emailReminderCondition';
import { EMAIL_LINKS_TABLE } from '../../seed/auth';
import type { DemoStore } from '../../store/store';

export const EMAIL_TABLES = {
  links: EMAIL_LINKS_TABLE,
  threads: 'email_threads',
  messages: 'email_messages',
  labels: 'email_labels',
  filters: 'email_filters',
  blocks: 'email_blocks',
  sends: 'email_sends',
  reminders: 'email_reminders',
  uploads: 'email_uploads',
  shares: 'email_thread_shares',
} as const;

export const EMAIL_KV = {
  /** Scripted inbound mail already delivered (keys). */
  scripted: 'email:scripted',
  /** Saved search history and misc. */
  recentSearches: 'email:recent-searches',
  /** The drafts Draft reply wrote (message ids). */
  draftReplies: 'email:draft-replies',
} as const;

/** Mail sent by the system itself; never Signal (§5.4 of the report). */
export const MACRO_NOTIFICATION_DOMAIN = 'macro.com';

export type EmailContact = {
  email: string;
  name: string | null;
  photoUrl: string | null;
};

export type EmailAttachmentRow = {
  /** The existing Drive file, when this attachment is also in the workspace. */
  documentId?: string;
  id: string;
  providerId: string | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  contentId: string | null;
  /** The bytes, as a `data:` URL (uploads and forwards keep theirs). */
  dataUrl: string | null;
  /** Seeded bytes written on request: `pdf:<key>`, `png:<key>`, `ics:<key>`. */
  asset: string | null;
  createdAt: string;
};

export type EmailDraftAttachmentRow = {
  id: string;
  draftId: string;
  fileName: string;
  contentType: string;
  sha: string;
  size: number;
  s3Key: string;
  uploadPending: boolean;
  contentId: string | null;
  isInline: boolean;
  dataUrl: string | null;
};

export type EmailForwardedAttachmentRow = {
  attachmentId: string;
  draftId: string;
  providerAttachmentId: string | null;
  messageProviderId: string;
  filename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  /** The original attachment, whose bytes a forward sends again. */
  sourceAttachmentId: string;
};

export type EmailScheduledStatus =
  | 'PENDING'
  | 'SENDING'
  | 'FAILED'
  | 'UNCONFIRMED';

export type EmailMessageRow = {
  id: string;
  threadId: string;
  linkId: string;
  providerId: string | null;
  subject: string | null;
  snippet: string | null;
  from: EmailContact | null;
  to: EmailContact[];
  cc: EmailContact[];
  bcc: EmailContact[];
  /** When the provider dated it; drafts have none. */
  internalDateTs: string | null;
  sentAt: string | null;
  isRead: boolean;
  isStarred: boolean;
  isSent: boolean;
  isDraft: boolean;
  draftGeneration: number;
  /** Gmail Primary / Outlook Focused: decides Signal without a filter. */
  providerIsPrimary: boolean;
  inJunk: boolean;
  inTrash: boolean;
  /** Provider label ids (`Label_3`, `INBOX`, Outlook category ids). */
  labelIds: string[];
  bodyHtml: string | null;
  bodyText: string | null;
  bodyReplyless: string | null;
  bodyMacro: string | null;
  attachments: EmailAttachmentRow[];
  attachmentsDraft: EmailDraftAttachmentRow[];
  attachmentsForwarded: EmailForwardedAttachmentRow[];
  calendarInvitations: unknown[];
  scheduledSendTime: string | null;
  scheduledSendStatus: EmailScheduledStatus | null;
  replyingToId: string | null;
  /** A draft written in Macro (not synced from the provider). */
  macroDraft: boolean;
  readReceipt: {
    openCount: number;
    firstOpenedAt: string | null;
    lastOpenedAt: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
};

export type EmailFocusCategory =
  | 'CUSTOMER'
  | 'TEAM'
  | 'KNOWN'
  | 'OTHER'
  | 'CALENDAR'
  | 'OUTREACH'
  | 'AUTOMATED'
  | 'LOW_RELEVANCE';

export type EmailFocusRow = {
  isFocus: boolean;
  category: EmailFocusCategory;
  importance: number;
  needsReply: boolean;
  needsFollowUp: boolean;
  classifiedAt: string;
  importanceTrend: 'UP' | 'DOWN' | 'FLAT';
  /** A calendar day (`YYYY-MM-DD`). */
  dueOn: string | null;
};

export type EmailThreadRow = {
  id: string;
  linkId: string;
  /** Macro id of the inbox owner (a shared inbox has its own). */
  ownerId: string;
  providerId: string | null;
  projectId: string | null;
  /** Stored: Done clears it, new inbound mail and reminders set it. */
  inboxVisible: boolean;
  reminderReturnedAt: string | null;
  viewedAt: string | null;
  favorited: boolean;
  focus: EmailFocusRow | null;
  createdAt: string;
  updatedAt: string;
};

export type EmailThreadShareRow = {
  /** `<threadId>:<userId>` */
  id: string;
  threadId: string;
  userId: string;
  accessLevel: 'VIEW' | 'COMMENT' | 'EDIT';
  sharedBy: string;
  createdAt: string;
};

export type EmailLabelRow = {
  id: string;
  linkId: string;
  providerLabelId: string;
  name: string;
  type: 'User' | 'System';
  labelListVisibility: 'LabelShow' | 'LabelShowIfUnread' | 'LabelHide';
  messageListVisibility: 'Show' | 'Hide';
  createdAt: string;
};

export type EmailFilterRow = {
  id: string;
  linkId: string;
  emailAddress: string | null;
  emailDomain: string | null;
  isImportant: boolean;
  createdAt: string;
};

export type EmailBlockRow = {
  id: string;
  linkId: string;
  emailAddress: string;
  createdAt: string;
  /** Messages the block moved to Spam, so Undo can move them back. */
  junkedMessageIds: string[];
};

export type EmailSendStatus =
  | 'ACCEPTED'
  | 'SENDING'
  | 'FAILED'
  | 'DELIVERY_UNCONFIRMED'
  | 'SENT'
  | 'CANCELLED';

export type EmailSendRow = {
  /** The client's attempt id. */
  id: string;
  linkId: string;
  messageId: string;
  threadId: string;
  status: EmailSendStatus;
  sendTime: string | null;
  createdAt: string;
  updatedAt: string;
  restoreBodyHtml: string | null;
  restoreBodyText: string | null;
  restoreBodyMacro: string | null;
};

export type EmailReminderRow = {
  /** The thread id. */
  id: string;
  threadId: string;
  userId: string;
  remindAt: string;
  createdAt: string;
  updatedAt: string;
  /** Set once the reminder has brought the thread back. */
  returnedAt: string | null;
  note: string | null;
  /** When the thread comes back. Seeded rows have none: regardless of replies. */
  condition?: EmailReminderCondition;
  /** The last accepted operation. Seeded rows have none: `updatedAt` stands in. */
  revision?: string;
  /** Whether the thread was in the inbox when it was snoozed, for undo. */
  wasInInbox?: boolean;
};

export type EmailUploadRow = {
  id: string;
  draftId: string;
  fileName: string;
  contentType: string;
  size: number;
  sha: string;
  dataUrl: string | null;
  uploadPending: boolean;
  createdAt: string;
};

export type EmailLinkExtras = {
  /** The name mail from this inbox carries. */
  displayName: string;
  sendAs: { emailAddress: string; displayName: string | null }[];
  /** People who may use a shared inbox besides its own account. */
  delegates: string[];
  draftIsSignal: boolean;
  signatureOnRepliesForwards: boolean;
};

/** A REST link plus the demo's own extras (stripped from REST answers). */
export type EmailLinkRow = Link & { id: string; demo?: EmailLinkExtras };

export function emailTables(store: DemoStore) {
  return {
    links: store.table<EmailLinkRow>(EMAIL_TABLES.links),
    threads: store.table<EmailThreadRow>(EMAIL_TABLES.threads),
    messages: store.table<EmailMessageRow>(EMAIL_TABLES.messages),
    labels: store.table<EmailLabelRow>(EMAIL_TABLES.labels),
    filters: store.table<EmailFilterRow>(EMAIL_TABLES.filters),
    blocks: store.table<EmailBlockRow>(EMAIL_TABLES.blocks),
    sends: store.table<EmailSendRow>(EMAIL_TABLES.sends),
    reminders: store.table<EmailReminderRow>(EMAIL_TABLES.reminders),
    uploads: store.table<EmailUploadRow>(EMAIL_TABLES.uploads),
    shares: store.table<EmailThreadShareRow>(EMAIL_TABLES.shares),
  };
}

// --- indexes -----------------------------------------------------------------

type EmailIndex = {
  version: number;
  messagesByThread: Map<string, EmailMessageRow[]>;
  labelsByProviderId: Map<string, EmailLabelRow>;
};

const INDEXES = new WeakMap<DemoStore, EmailIndex>();
const VERSIONS = new WeakMap<DemoStore, { value: number }>();

function versionOf(store: DemoStore): { value: number } {
  let version = VERSIONS.get(store);
  if (!version) {
    const created = { value: 0 };
    VERSIONS.set(store, created);
    store.on((change) => {
      if (
        change.table === EMAIL_TABLES.messages ||
        change.table === EMAIL_TABLES.labels
      ) {
        created.value += 1;
      }
    });
    version = created;
  }
  return version;
}

function labelKey(linkId: string, providerLabelId: string): string {
  return `${linkId}\u0000${providerLabelId}`;
}

/** Messages by thread (chronological, drafts last) and labels by provider id. */
export function emailIndex(store: DemoStore): EmailIndex {
  const version = versionOf(store).value;
  const cached = INDEXES.get(store);
  if (cached && cached.version === version) return cached;

  const tables = emailTables(store);
  const messagesByThread = new Map<string, EmailMessageRow[]>();
  for (const message of tables.messages.list()) {
    const list = messagesByThread.get(message.threadId);
    if (list) list.push(message);
    else messagesByThread.set(message.threadId, [message]);
  }
  for (const list of messagesByThread.values()) list.sort(compareMessages);

  const labelsByProviderId = new Map<string, EmailLabelRow>();
  for (const label of tables.labels.list()) {
    labelsByProviderId.set(
      labelKey(label.linkId, label.providerLabelId),
      label
    );
  }

  const index = { version, messagesByThread, labelsByProviderId };
  INDEXES.set(store, index);
  return index;
}

export function messageTime(message: EmailMessageRow): number {
  return Date.parse(message.internalDateTs ?? message.updatedAt) || 0;
}

/** Oldest first; drafts (no provider date) after everything else. */
export function compareMessages(
  a: EmailMessageRow,
  b: EmailMessageRow
): number {
  if (a.isDraft !== b.isDraft) return a.isDraft ? 1 : -1;
  return messageTime(a) - messageTime(b) || a.id.localeCompare(b.id);
}

export function threadMessages(
  store: DemoStore,
  threadId: string
): EmailMessageRow[] {
  return emailIndex(store).messagesByThread.get(threadId) ?? [];
}

export function labelOf(
  store: DemoStore,
  linkId: string,
  providerLabelId: string
): EmailLabelRow | undefined {
  return emailIndex(store).labelsByProviderId.get(
    labelKey(linkId, providerLabelId)
  );
}

// --- links ---------------------------------------------------------------------

/** The viewer's own inboxes and the shared inboxes they are a delegate of. */
export function viewerLinks(
  store: DemoStore,
  viewerId: string
): EmailLinkRow[] {
  return emailTables(store)
    .links.list(
      (link) =>
        link.macro_id === viewerId ||
        (link.demo?.delegates ?? []).includes(viewerId)
    )
    .sort((a, b) => {
      const own =
        Number(b.macro_id === viewerId) - Number(a.macro_id === viewerId);
      if (own) return own;
      const primary = Number(b.is_primary) - Number(a.is_primary);
      return primary || a.created_at.localeCompare(b.created_at);
    });
}

export function primaryLink(
  store: DemoStore,
  viewerId: string
): EmailLinkRow | undefined {
  const links = viewerLinks(store, viewerId);
  return (
    links.find((link) => link.is_primary && link.macro_id === viewerId) ??
    links[0]
  );
}

/** The inbox a request names with `X-Email-Link-Id`, else the primary one. */
export function linkFromHeaders(
  store: DemoStore,
  viewerId: string,
  headers: Headers
): EmailLinkRow | undefined {
  const requested = headers.get('x-email-link-id');
  const links = viewerLinks(store, viewerId);
  if (requested) return links.find((link) => link.id === requested);
  return primaryLink(store, viewerId);
}

export function linkDisplayName(link: EmailLinkRow | undefined): string | null {
  return link?.demo?.displayName ?? null;
}

/** REST `Link` without the demo extras. */
export function restLink(link: EmailLinkRow): Link {
  const { demo: _demo, ...rest } = link;
  return {
    ...rest,
    settings: {
      ...rest.settings,
      signature_on_replies_forwards:
        link.demo?.signatureOnRepliesForwards ??
        rest.settings?.signature_on_replies_forwards ??
        false,
    },
  };
}

// --- access ------------------------------------------------------------------------

export type ThreadAccess = 'OWNER' | 'EDIT' | 'COMMENT' | 'VIEW';

/** How the viewer reaches a thread: their inbox (owner) or a share. */
export function threadAccess(
  store: DemoStore,
  viewerId: string,
  thread: EmailThreadRow
): { access: ThreadAccess; shared: boolean } | undefined {
  if (viewerLinks(store, viewerId).some((link) => link.id === thread.linkId)) {
    return { access: 'OWNER', shared: false };
  }
  const share = emailTables(store).shares.get(`${thread.id}:${viewerId}`);
  if (share) return { access: share.accessLevel, shared: true };
  return undefined;
}

/** Every thread the viewer can open, with how they reach it. */
type VisibleThread = {
  thread: EmailThreadRow;
  shared: boolean;
  access: ThreadAccess;
};

export function visibleThreads(
  store: DemoStore,
  viewerId: string
): VisibleThread[] {
  const linkIds = new Set(viewerLinks(store, viewerId).map((link) => link.id));
  const shares = new Map(
    emailTables(store)
      .shares.list((share) => share.userId === viewerId)
      .map((share) => [share.threadId, share])
  );
  return emailTables(store)
    .threads.list()
    .flatMap<VisibleThread>((thread) => {
      if (linkIds.has(thread.linkId)) {
        return [{ thread, shared: false, access: 'OWNER' as const }];
      }
      const share = shares.get(thread.id);
      return share ? [{ thread, shared: true, access: share.accessLevel }] : [];
    });
}

// --- derived facts ------------------------------------------------------------------

export type MailView =
  | 'INBOX'
  | 'DRAFTS'
  | 'SENT'
  | 'ALL'
  | 'STARRED'
  | 'IMPORTANT'
  | 'OTHER'
  | 'SPAM'
  | 'TRASH';

export function parseMailView(value: unknown): MailView | null {
  const views: readonly MailView[] = [
    'INBOX',
    'DRAFTS',
    'SENT',
    'ALL',
    'STARRED',
    'IMPORTANT',
    'OTHER',
    'SPAM',
    'TRASH',
  ];
  return views.find((view) => view === value) ?? null;
}

export type ThreadFacts = {
  messages: EmailMessageRow[];
  isRead: boolean;
  isDraft: boolean;
  hasReceivedMail: boolean;
  isSignal: boolean;
  latestInboundMessageTs: string | null;
  latestOutboundMessageTs: string | null;
  latestNonSpamMessageTs: string | null;
  hasCalendarAttachment: boolean;
  createdAt: string;
  updatedAt: string;
};

function latest(times: (string | null)[]): string | null {
  let best: string | null = null;
  let bestTime = -Infinity;
  for (const time of times) {
    if (!time) continue;
    const value = Date.parse(time);
    if (value > bestTime) {
      best = time;
      bestTime = value;
    }
  }
  return best;
}

export function isInbound(message: EmailMessageRow): boolean {
  return !message.isDraft && !message.isSent;
}

function domainOf(email: string | undefined | null): string {
  return (email ?? '').split('@')[1]?.toLowerCase() ?? '';
}

/**
 * Signal per `crates/email_db_client/src/threads/update.rs`: a present,
 * non-trashed inbound message whose sender an important filter names, or
 * that the provider files as primary while no "not important" rule applies.
 */
export function messageIsSignal(
  message: EmailMessageRow,
  filters: readonly EmailFilterRow[]
): boolean {
  const sender = message.from?.email.toLowerCase() ?? '';
  if (!sender || domainOf(sender) === MACRO_NOTIFICATION_DOMAIN) return false;
  const domain = domainOf(sender);
  const address = filters.find(
    (filter) => filter.emailAddress?.toLowerCase() === sender
  );
  if (address) return address.isImportant;
  const byDomain = filters.find(
    (filter) => filter.emailDomain?.toLowerCase() === domain
  );
  if (byDomain) return byDomain.isImportant;
  return message.providerIsPrimary;
}

export function linkFilters(
  store: DemoStore,
  linkId: string
): EmailFilterRow[] {
  return emailTables(store).filters.list((filter) => filter.linkId === linkId);
}

export function hasCalendarPart(message: EmailMessageRow): boolean {
  return (
    message.calendarInvitations.length > 0 ||
    message.attachments.some(
      (attachment) =>
        attachment.mimeType === 'text/calendar' ||
        attachment.mimeType === 'application/ics' ||
        attachment.filename.toLowerCase().endsWith('.ics')
    )
  );
}

export function deriveThread(
  store: DemoStore,
  thread: EmailThreadRow
): ThreadFacts {
  const messages = threadMessages(store, thread.id);
  const present = messages.filter((message) => !message.inTrash);
  const inbound = present.filter(
    (message) => isInbound(message) && !message.inJunk
  );
  const link = emailTables(store).links.get(thread.linkId);
  const filters = linkFilters(store, thread.linkId);
  const isSignal = inbound.length
    ? inbound.some((message) => messageIsSignal(message, filters))
    : (link?.demo?.draftIsSignal ?? true);

  return {
    messages,
    isRead: inbound.every((message) => message.isRead),
    isDraft: present.some((message) => message.isDraft),
    hasReceivedMail: messages.some(isInbound),
    isSignal,
    latestInboundMessageTs: latest(inbound.map((m) => m.internalDateTs)),
    latestOutboundMessageTs: latest(
      present
        .filter((message) => message.isSent && !message.isDraft)
        .map((message) => message.internalDateTs ?? message.sentAt)
    ),
    latestNonSpamMessageTs: latest(
      present
        .filter((message) => !message.inJunk && !message.isDraft)
        .map((message) => message.internalDateTs)
    ),
    hasCalendarAttachment: present.some(hasCalendarPart),
    createdAt: thread.createdAt,
    updatedAt:
      latest([thread.updatedAt, ...messages.map((m) => m.updatedAt)]) ??
      thread.updatedAt,
  };
}

/** Messages a view shows for this thread (its preview is the newest). */
export function eligibleInView(
  view: MailView,
  message: EmailMessageRow
): boolean {
  switch (view) {
    case 'INBOX':
      return !message.isDraft && !message.inTrash && !message.inJunk;
    case 'SENT':
      return message.isSent && !message.isDraft && !message.inTrash;
    case 'DRAFTS':
      return message.isDraft && !message.inTrash;
    case 'STARRED':
      return message.isStarred && !message.isDraft && !message.inTrash;
    case 'SPAM':
      return message.inJunk;
    case 'TRASH':
      return message.inTrash;
    case 'ALL':
    case 'IMPORTANT':
    case 'OTHER':
      return !message.inJunk && !message.inTrash;
  }
}

export function isMemberOfView(
  view: MailView,
  thread: EmailThreadRow,
  facts: ThreadFacts
): boolean {
  const eligible = facts.messages.some((message) =>
    eligibleInView(view, message)
  );
  if (!eligible) return false;
  if (view === 'INBOX') {
    return (
      thread.inboxVisible &&
      Boolean(facts.latestInboundMessageTs || thread.reminderReturnedAt)
    );
  }
  if (view === 'SENT') return facts.latestOutboundMessageTs !== null;
  if (view === 'IMPORTANT') return facts.isSignal;
  if (view === 'OTHER') return !facts.isSignal;
  return true;
}

/** The newest message the view shows for the thread. */
export function previewMessage(
  view: MailView,
  facts: ThreadFacts
): EmailMessageRow | undefined {
  let best: EmailMessageRow | undefined;
  for (const message of facts.messages) {
    if (!eligibleInView(view, message)) continue;
    if (!best || messageTime(message) >= messageTime(best)) best = message;
  }
  return best;
}

/** The view's sort timestamp (`email-thread-sort.ts` mirrors it). */
export function viewSortTs(
  view: MailView,
  thread: EmailThreadRow,
  facts: ThreadFacts
): string {
  switch (view) {
    case 'SENT':
      return facts.latestOutboundMessageTs ?? facts.updatedAt;
    case 'INBOX':
      return (
        latest([facts.latestInboundMessageTs, thread.reminderReturnedAt]) ??
        facts.updatedAt
      );
    case 'SPAM':
    case 'TRASH': {
      const message = previewMessage(view, facts);
      return message?.internalDateTs ?? message?.updatedAt ?? facts.updatedAt;
    }
    default:
      return facts.latestNonSpamMessageTs ?? facts.updatedAt;
  }
}

// --- text helpers -------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Plain text of HTML (for snippets and `bodyText`). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|[a-z]+);/gi, (entity, name: string) => {
      if (name.startsWith('#'))
        return String.fromCharCode(Number(name.slice(1)));
      return ENTITIES[name.toLowerCase()] ?? entity;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function snippetOf(text: string | null | undefined): string | null {
  if (!text) return null;
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 160 ? `${flat.slice(0, 157)}…` : flat;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Plain text as mail, a blank line between its paragraphs. */
export function paragraphsHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => `<p>${block.split('\n').map(escapeHtml).join('<br>')}</p>`)
    .join('\n');
}

/** `bodyHtml` arrives as base64url (no padding) UTF-8. */
export function decodeBase64Url(
  value: string | null | undefined
): string | null {
  if (value == null) return null;
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    // Not encoded after all: keep what came.
    return value;
  }
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function dataUrlBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  const binary = atob(dataUrl.slice(comma + 1));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function attachmentKind(
  mimeType: string,
  filename: string
): 'PDF' | 'IMAGE' | 'DOCUMENT' | null {
  const type = mimeType.toLowerCase();
  const name = filename.toLowerCase();
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'PDF';
  if (/^image\/(png|jpe?g|gif|webp|svg\+xml)$/.test(type)) return 'IMAGE';
  if (
    type.includes('word') ||
    type.includes('excel') ||
    type.includes('spreadsheet') ||
    type.includes('presentation') ||
    type.includes('powerpoint') ||
    type === 'text/plain' ||
    type === 'text/csv' ||
    /\.(docx?|xlsx?|pptx?|txt|csv)$/.test(name)
  ) {
    return 'DOCUMENT';
  }
  return null;
}
