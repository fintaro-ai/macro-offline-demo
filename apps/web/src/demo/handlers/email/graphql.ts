/**
 * Mail over GraphQL: the inboxes (`emailLinks`), a thread page
 * (`emailThread`), Focus, the send journal (`pendingEmailSends`,
 * `emailSendAttempt`) and every mail mutation (read state, Done, Spam/Trash,
 * labels, drafts, sending and undo).
 */
import { GraphQLError } from 'graphql';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import { registerResolvers } from '../../graphql/resolvers';
import type { DemoStore } from '../../store/store';
import {
  type EmailLinkRow,
  type EmailSendRow,
  emailTables,
  type MailView,
  threadAccess,
  viewerLinks,
} from './model';
import {
  cancelSend,
  deleteDraft,
  EmailOpError,
  emitRefreshEmail,
  markThreadRead,
  requireThread,
  runDueWorkSync,
  type SaveDraftInput,
  type SendInput,
  saveDraft,
  setThreadArchived,
  setThreadFolder,
  setThreadLabel,
  setThreadStarred,
  submitSend,
} from './ops';
import { graphqlMessage, threadEntity } from './projection';
import { isThreadFavorited, threadEntities } from './soup';

function viewerEmail(context: DemoGraphqlContext): string | null {
  return context.viewerId.startsWith('macro|')
    ? context.viewerId.slice('macro|'.length)
    : null;
}

/** Runs a write, turning domain errors into coded GraphQL errors. */
function guarded<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof EmailOpError) {
      throw new GraphQLError(error.message, { extensions: { code: error.code } });
    }
    throw error;
  }
}

export function graphqlEmailLink(link: EmailLinkRow) {
  return {
    __typename: 'GraphqlEmailLink',
    id: link.id,
    macroId: link.macro_id,
    emailAddress: link.email_address,
    photoUrl: link.photo_url ?? null,
    provider: link.provider,
    isSyncActive: link.is_sync_active,
    syncStatus: link.sync_status,
    needsReauth: link.needs_reauth,
    settings: {
      __typename: 'GraphqlEmailLinkSettings',
      signature: link.settings?.signature ?? null,
      signatureOnRepliesForwards:
        link.demo?.signatureOnRepliesForwards ??
        link.settings?.signature_on_replies_forwards ??
        false,
    },
    isPrimary: link.is_primary,
    needsCalendarPermission: link.needs_calendar_permission,
    calendarDisabled: link.calendar_disabled,
    hasCalendarData: link.has_calendar_data,
    createdAt: link.created_at,
    updatedAt: link.updated_at,
    sendAs: (link.demo?.sendAs ?? [
      { emailAddress: link.email_address, displayName: null },
    ]).map((alias) => ({
      __typename: 'GraphqlEmailSendAsAddress',
      emailAddress: alias.emailAddress,
      displayName: alias.displayName,
    })),
    draftIsSignal: link.demo?.draftIsSignal ?? true,
  };
}

/** The thread as GraphQL returns it, for the viewer (null when not visible). */
export function threadForViewer(
  context: DemoGraphqlContext,
  threadId: string,
  view: MailView = 'ALL'
) {
  const store = context.store;
  const thread = emailTables(store).threads.get(threadId);
  if (!thread) return null;
  const access = threadAccess(store, context.viewerId, thread);
  if (!access) return null;
  return threadEntity(store, thread, {
    view,
    access: access.access,
    shared: access.shared,
    viewerEmail: viewerEmail(context),
    isFavorited: isThreadFavorited(store, context.viewerId, thread.id),
  });
}

function requireOwnThread(context: DemoGraphqlContext, threadId: string) {
  const thread = requireThread(context.store, threadId);
  const access = threadAccess(context.store, context.viewerId, thread);
  if (!access) throw new EmailOpError('NOT_FOUND', 'Thread not found');
  return thread;
}

function sendPayload(store: DemoStore, send: EmailSendRow) {
  const message = emailTables(store).messages.get(send.messageId);
  return {
    __typename: 'EmailSendAttemptPayload',
    attemptId: send.id,
    status: send.status,
    sendTime: send.sendTime,
    threadId: send.threadId,
    message: message ? graphqlMessage(store, message) : null,
  };
}

