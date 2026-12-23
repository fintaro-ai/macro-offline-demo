import { createQueryKeys } from '@lukemorales/query-key-factory';
import type { PreviewViewStandardLabel } from '@service-email/generated/schemas';

export const emailKeys = createQueryKeys('email', {
  all: null,
  settingsOperations: (linkId: string) => ({ queryKey: [linkId] }),
  threadOperations: (threadId: string) => ({ queryKey: [threadId] }),
  messageOperation: (messageId: string) => ({ queryKey: [messageId] }),
  labels: null,
  links: (userId: string | undefined) => ({ queryKey: [userId] }),
  inboxSuggestion: (
    userId: string | undefined,
    session: number | undefined
  ) => ({ queryKey: [userId, session] }),
  userLabels: (userId: string | undefined) => ({ queryKey: [userId] }),
  linksHealthProbe: (userId: string | undefined) => ({ queryKey: [userId] }),
  threads: null,
  thread: (threadId: string) => ({
    queryKey: [threadId],
  }),
  threadReadReceipts: (threadId: string) => ({
    queryKey: ['read-receipts', threadId],
  }),
  messageInbox: (messageId: string | undefined) => ({
    queryKey: ['message-inbox', messageId],
  }),
  composeDraftState: (params: {
    draftId: string;
    threadId: string;
    inboxId?: string;
  }) => ({
    queryKey: ['compose-draft-state', params],
  }),
  senderDomainCounts: (
    domains: readonly string[],
    inboxIds: readonly string[]
  ) => ({
    queryKey: [{ domains, inboxIds }],
  }),
  // The mutation key too, so a view can tell which threads are being written.
  draftReply: (threadId: string) => ({ queryKey: [threadId] }),
  draftReplyOrigins: (threadId: string) => ({ queryKey: [threadId] }),
  scheduledMessages: (linkIds: string[]) => ({
    queryKey: [{ linkIds }],
  }),
  previews: (params: {
    view: PreviewViewStandardLabel;
    limit?: number;
    sort_method?: string;
  }) => ({
    queryKey: [{ infinite: true, ...params }],
  }),
});
