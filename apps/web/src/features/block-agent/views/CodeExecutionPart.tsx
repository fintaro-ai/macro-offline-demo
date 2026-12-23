import {
  BlockedPermissionsNotice,
  describeGatedThings,
} from '@app/features/agent-permissions';
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import {
  refetchBackgroundJob,
  useCancelBackgroundJobMutation,
} from '@queries/agent-session/code-execution';
import type {
  ExecutionActivity,
  ExecutionRecord,
  ExecutionStatus,
} from '@service-agent-harness/generated/schemas';
import { isSessionArchived } from '@service-agent-harness/session-archive';
import { useQueryClient } from '@tanstack/solid-query';
import { createEffect, Match, on, Suspense, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { BackgroundJobCard } from '../component/parts/BackgroundJobCard';
import { CodeExecutionToolCall } from '../component/parts/CodeExecutionToolCall';
import type {
  ToolCallCommon,
  ToolCallContext,
  ToolUsePart,
} from '../component/parts/shared';
import { useOptionalAgentSession } from '../context/AgentSessionContext';
import { useJobReveal } from '../context/job-reveal';
import { parseExecutionPermission } from '../state/permission-approval';
import { ToolCard } from '../ui';
import { useCodeExecutionRecord } from './code-execution-record';

/** Production wiring; the result components receive only data and context. */
export function CodeExecutionPart(props: {
  part: ToolUsePart;
  common: ToolCallCommon;
  context: ToolCallContext;
}) {
  const { receipt, requestedExecutionId, executionId, query, source, record } =
    useCodeExecutionRecord(
      () => props.part,
      () => props.context.sessionId
    );

  if (import.meta.env.DEV) {
    let loggedCall: string | undefined;
    // Log complete dispatched input, not the model's pending argument chunks.
    createEffect(
      on(
        [
          () => props.part.status,
          () => props.context.sessionId,
          () => props.common.id,
          requestedExecutionId,
          source,
        ],
        ([status, sessionId, toolCallId, executionId, source]) => {
          if (status === 'pending' || !executionId || source === undefined)
            return;
          const call = `${sessionId}:${toolCallId}`;
          if (loggedCall === call) return;
          loggedCall = call;
          console.log(
            '[Code mode] ExecuteCode',
            { sessionId, executionId, toolCallId },
            `\n${source}`
          );
        }
      )
    );
  }

  const session = useOptionalAgentSession();
  const agentName = () =>
    session?.bot()?.name ?? t('agentPermissionsChat.theAgent');
  // A program its permissions stopped before it ran: the saved record's
  // account, else the receipt's (the record may not have loaded yet).
  const permission = () =>
    parseExecutionPermission(record()?.permission) ??
    parseExecutionPermission(receipt()?.permission);
  const blocked = () => {
    const current = permission();
    return current?.outcome === 'blocked' ? current : undefined;
  };
  const declined = () => {
    const current = permission();
    return current?.outcome === 'declined' ? current : undefined;
  };

  const status = () => record()?.status ?? receipt()?.status;
  const common = (): ToolCallCommon => {
    const outcome = status();
    if (!outcome || outcome === 'succeeded' || outcome === 'running')
      return props.common;
    return {
      ...props.common,
      status: 'failed',
      unsuccessful: true,
      // Nothing says who cancelled a program, so no outcome is named.
      trailing: undefined,
    };
  };

  return (
    <Switch>
      <Match when={blocked()}>
        {(current) => (
          <BlockedPermissionsNotice
            sessionId={props.context.sessionId}
            agentName={agentName()}
            operations={current().operations}
          />
        )}
      </Match>
      <Match when={declined()}>
        {(current) => (
          <ToolCard
            title={t('agentPermissionsChat.didntRun', {
              things: describeGatedThings(current().operations),
            })}
            status="completed"
            muted
            trailing={match(current().status)
              .with('denied', () => t('agentPermissionsChat.declined'))
              .with('cancelled', () => t('agentPermissionsChat.cancelled'))
              .with('expired', () =>
                t('agentPermissionsChat.notApprovedInTime')
              )
              .exhaustive()}
          />
        )}
      </Match>
      <Match when={receipt()?.job}>
        {(job) => (
          <BackgroundJob
            sessionId={props.context.sessionId}
            executionId={receipt()?.executionId ?? ''}
            title={job().title}
            startedAt={job().startedAt}
            status={record()?.status ?? receipt()?.status ?? 'running'}
            neverRan={record()?.job?.neverRan ?? false}
            activity={record()?.activity ?? []}
          />
        )}
      </Match>
      <Match when={true}>
        <CodeExecution
          common={common()}
          context={props.context}
          record={record()}
          loading={Boolean(executionId()) && query.isPending}
          unavailable={
            query.isError || (query.isSuccess && query.data.source !== source())
          }
        />
      </Match>
    </Switch>
  );
}

/**
 * A background job's card. Inside its own session the log announces each
 * state change, so the record is refetched when the job settles rather than
 * on the next poll.
 */
function BackgroundJob(props: {
  sessionId: string;
  executionId: string;
  title: string;
  startedAt: string;
  status: ExecutionStatus;
  neverRan: boolean;
  activity: readonly ExecutionActivity[];
}) {
  const session = useOptionalAgentSession();
  const client = useQueryClient();
  const cancel = useCancelBackgroundJobMutation();
  const announced = () =>
    session?.sessionId() === props.sessionId
      ? session.metadata()?.jobs.find((job) => job.jobId === props.executionId)
          ?.status
      : undefined;
  createEffect(
    on(announced, (status) => {
      if (status && status !== 'running')
        fireAndForget(
          refetchBackgroundJob(client, {
            sessionId: props.sessionId,
            executionId: props.executionId,
          }),
          'agent.background_job.refetch'
        );
    })
  );
  const jobControls = useJobReveal();
  const canCancel = () =>
    Boolean(
      session?.sessionId() === props.sessionId &&
        session.userId() &&
        session.session()?.canEdit &&
        !isSessionArchived(session.session())
    );
  return (
    <BackgroundJobCard
      jobId={props.executionId}
      job={{
        title: props.title,
        startedAt: props.startedAt,
        status: props.status,
        neverRan: props.neverRan,
        activity: props.activity,
      }}
      cancelling={cancel.isPending}
      cancelInMenu={jobControls?.cancelInMenu() ?? false}
      onCancel={
        canCancel()
          ? () =>
              cancel.mutate({
                sessionId: props.sessionId,
                executionId: props.executionId,
              })
          : undefined
      }
    />
  );
}

function CodeExecution(props: {
  common: ToolCallCommon;
  context: ToolCallContext;
  record: ExecutionRecord | undefined;
  loading: boolean;
  unavailable: boolean;
}) {
  return (
    <Suspense
      fallback={
        <p class="text-xs text-ink-extra-muted">
          {t('agentChat.loadingWorkspaceActivity')}
        </p>
      }
    >
      <CodeExecutionToolCall
        common={props.common}
        context={props.context}
        record={props.record}
        loading={props.loading}
        unavailable={props.unavailable}
      />
    </Suspense>
  );
}
