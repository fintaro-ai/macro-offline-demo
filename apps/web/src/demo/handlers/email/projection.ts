/**
 * Store rows → wire shapes: GraphQL (`GraphqlSoupEmailThread`,
 * `GraphqlSoupEmailMessage`, previews, draft state) and REST (`ApiThread`,
 * `ApiMessage`, `Message`). Thread objects are built per request and per
 * mailbox view, because the row a list shows depends on the view.
 */
import { prepareEmailBody } from '@macro-inc/email-renderer';
import type { ApiMessage } from '@service-email/generated/schemas/apiMessage';
import type { ApiThread } from '@service-email/generated/schemas/apiThread';
import type { Message } from '@service-email/generated/schemas/message';
import type { SoupEntity } from '../../graphql/soup/entities';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import {
  deriveThread,
  type EmailContact,
  type EmailMessageRow,
  type EmailThreadRow,
  eligibleInView,
  hasCalendarPart,
  isInbound,
  labelOf,
  type MailView,
  messageTime,
  previewMessage,
  type ThreadAccess,
  type ThreadFacts,
  viewSortTs,
} from './model';

export type GraphqlObject = Record<string, unknown>;

export function contactId(email: string): string {
  return ids.uuid(`email-contact:${email.toLowerCase()}`);
}

function graphqlContact(contact: EmailContact): GraphqlObject {
  return {
    __typename: 'GraphqlSoupEmailContact',
    email: contact.email,
    name: contact.name,
    photoUrl: contact.photoUrl,
  };
}

export function graphqlMessageLabels(
  store: DemoStore,
  message: EmailMessageRow
): GraphqlObject[] {
  return message.labelIds.map((providerLabelId) => ({
    __typename: 'GraphqlSoupEmailMessageLabel',
    providerLabelId,
    name: labelOf(store, message.linkId, providerLabelId)?.name ?? providerLabelId,
  }));
}

export function graphqlMessage(
  store: DemoStore,
  message: EmailMessageRow
): GraphqlObject {
  return {
    __typename: 'GraphqlSoupEmailMessage',
    id: message.id,
    draftGeneration: message.draftGeneration,
    calendarInvitations: message.calendarInvitations,
    operationStatus: null,
    providerId: message.providerId,
    threadId: message.threadId,
    replyingToId: message.replyingToId,
    linkId: message.linkId,
    subject: message.subject,
    snippet: message.snippet,
    internalDateTs: message.internalDateTs,
    sentAt: message.sentAt,
    isRead: message.isRead,
    isStarred: message.isStarred,
    isSent: message.isSent,
    isDraft: message.isDraft,
    hasAttachments:
      message.attachments.length > 0 ||
      message.attachmentsDraft.length > 0 ||
      message.attachmentsForwarded.length > 0,
    scheduledSendTime: message.scheduledSendTime,
    scheduledSendStatus: message.scheduledSendStatus,
    from: message.from ? graphqlContact(message.from) : null,
    to: message.to.map(graphqlContact),
    cc: message.cc.map(graphqlContact),
    bcc: message.bcc.map(graphqlContact),
    labels: graphqlMessageLabels(store, message),
    bodyParsed: message.bodyText,
    bodyText: message.bodyText,
    bodyHtmlSanitized: message.bodyHtml,
    bodyMacro: message.bodyMacro,
    bodyReplyless: message.bodyReplyless,
    preparedBody: ({ version }: { version: number }) => {
      if (version !== 1) return null;
      const sourceLength =
        (message.bodyHtml?.length ?? 0) + (message.bodyReplyless?.length ?? 0);
      const prepared = prepareEmailBody(
        { html: message.bodyHtml, text: message.bodyText, replylessHtml: message.bodyReplyless },
        { images: { remote: 'block' } }
      );
      return {
        version, html: prepared.html, hasTable: prepared.hasTable,
        hasHiddenContent: prepared.hasHiddenContent, imageProxyUrl: null, sourceLength,
      };
    },
    attachments: message.attachments.map((attachment) => ({
      __typename: 'GraphqlSoupEmailMessageAttachment',
      id: attachment.id,
      referenceUrl: null,
      providerId: attachment.providerId,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      sfsId: null,
      contentId: attachment.contentId,
    })),
    attachmentsDraft: message.attachmentsDraft.map((attachment) => ({
      __typename: 'GraphqlSoupEmailDraftAttachment',
      id: attachment.id,
      draftId: attachment.draftId,
      fileName: attachment.fileName,
      contentType: attachment.contentType,
      sha: attachment.sha,
      size: attachment.size,
      s3Key: attachment.s3Key,
      uploadPending: attachment.uploadPending,
      contentId: attachment.contentId,
      isInline: attachment.isInline,
    })),
    attachmentsForwarded: message.attachmentsForwarded.map((attachment) => ({
      __typename: 'GraphqlSoupEmailForwardedAttachment',
      attachmentId: attachment.attachmentId,
      draftId: attachment.draftId,
      providerAttachmentId: attachment.providerAttachmentId,
      messageProviderId: attachment.messageProviderId,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
    })),
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
  };
}

