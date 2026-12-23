import { bootHousePersona } from '@app/demo/agent/persona/current';
import { DEMO_MODE } from '@app/demo/mode';
import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { enableEmailDraftReply } from '@core/constant/featureFlags';
import { useUserId } from '@core/context/user';
import { createBrowserOfflineSignal } from '@core/util/connectivity';
import { fireAndForget } from '@core/util/fireAndForget';
import { catchToResult } from '@core/util/result';
import { queryReadyGate } from '@queries/gate';
import {
  type Accessor,
  createEffect,
  createSignal,
  type JSX,
  onCleanup,
  Show,
} from 'solid-js';
import { DraftOriginBar } from '../suggestions/components/draft-origin-bar';
import type {
  DraftReplyState,
  EmailThreadDraftReply,
} from './context/email-thread-view-context';
import {
  useDraftReplyMutation,
  useDraftReplyOriginsQuery,
  useDraftReplyWriting,
} from './queries/draft-reply';

/**
 * Draft reply for one thread view, over its queries. `owned` is whether the
 * thread is in one of the person's own inboxes; `refresh` reads the thread
 * again so a saved draft reaches its reply box.
 */
export function createDraftReplyAdapter(options: {
  threadId: Accessor<string>;
  owned: Accessor<boolean>;
  refresh: () => Promise<void>;
}) {
  const userId = useUserId();
  let mounted = true;
  onCleanup(() => {
    mounted = false;
  });
  // A demo kit's own AI signs its drafts by name.
  const author = DEMO_MODE ? bootHousePersona()?.name : undefined;
  const flag = useFeatureFlag(enableEmailDraftReply);
  const available = () => flag().enabled && options.owned();
  const origins = useDraftReplyOriginsQuery(options.threadId, available);
  const mutation = useDraftReplyMutation(options.threadId);
  const writing = useDraftReplyWriting(options.threadId);
  // The demo answers in the page, so it writes without a connection too.
  const offline = DEMO_MODE ? () => false : createBrowserOfflineSignal();
  const [saved, setSaved] = createSignal<readonly string[]>([]);
  const ready = () => available() && !writing() && !offline();

  const origin = (draftId: string) =>
    queryReadyGate(origins)
      ? origins.data.find((found) => found.draft_id === draftId)
      : undefined;

  const [requestState, setRequestState] = createSignal<{
    threadId: string;
    userId: string | undefined;
    state: DraftReplyState;
  }>();
  const state = (): DraftReplyState => {
    const request = requestState();
    if (
      !request ||
      request.threadId !== options.threadId() ||
      request.userId !== userId()
    )
      return { phase: 'closed' };
    return request.state;
  };
  const setState = (state: DraftReplyState) =>
    setRequestState({ threadId: options.threadId(), userId: userId(), state });

  /** Whether the view still shows what it showed now, for a late answer. */
  const captureView = () => {
    const threadId = options.threadId();
    const user = userId();
    return () =>
      mounted && options.threadId() === threadId && userId() === user;
  };

  const submit = (instruction: string) => {
    if (!ready()) return;
    const current = captureView();
    setState({ phase: 'writing', instruction });
    mutation.mutate(
      {
        threadId: options.threadId(),
        refetchThread: options.refresh,
        input: { instruction },
      },
      {
        onSuccess: (result) => {
          if (!current()) return;
          setState({ phase: 'closed' });
          const draftId = result.draft_id;
          if (result.outcome !== 'skipped' && draftId)
            setSaved((ids) => [...ids, draftId]);
          if (result.outcome === 'existing')
            toast.alert(t('emailThread.draftReplyExists'));
        },
        onError: () => {
          if (current()) setState({ phase: 'error', instruction });
        },
      }
    );
  };

  const rewrite = async (instruction: string, currentDraft: string) => {
    if (!ready()) return;
    const current = captureView();
    const result = await catchToResult(() =>
      mutation.mutateAsync({
        threadId: options.threadId(),
        refetchThread: options.refresh,
        input: { instruction, current_draft: currentDraft },
      })
    );
    // An older email service may ignore the optional request body. Never
    // replace the person's text unless it explicitly answered a rewrite.
    if (!current() || result.isErr() || result.value.outcome !== 'rewritten')
      return;
    return result.value.text ?? undefined;
  };

  const capability: EmailThreadDraftReply = {
    available,
    writing,
    offline,
    saved,
    state,
    draft: () => {
      if (ready()) setState({ phase: 'editing', instruction: '' });
    },
    submit,
    cancel: () => setState({ phase: 'closed' }),
    rewrite,
  };

  /** The footer for a reply draft Macro wrote, else `fallback`. */
  const renderOrigin = (
    draftId: string,
    actions: { onRewrite: () => void },
    fallback: JSX.Element
  ) => {
    // Origins read before this draft showed may not list it yet: one written
    // meanwhile lands while the thread is open, or after they were cached.
    const shownAt = Date.now();
    createEffect(() => {
      if (!origins.isSuccess || origins.isFetching || origin(draftId)) return;
      if (origins.dataUpdatedAt < shownAt)
        fireAndForget(origins.refetch(), 'email-draft-reply-origins');
    });
    return (
      <Show when={origin(draftId)} fallback={fallback}>
        <DraftOriginBar author={author} onRewrite={actions.onRewrite} />
      </Show>
    );
  };

  return { capability, renderOrigin };
}
