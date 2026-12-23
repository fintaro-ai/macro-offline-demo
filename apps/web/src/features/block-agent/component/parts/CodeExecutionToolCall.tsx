import { t } from '@app/lib/i18n';
import type {
  ExecutionActivity,
  ExecutionRecord,
  RecordedToolCall,
} from '@service-agent-harness/generated/schemas';
import { Key } from '@solid-primitives/keyed';
import { For, Show } from 'solid-js';
import { activityRuns } from '../../state/code-execution';
import { isToolActive, ToolCard, type ToolStatus } from '../../ui';
import { MacroToolCall } from './MacroToolCall';
import type { ToolCallCommon, ToolCallContext } from './shared';

/**
 * A program's steps, as rows of the tool group it belongs to: each observed
 * operation and historical calls with their registered Macro result
 * components. The program itself is never shown, so one that ended without a
 * step shows nothing: the agent explains a failure in its reply.
 */
export function CodeExecutionToolCall(props: {
  common: ToolCallCommon;
  context: ToolCallContext;
  record?: ExecutionRecord;
  loading: boolean;
  unavailable: boolean;
}) {
  const calls = () => props.record?.calls ?? [];
  const activity = () => props.record?.activity ?? [];
  const runs = () => activityRuns(activity());

  return (
    <div
      class="flex min-w-0 flex-col"
      data-code-execution={props.record?.executionId}
    >
      {/* Runs are new objects with every poll. Keyed by their first step, a
          row updates its count in place. */}
      <Key each={runs()} by={(run) => run.item.id}>
        {(run) => (
          <div class="min-h-8 shrink-0">
            <ActivityRow
              item={run().item}
              count={run().count}
              turnActive={isToolActive(props.common.status)}
            />
          </div>
        )}
      </Key>
      <Show when={props.record?.activityTruncated}>
        <p class="text-xs text-ink-extra-muted">{t('agentChat.firstSteps')}</p>
      </Show>
      <Show when={props.loading}>
        <p class="text-xs text-ink-extra-muted" role="status">
          {t('agentChat.loadingToolResults')}
        </p>
      </Show>
      <Show when={props.unavailable}>
        <p class="text-xs text-ink-extra-muted" role="status">
          {t('agentChat.toolResultsUnavailable')}
        </p>
      </Show>
      <For each={calls()}>
        {(call, index) => (
          <RecordedCall
            call={call}
            context={{
              ...props.context,
              followedBy: (name) =>
                calls()
                  .slice(index() + 1)
                  .some((later) => later.name === name) ||
                props.context.followedBy(name),
            }}
          />
        )}
      </For>
    </div>
  );
}

function ActivityRow(props: {
  item: ExecutionActivity;
  count: number;
  turnActive: boolean;
}) {
  const status = (): ToolStatus => {
    if (props.item.status === 'failed') return 'failed';
    if (props.item.status === 'running' && props.turnActive) return 'running';
    if (props.item.status === 'completed') return 'completed';
    // Unfinished ops after the turn ends, or an unknown outcome.
    return 'completed';
  };
  const uncertain = () =>
    props.item.status === 'unknown' ||
    (props.item.status === 'running' && !props.turnActive);
  // The permission backstop refused it: nothing broke, it never ran.
  const refused = () => props.item.status === 'refused';
  // A count replaces the card's own "Failed", so a folded run says it again.
  const outcome = () => {
    if (refused()) return t('agentPermissionsChat.blockedStep');
    if (uncertain()) return t('agentChat.outcomeUnknown');
    if (props.item.status === 'failed' && props.count > 1)
      return t('agentChat.failed');
    return undefined;
  };
  const trailing = () => {
    const times = props.count > 1 ? `×${props.count}` : undefined;
    const said = outcome();
    if (!times) return said;
    return said ? `${times} · ${said}` : times;
  };
  return (
    <ToolCard
      title={props.item.label}
      status={status()}
      muted={uncertain() || refused()}
      trailing={trailing()}
    />
  );
}

function RecordedCall(props: {
  call: RecordedToolCall;
  context: ToolCallContext;
}) {
  const status = (): ToolStatus =>
    props.call.status === 'failed' ? 'failed' : 'completed';
  const common = (): ToolCallCommon => ({
    id: props.call.id,
    label: props.call.name,
    status: status(),
    unsuccessful: props.call.status !== 'completed',
    stopped: false,
    trailing: props.call.outputOmitted
      ? t('agentChat.resultOmitted')
      : props.call.status === 'unknown' || props.call.status === 'running'
        ? t('agentChat.outcomeUnknown')
        : undefined,
  });
  return (
    <MacroToolCall
      detail={{
        kind: 'macro',
        input: props.call.input,
        output: props.call.output,
        error: props.call.error ?? null,
      }}
      common={common()}
      context={props.context}
      grouped={false}
    />
  );
}