export function previewObject(
  message: EmailMessageRow | undefined
): GraphqlObject | null {
  if (!message) return null;
  return {
    __typename: 'GraphqlMailPreviewMessage',
    id: message.id,
    subject: message.subject,
    snippet: message.snippet,
    isDraft: message.isDraft,
    senderEmail: message.from?.email ?? null,
    senderName: message.from?.name ?? null,
    senderPhotoUrl: message.from?.photoUrl ?? null,
  };
}

/** `GraphqlMailDraftAggregate` over a subset of the thread's messages. */
function draftAggregate(
  thread: EmailThreadRow,
  facts: ThreadFacts,
  messages: EmailMessageRow[]
): GraphqlObject {
  const present = messages.filter((message) => !message.inTrash);
  const inbound = present.filter((m) => isInbound(m) && !m.inJunk);
  const newest = (list: EmailMessageRow[]) =>
    list.reduce<EmailMessageRow | undefined>(
      (best, message) =>
        !best || messageTime(message) >= messageTime(best) ? message : best,
      undefined
    );
  const ts = (list: EmailMessageRow[]) => {
    const message = newest(list);
    return message ? (message.internalDateTs ?? message.updatedAt) : null;
  };
  const preview = newest(present.filter((message) => !message.inJunk));
  return {
    __typename: 'GraphqlMailDraftAggregate',
    messageCount: messages.length,
    inboxVisible: thread.inboxVisible,
    isRead: inbound.every((message) => message.isRead),
    isSignal: facts.isSignal,
    hasCalendarAttachment: present.some(hasCalendarPart),
    latestInboundMessageTs: ts(inbound),
    latestNonSpamMessageTs: ts(
      present.filter((message) => !message.inJunk && !message.isDraft)
    ),
    latestOutboundMessageTs: ts(
      present.filter((message) => message.isSent && !message.isDraft)
    ),
    preview: previewObject(preview),
    previewTs: preview ? (preview.internalDateTs ?? preview.updatedAt) : null,
  };
}

export function mailDraftState(
  thread: EmailThreadRow,
  facts: ThreadFacts
): GraphqlObject {
  const baseline = facts.messages.filter(
    (message) => !(message.isDraft && message.macroDraft)
  );
  const drafts = facts.messages.filter(
    (message) => message.isDraft && message.macroDraft
  );
  return {
    __typename: 'GraphqlMailDraftState',
    baseline: draftAggregate(thread, facts, baseline),
    drafts: drafts.map((draft) => ({
      __typename: 'GraphqlMailDraftEntry',
      id: draft.id,
      macroDraft: true,
      facts: draftAggregate(thread, facts, [...baseline, draft]),
    })),
  };
}

type NotificationFilter = {
  states?: string[] | null;
  eventTypes?: string[] | null;
};

/** An UNSEEN `new_email` for unread inbound mail, SEEN once read. */
function threadNotifications(
  thread: EmailThreadRow,
  facts: ThreadFacts,
  viewerEmail: string | null
): GraphqlObject[] {
  const inbound = facts.messages.filter(
    (message) => isInbound(message) && !message.inTrash && !message.inJunk
  );
  const latestInbound = inbound.at(-1);
  if (!latestInbound) return [];
  const state = !latestInbound.isRead
    ? 'UNSEEN'
    : thread.inboxVisible
      ? 'SEEN'
      : 'DONE';
  const at = latestInbound.internalDateTs ?? latestInbound.updatedAt;
  return [
    {
      __typename: 'GraphqlNotification',
      id: ids.uuid(`email-notification:${latestInbound.id}`),
      eventType: 'new_email',
      entityType: 'EMAIL_THREAD',
      targetEntityType: 'EMAIL_THREAD',
      entityId: thread.id,
      sent: true,
      state,
      createdAt: at,
      viewedAt: latestInbound.isRead ? (thread.viewedAt ?? at) : null,
      updatedAt: at,
      senderId: null,
      metadata: {
        __typename: 'GraphqlNewEmailMetadata',
        sender: latestInbound.from?.name ?? latestInbound.from?.email ?? null,
        toEmail: viewerEmail ?? latestInbound.to[0]?.email ?? '',
        threadId: thread.id,
        subject: latestInbound.subject ?? '',
        snippet: latestInbound.snippet ?? '',
        senderPhotoUrl: latestInbound.from?.photoUrl ?? null,
      },
    },
  ];
}

