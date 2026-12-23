import { DEMO_MODE } from '@app/demo/mode';
import { syncloginRequestLink } from '@app/demo/synclogin/requests/request-link';
import { DEMO_TOOLS } from '@app/demo/tools';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { UserIcon } from '@core/component/UserIcon';
import { staticFileSizedEndpoint } from '@core/constant/servers';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { getDisplayName, tryMacroId } from '@core/user';
import { fireAndForget } from '@core/util/fireAndForget';
import {
  isCurrentQueryAccount,
  type QueryAccount,
} from '@queries/auth/account-scope';
import { useQueryAccount } from '@queries/auth/use-query-account';
import { getBotDisplayName } from '@queries/messages/message-sender';
import { useQuery, useQueryClient } from '@tanstack/solid-query';
import { err, type Result } from 'neverthrow';
import { createMemo, onCleanup, Show } from 'solid-js';
import {
  type AgentRequestsContext,
  AgentRequestsProvider,
  type Read,
  type RequestFailure,
} from './context/agent-requests-context';
import type { ApprovalRequestState } from './core/approval';
import type { ApprovalRequestEvent } from './core/request';
import {
  approvalRequestQueryOptions,
  createApprovalRequestClient,
} from './queries/approval-requests';
import { agentRequestKeys } from './queries/keys';
import { AgentApprovalCard } from './views/approval-card';
import { MobileAgentApprovalCard } from './views/mobile/approval-card';

function displayName(userId: string): string {
  return (
    getBotDisplayName(userId) ||
    getDisplayName(tryMacroId(userId)) ||
    t('agentRequests.someone')
  );
}

function read<T>(query: {
  isPending: boolean;
  isError: boolean;
  data: T | undefined;
}): Read<T> {
  if (query.isPending) return { t: 'loading' };
  if (query.isError || query.data === undefined) return { t: 'failed' };
  return { t: 'ready', value: query.data };
}

/** The request's page in SyncLogin: the demo's own, with its tools only. */
const details =
  DEMO_MODE && DEMO_TOOLS ? syncloginRequestLink : () => undefined;

/** The app's capabilities for one viewer; ends with that viewer. */
function createAppAgentRequestsContext(
  account: QueryAccount
): AgentRequestsContext {
  const queryClient = useQueryClient();
  const viewer = new AbortController();
  onCleanup(() => viewer.abort());
  const approvals = createApprovalRequestClient({
    isCurrent: () => isCurrentQueryAccount(account),
    signal: viewer.signal,
  });
  const scopeKey = `${account.userId}:${account.session}`;
  // The answer's state replaces the card's; a request someone settled
  // meanwhile is read again, so the card shows how.
  const settle = (
    requestId: string,
    result: Result<ApprovalRequestState, RequestFailure>
  ) => {
    const { queryKey } = agentRequestKeys.approval(scopeKey, requestId);
    if (result.isOk()) queryClient.setQueryData(queryKey, result.value);
    else if (result.error === 'conflict')
      fireAndForget(
        queryClient.invalidateQueries({ queryKey }),
        'agent-requests.reread'
      );
  };
  return {
    createApprovalState(requestId) {
      const query = useQuery(() =>
        approvalRequestQueryOptions(scopeKey, approvals, requestId())
      );
      return () => read(query);
    },
    async approve(requestId) {
      const result = await approvals.approve(requestId);
      settle(requestId, result);
      return result;
    },
    async declineApproval(requestId) {
      const result = await approvals.decline(requestId);
      settle(requestId, result);
      return result;
    },
    screenshotUrl: (fileId) => staticFileSizedEndpoint(fileId, 'medium'),
    details,
    // The viewer reads as "you", never as their own address.
    displayName: (userId) =>
      userId === account.userId ? t('agentRequests.you') : displayName(userId),
    agentFace: (userId) => <UserIcon id={userId} size="fill" />,
    showFailure: (message) => {
      toast.failure(message);
    },
    now: () => Date.now(),
  };
}

/** Before the viewer is known the card waits, at its final height. */
function createWaitingContext(): AgentRequestsContext {
  return {
    createApprovalState: () => () => ({ t: 'loading' }),
    approve: async () => err('failed'),
    declineApproval: async () => err('failed'),
    screenshotUrl: (fileId) => staticFileSizedEndpoint(fileId, 'medium'),
    details: () => undefined,
    displayName,
    agentFace: (userId) => <UserIcon id={userId} size="fill" />,
    showFailure: () => undefined,
    now: () => Date.now(),
  };
}

function ApprovalCardEntry(props: {
  eventId: string;
  request: ApprovalRequestEvent;
}) {
  return (
    <Show
      when={isTouchDevice()}
      fallback={
        <AgentApprovalCard eventId={props.eventId} request={props.request} />
      }
    >
      <MobileAgentApprovalCard
        eventId={props.eventId}
        request={props.request}
      />
    </Show>
  );
}

/** An agent's request in a channel timeline: an action to approve or decline. */
export function AgentRequestActivity(props: {
  eventId: string;
  request: ApprovalRequestEvent;
}) {
  const current = useQueryAccount();
  const account = createMemo(current, undefined, {
    equals: (previous, next) =>
      previous?.userId === next?.userId && previous?.session === next?.session,
  });
  return (
    <Show
      when={account()}
      keyed
      fallback={
        <AgentRequestsProvider value={createWaitingContext()}>
          <ApprovalCardEntry eventId={props.eventId} request={props.request} />
        </AgentRequestsProvider>
      }
    >
      {(viewer) => (
        <AgentRequestsProvider value={createAppAgentRequestsContext(viewer)}>
          <ApprovalCardEntry eventId={props.eventId} request={props.request} />
        </AgentRequestsProvider>
      )}
    </Show>
  );
}
