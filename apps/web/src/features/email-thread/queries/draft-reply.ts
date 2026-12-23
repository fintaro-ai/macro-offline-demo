import { aiUsageErrorResponseHandler } from '@app/lib/service-clients/ai-usage-limit';
import { SERVER_HOSTS } from '@core/constant/servers';
import { fetchWithToken } from '@core/util/fetchWithToken';
import { throwOnErr } from '@core/util/result';
import { Telemetry } from '@macro-inc/observability';
import { queryClient } from '@queries/client';
import { emailKeys } from '@queries/email/keys';
import { useMutationState } from '@queries/mutation-state';
import { queryOptions, useMutation, useQuery } from '@tanstack/solid-query';
import type { Accessor } from 'solid-js';

// The email service's Draft reply routes. This repository's generated client
// predates them, so their shapes stand here until it is generated again.

/** Optional guidance from the instruction row. */
export type DraftReplyInput = {
  /**
   * The composer's text to rewrite, unsaved edits included. With it the
   * answer is text for the composer, and nothing is saved.
   */
  current_draft?: string;
  /** What the reply should say; empty lets the writer decide. */
  instruction?: string;
};

export type DraftReplyResponse = {
  /** The draft saved or found. */
  draft_id?: string | null;
  outcome: 'created' | 'rewritten' | 'existing' | 'skipped';
  /** Replacement body for a rewrite. */
  text?: string | null;
};

/** The reply drafts Macro wrote in a thread. */
export type DraftReplyOrigins = { origins: { draft_id: string }[] };

const draftReplyUrl = (threadId: string) =>
  `${SERVER_HOSTS['email-service']}/email/threads/${encodeURIComponent(threadId)}/draft-reply`;

const draftReplyOriginsOptions = (threadId: string, enabled: boolean) =>
  queryOptions({
    queryKey: emailKeys.draftReplyOrigins(threadId).queryKey,
    queryFn: () =>
      throwOnErr(() =>
        fetchWithToken<DraftReplyOrigins>(`${draftReplyUrl(threadId)}/origins`)
      ),
    select: (data) => data.origins,
    enabled,
  });

/**
 * The reply drafts Macro wrote in a thread. Read once per open thread and
 * after a draft is written; it never polls.
 */
export function useDraftReplyOriginsQuery(
  threadId: Accessor<string>,
  enabled: Accessor<boolean>
) {
  return useQuery(() =>
    draftReplyOriginsOptions(threadId(), enabled() && !!threadId())
  );
}

/**
 * Write a reply draft to the thread's latest message, or new text for the
 * composer's draft. One trace runs from the click to the saved draft; the
 * thread and its origins read again after, so the reply box opens with it.
 * The thread is the one given at the click, even if the view has moved on by
 * the time it settles.
 */
export function useDraftReplyMutation(threadId: Accessor<string>) {
  return useMutation(() => ({
    mutationKey: emailKeys.draftReply(threadId()).queryKey,
    // A lost connection fails it, with the instruction kept, and never holds
    // it back to write a reply nobody waits for any more.
    networkMode: 'always' as const,
    mutationFn: async (args: {
      threadId: string;
      refetchThread: () => Promise<unknown>;
      input: DraftReplyInput;
    }) =>
      Telemetry.span('email.draft_reply', async (span) => {
        span.setAttr('email.thread_id', args.threadId);
        span.setAttr(
          'email.draft_reply.instruction_length',
          args.input.instruction?.length ?? 0
        );
        span.setAttr(
          'email.draft_reply.current_draft_length',
          args.input.current_draft?.length ?? 0
        );
        const result = await throwOnErr(() =>
          fetchWithToken<DraftReplyResponse, 'AI_USAGE_LIMIT' | 'HTTP_ERROR'>(
            draftReplyUrl(args.threadId),
            {
              method: 'POST',
              body: JSON.stringify(args.input),
              headers: { 'Content-Type': 'application/json' },
              trace: { parentSpan: span },
              errorResponseHandler: aiUsageErrorResponseHandler,
            }
          )
        );
        span.setAttr('email.draft_reply.outcome', result.outcome);
        if (result.outcome === 'rewritten') return result;
        await Promise.all([
          args.refetchThread(),
          queryClient.invalidateQueries({
            queryKey: emailKeys.draftReplyOrigins(args.threadId).queryKey,
          }),
        ]);
        return result;
      }),
  }));
}

const PENDING_DRAFT_REPLIES = {
  filters: {
    mutationKey: emailKeys.draftReply._def,
    status: 'pending' as const,
  },
  select: (mutation: { options: { mutationKey?: readonly unknown[] } }) =>
    mutation.options.mutationKey?.[emailKeys.draftReply._def.length],
};

/**
 * Whether a Draft reply is being written for the thread, from any view. It
 * reads every pending Draft reply and picks the current thread's, so a view
 * that changes thread follows it at once.
 */
export function useDraftReplyWriting(threadId: Accessor<string>) {
  const pending = useMutationState(() => PENDING_DRAFT_REPLIES);
  return () => !!threadId() && pending().includes(threadId());
}