export type ThreadEntityOptions = {
  view: MailView;
  access: ThreadAccess;
  shared: boolean;
  viewerEmail: string | null;
  isFavorited: boolean;
  /** Properties (tags) the shared property store holds for the thread. */
  properties?: unknown[];
};

/** Hidden fields the Soup mapper reads; GraphQL never selects them. */
export type ThreadEntityHidden = {
  __facts: ThreadFacts;
  __row: EmailThreadRow;
  __shared: boolean;
  __sortTime: number;
  __viewMessages: EmailMessageRow[];
};

/** `GraphqlSoupEmailThread` for one view. */
export function threadEntity(
  store: DemoStore,
  thread: EmailThreadRow,
  options: ThreadEntityOptions
): SoupEntity & ThreadEntityHidden {
  const facts = deriveThread(store, thread);
  const view = options.view;
  const preview = previewMessage(view, facts) ?? facts.messages.at(-1);
  const sortTs = viewSortTs(view, thread, facts);
  const viewMessages = facts.messages.filter((message) =>
    eligibleInView(view, message)
  );
  const visible = facts.messages.filter(
    (message) => !message.inTrash && !message.inJunk
  );
  const nonDraft = visible.filter((message) => !message.isDraft);
  const attachments = nonDraft.flatMap((message) =>
    message.attachments.map((attachment) => ({
      __typename: 'GraphqlSoupEmailAttachment',
      id: attachment.id,
      messageId: message.id,
      providerAttachmentId: attachment.providerId,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      contentId: attachment.contentId,
      createdAt: attachment.createdAt,
    }))
  );
  const labelIds = new Set(visible.flatMap((message) => message.labelIds));
  const labels = options.shared
    ? []
    : [...labelIds].flatMap((providerLabelId) => {
        const label = labelOf(store, thread.linkId, providerLabelId);
        return label ? [{ __typename: 'GraphqlSoupEmailLabel', ...label }] : [];
      });
  const senders = new Map<string, GraphqlObject>();
  // Spam and Trash rows name the senders of their own folder's mail.
  const senderSource = nonDraft.length
    ? nonDraft
    : facts.messages.filter((message) => !message.isDraft);
  for (const message of senderSource) {
    if (!message.from) continue;
    const key = message.from.email.toLowerCase();
    senders.set(key, {
      __typename: 'GraphqlSoupEmailSender',
      contactId: contactId(key),
      linkId: thread.linkId,
      name: message.from.name,
      email: message.from.email,
      sfsPhotoUrl: message.from.photoUrl,
    });
  }
  const participants = new Set<string>();
  for (const message of nonDraft) {
    for (const contact of [
      message.from,
      ...message.to,
      ...message.cc,
    ]) {
      if (contact) participants.add(contact.email.toLowerCase());
    }
  }
  const subject = preview?.subject ?? null;
  const sender = preview?.from ?? null;
  const notifications = threadNotifications(thread, facts, options.viewerEmail);
  const latestContent = [...nonDraft].pop();

  return {
    __typename: 'GraphqlSoupEmailThread',
    id: thread.id,
    entityType: 'EMAIL_THREAD',
    cacheProjection: null,
    displayName: subject,
    metadata: {
      __typename: 'GraphqlEntityMetadata',
      ownerId: thread.ownerId,
      ownerType: null,
      parent: null,
      createdAt: facts.createdAt,
      updatedAt: facts.updatedAt,
      viewedAt: thread.viewedAt,
      deletedAt: null,
    },
    providerId: thread.providerId,
    ownerId: thread.ownerId,
    inboxVisible: thread.inboxVisible,
    name: subject,
    subject,
    snippet: preview?.snippet ?? null,
    senderEmail: sender?.email ?? null,
    senderName: sender?.name ?? null,
    senderPhotoUrl: sender?.photoUrl ?? null,
    isRead: facts.isRead,
    isDraft: preview?.isDraft ?? false,
    isImportant: facts.isSignal,
    isSignal: facts.isSignal,
    projectId: thread.projectId,
    sortTs,
    pagePreview: () => ({
      __typename: 'GraphqlSoupEmailPagePreview',
      sortTs,
      subject,
      snippet: preview?.snippet ?? null,
      isDraft: preview?.isDraft ?? false,
      senderEmail: sender?.email ?? null,
      senderName: sender?.name ?? null,
      senderPhotoUrl: sender?.photoUrl ?? null,
    }),
    createdAt: facts.createdAt,
    updatedAt: facts.updatedAt,
    viewedAt: thread.viewedAt,
    attachmentCount: attachments.length,
    participantCount: participants.size,
    participants: [...senders.values()],
    senders: [...senders.values()],
    attachments,
    labels,
    properties: options.properties ?? [],
    notifications: (args: { filter?: NotificationFilter | null; limit?: number | null }) => {
      const states = args?.filter?.states;
      const eventTypes = args?.filter?.eventTypes;
      const filtered = notifications.filter(
        (notification) =>
          (!states?.length || states.includes(String(notification.state))) &&
          (!eventTypes?.length ||
            eventTypes.includes(String(notification.eventType)))
      );
      return args?.limit ? filtered.slice(0, args.limit) : filtered;
    },
    isFavorited: options.isFavorited,
    viewerPermission: {
      __typename: 'GraphqlAccessLevelPermission',
      accessLevel: options.access,
    },
    activity: [],
    frecencyScore: null,
    linkId: thread.linkId,
    latestInboundMessageTs: facts.latestInboundMessageTs,
    hasReceivedMail: facts.hasReceivedMail,
    reminderReturnedAt: thread.reminderReturnedAt,
    focus:
      thread.focus && !options.shared
        ? { __typename: 'GraphqlEmailThreadFocus', ...thread.focus }
        : null,
    latestOutboundMessageTs: facts.latestOutboundMessageTs,
    latestNonSpamMessageTs: facts.latestNonSpamMessageTs,
    mailDraftState: mailDraftState(thread, facts),
    mailAllPreview: previewObject(
      [...visible].reverse().find((message) => !message.isDraft)
    ),
    mailDraftPreview: previewObject(
      [...facts.messages]
        .reverse()
        .find((message) => message.isDraft && !message.inTrash)
    ),
    mailSentPreview: previewObject(
      [...visible].reverse().find((message) => message.isSent && !message.isDraft)
    ),
    messages: (args: { offset?: number | null; limit?: number | null }) => {
      const offset = Math.max(0, args?.offset ?? 0);
      const limit = Math.max(0, args?.limit ?? 20);
      return facts.messages
        .slice(offset, offset + limit)
        .map((message) => graphqlMessage(store, message));
    },
    latestContentMessage: latestContent
      ? graphqlMessage(store, latestContent)
      : null,
    __facts: facts,
    __row: thread,
    __shared: options.shared,
    __sortTime: Date.parse(sortTs) || 0,
    __viewMessages: viewMessages,
  };
}