const RECENT_SEND_MS = 10 * 60_000;

registerResolvers(
  {
    User: {
      emailLinks: (_source, _args, context) =>
        viewerLinks(context.store, context.viewerId).map(graphqlEmailLink),
      emailLabels: (_source, _args, context) => {
        const linkIds = new Set(
          viewerLinks(context.store, context.viewerId).map((link) => link.id)
        );
        return emailTables(context.store)
          .labels.list((label) => linkIds.has(label.linkId))
          .map((label) => ({ __typename: 'GraphqlSoupEmailLabel', ...label }));
      },
      emailThread: (_source, args, context) => {
        runDueWorkSync(context.store);
        const input = args.input as { threadId: string };
        return threadForViewer(context, input.threadId);
      },
      emailFocus: (_source, args, context) => {
        const days = typeof args.days === 'number' ? args.days : 30;
        const since = Date.now() - days * 86_400_000;
        return threadEntities(context, 'INBOX', true)
          .filter((entity) => {
            const focus = entity.__row.focus;
            return (
              focus?.isFocus &&
              !entity.__shared &&
              entity.__sortTime >= since
            );
          })
          .sort((a, b) => b.__sortTime - a.__sortTime);
      },
      pendingEmailSends: (_source, _args, context) => {
        runDueWorkSync(context.store);
        const links = new Set(
          viewerLinks(context.store, context.viewerId).map((link) => link.id)
        );
        const now = Date.now();
        const attempts = emailTables(context.store)
          .sends.list(
            (send) =>
              links.has(send.linkId) &&
              (send.status === 'ACCEPTED' ||
                send.status === 'SENDING' ||
                now - Date.parse(send.updatedAt) < RECENT_SEND_MS)
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((send) => ({
            __typename: 'PendingEmailSend',
            linkId: send.linkId,
            attempt: sendPayload(context.store, send),
          }));
        return { __typename: 'PendingEmailSends', attempts, nextCursor: null };
      },
      emailSendAttempt: (_source, args, context) => {
        runDueWorkSync(context.store);
        const input = args.input as { attemptId: string };
        const send = emailTables(context.store).sends.get(input.attemptId);
        return send ? sendPayload(context.store, send) : null;
      },
    },
    Mutation: {
      markEmailThreadSeen: (_source, args, context) =>
        guarded(() => {
          const { threadId } = args.input as { threadId: string };
          requireOwnThread(context, threadId);
          markThreadRead(context.store, threadId, true);
          return threadForViewer(context, threadId);
        }),
      markEmailThreadUnread: (_source, args, context) =>
        guarded(() => {
          const { threadId } = args.input as { threadId: string };
          requireOwnThread(context, threadId);
          markThreadRead(context.store, threadId, false);
          return threadForViewer(context, threadId);
        }),
      setEmailThreadState: (_source, args, context) =>
        guarded(() => {
          const input = args.input as {
            threadId: string;
            field: 'READ' | 'STARRED' | 'TRASHED' | 'JUNK';
            value: boolean;
          };
          requireOwnThread(context, input.threadId);
          if (input.field === 'READ') {
            markThreadRead(context.store, input.threadId, input.value);
          } else if (input.field === 'STARRED') {
            setThreadStarred(context.store, input.threadId, input.value);
          } else {
            setThreadFolder(context.store, input.threadId, input.field, input.value);
          }
          return threadForViewer(context, input.threadId);
        }),
      setEmailThreadFolderStates: (_source, args, context) => {
        const input = args.input as {
          threadIds: string[];
          field: 'JUNK' | 'TRASHED';
          value: boolean;
        };
        return input.threadIds.map((threadId) => {
          try {
            requireOwnThread(context, threadId);
            setThreadFolder(context.store, threadId, input.field, input.value);
            return {
              __typename: 'EmailThreadFolderOutcome',
              threadId,
              error: null,
              effect: threadForViewer(context, threadId),
            };
          } catch (error) {
            return {
              __typename: 'EmailThreadFolderOutcome',
              threadId,
              error: error instanceof Error ? error.message : 'failed',
              effect: null,
            };
          }
        });
      },
      setEmailThreadArchived: (_source, args, context) =>
        guarded(() => {
          const input = args.input as { threadId: string; archived: boolean };
          const thread = requireOwnThread(context, input.threadId);
          setThreadArchived(context.store, input.threadId, input.archived);
          emitRefreshEmail('upsert_message', thread.linkId);
          return threadForViewer(context, input.threadId);
        }),
      setEmailThreadsArchived: (_source, args, context) => {
        const input = args.input as { threadIds: string[]; archived: boolean };
        const failed: string[] = [];
        const threads = input.threadIds.flatMap((threadId) => {
          try {
            requireOwnThread(context, threadId);
            const result = setThreadArchived(context.store, threadId, input.archived);
            if (result.failed) failed.push(threadId);
            const entity = threadForViewer(context, threadId);
            return entity ? [entity] : [];
          } catch {
            failed.push(threadId);
            return [];
          }
        });
        return {
          __typename: 'SetEmailThreadsArchivedPayload',
          threads,
          failedThreadIds: failed,
        };
      },
      updateEmailThreadLabel: (_source, args, context) =>
        guarded(() => {
          const input = args.input as { threadId: string; labelId: string; value: boolean };
          requireOwnThread(context, input.threadId);
          setThreadLabel(context.store, input.threadId, input.labelId, input.value);
          return threadForViewer(context, input.threadId);
        }),
      resolveEmailMessageOperation: (_source, args, context) =>
        guarded(() => {
          const input = args.input as { messageId: string };
          const message = emailTables(context.store).messages.get(input.messageId);
          if (!message) throw new EmailOpError('NOT_FOUND', 'Message not found');
          return threadForViewer(context, message.threadId);
        }),
      saveEmailDraft: (_source, args, context) =>
        guarded(() => {
          const input = args.input as SaveDraftInput;
          const { draft, thread } = saveDraft(context.store, context.viewerId, input);
          return {
            __typename: 'SaveEmailDraftPayload',
            draftId: draft.id,
            draft: graphqlMessage(context.store, draft),
            thread: threadForViewer(context, thread.id),
          };
        }),
      deleteEmailDraft: (_source, args, context) =>
        guarded(() => {
          const input = args.input as { draftId: string };
          const result = deleteDraft(context.store, input.draftId);
          return {
            __typename: 'DeleteEmailDraftPayload',
            draftId: input.draftId,
            deleted: result.deleted,
            threadDeleted: result.threadDeleted,
            threadId: result.threadId,
            thread: result.thread ? threadForViewer(context, result.thread.id) : null,
          };
        }),
      sendEmailAttempt: (_source, args, context) =>
        guarded(() => {
          const input = args.input as SendInput;
          const send = submitSend(context.store, context.viewerId, input);
          return {
            __typename: 'SendEmailAttemptPayload',
            attempt: sendPayload(context.store, send),
            thread: threadForViewer(context, send.threadId),
          };
        }),
      cancelEmailSend: (_source, args, context) =>
        guarded(() => {
          const input = args.input as { attemptId: string };
          const send = cancelSend(context.store, input.attemptId);
          return {
            __typename: 'SendEmailAttemptPayload',
            attempt: sendPayload(context.store, send),
            thread: threadForViewer(context, send.threadId),
          };
        }),
      sendEmailMessage: (_source, args, context) =>
        guarded(() => {
          const input = args.input as { draft: SaveDraftInput; includeSignature?: boolean };
          const send = submitSend(context.store, context.viewerId, {
            attempt: { attemptId: crypto.randomUUID(), linkId: input.draft.linkId ?? '' },
            message: input.draft,
            includeSignature: input.includeSignature,
          });
          return {
            __typename: 'SendEmailMessagePayload',
            messageId: send.messageId,
            threadId: send.threadId,
            linkId: send.linkId,
            sendTime: send.sendTime,
          };
        }),
    },
  },
  'email'
);