// --- REST -----------------------------------------------------------------------

function restContact(contact: EmailContact) {
  return {
    email: contact.email,
    name: contact.name ?? undefined,
    photo_url: contact.photoUrl ?? undefined,
  };
}

function restLabels(store: DemoStore, message: EmailMessageRow) {
  return message.labelIds.map((providerLabelId) => {
    const label = labelOf(store, message.linkId, providerLabelId);
    return {
      created_at: label?.createdAt ?? message.createdAt,
      id: label?.id,
      link_id: message.linkId,
      name: label?.name ?? providerLabelId,
      provider_label_id: providerLabelId,
      label_list_visibility: label?.labelListVisibility,
      message_list_visibility: label?.messageListVisibility,
      type_: label?.type,
    };
  });
}

function restScheduledStatus(message: EmailMessageRow) {
  if (!message.scheduledSendStatus) return null;
  return message.scheduledSendStatus.toLowerCase() as
    | 'pending'
    | 'sending'
    | 'failed'
    | 'unconfirmed';
}

export function restMessage(
  store: DemoStore,
  message: EmailMessageRow
): ApiMessage {
  return {
    attachments: message.attachments.map((attachment) => ({
      db_id: attachment.id,
      provider_id: attachment.providerId ?? undefined,
      filename: attachment.filename,
      mime_type: attachment.mimeType,
      size_bytes: attachment.sizeBytes,
      content_id: attachment.contentId ?? undefined,
    })),
    attachments_draft: message.attachmentsDraft.map((attachment) => ({
      id: attachment.id,
      draft_id: attachment.draftId,
      file_name: attachment.fileName,
      content_type: attachment.contentType,
      sha: attachment.sha,
      size: attachment.size,
      s3_key: attachment.s3Key,
      upload_pending: attachment.uploadPending,
      content_id: attachment.contentId ?? undefined,
      is_inline: attachment.isInline,
    })),
    attachments_forwarded: message.attachmentsForwarded.map((attachment) => ({
      attachment_id: attachment.attachmentId,
      draft_id: attachment.draftId,
      provider_attachment_id: attachment.providerAttachmentId ?? undefined,
      message_provider_id: attachment.messageProviderId,
      filename: attachment.filename ?? undefined,
      mime_type: attachment.mimeType ?? undefined,
      size_bytes: attachment.sizeBytes ?? undefined,
    })),
    bcc: message.bcc.map(restContact),
    body_html_sanitized: message.bodyHtml ?? undefined,
    body_macro: message.bodyMacro ?? undefined,
    body_replyless: message.bodyReplyless ?? undefined,
    body_text: message.bodyText ?? undefined,
    calendar_invitations: message.calendarInvitations as ApiMessage['calendar_invitations'],
    cc: message.cc.map(restContact),
    created_at: message.createdAt,
    db_id: message.id,
    draft_generation: message.draftGeneration,
    from: message.from ? restContact(message.from) : undefined,
    has_attachments:
      message.attachments.length > 0 || message.attachmentsDraft.length > 0,
    internal_date_ts: message.internalDateTs ?? undefined,
    is_draft: message.isDraft,
    is_read: message.isRead,
    is_sent: message.isSent,
    is_starred: message.isStarred,
    labels: restLabels(store, message),
    link_id: message.linkId,
    provider_id: message.providerId ?? undefined,
    replying_to_id: message.replyingToId ?? undefined,
    scheduled_send_status: restScheduledStatus(message),
    scheduled_send_time: message.scheduledSendTime ?? undefined,
    sent_at: message.sentAt ?? undefined,
    snippet: message.snippet ?? undefined,
    subject: message.subject ?? undefined,
    thread_db_id: message.threadId,
    to: message.to.map(restContact),
    updated_at: message.updatedAt,
  } as ApiMessage;
}

/** `Message` (the Scheduled tab's REST rows). */
export function restPlainMessage(
  store: DemoStore,
  message: EmailMessageRow
): Message {
  const api = restMessage(store, message);
  return {
    attachments: api.attachments,
    attachments_draft: api.attachments_draft,
    attachments_forwarded: api.attachments_forwarded,
    bcc: api.bcc,
    body_html_sanitized: api.body_html_sanitized,
    body_macro: api.body_macro,
    body_text: api.body_text,
    cc: api.cc,
    created_at: api.created_at,
    db_id: api.db_id,
    from: api.from,
    has_attachments: api.has_attachments,
    internal_date_ts: api.internal_date_ts,
    is_draft: api.is_draft,
    is_read: api.is_read,
    is_sent: api.is_sent,
    is_starred: api.is_starred,
    labels: api.labels,
    link_id: api.link_id,
    provider_id: api.provider_id,
    replying_to_id: api.replying_to_id,
    scheduled_send_time: api.scheduled_send_time,
    sent_at: api.sent_at,
    snippet: api.snippet,
    subject: api.subject,
    thread_db_id: api.thread_db_id,
    to: api.to,
    updated_at: api.updated_at,
  } as Message;
}

export function restThread(
  store: DemoStore,
  thread: EmailThreadRow,
  access: ThreadAccess,
  offset: number,
  limit: number
): ApiThread {
  const facts = deriveThread(store, thread);
  return {
    access_level: access.toLowerCase() as ApiThread['access_level'],
    created_at: facts.createdAt,
    db_id: thread.id,
    has_received_mail: facts.hasReceivedMail,
    inbox_visible: thread.inboxVisible,
    is_read: facts.isRead,
    latest_inbound_message_ts: facts.latestInboundMessageTs ?? undefined,
    latest_non_spam_message_ts: facts.latestNonSpamMessageTs ?? undefined,
    latest_outbound_message_ts: facts.latestOutboundMessageTs ?? undefined,
    link_id: thread.linkId,
    messages: facts.messages
      .slice(offset, offset + limit)
      .map((message) => restMessage(store, message)),
    project_id: thread.projectId ?? undefined,
    provider_id: thread.providerId ?? undefined,
    updated_at: facts.updatedAt,
  } as ApiThread;
}
