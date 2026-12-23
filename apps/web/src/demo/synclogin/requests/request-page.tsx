import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import CheckCircleIcon from '@icon/system/regular/check-circle.svg';
import ProhibitIcon from '@icon/system/regular/prohibit.svg';
import { Button, Card, CopyButton, confirmDialog, Select } from '@ui';
import { createSignal, For, type JSX, Show } from 'solid-js';
import {
  type ApprovalAnswer,
  approvalRevocable,
  approvalStatus,
} from '../../handlers/channels-calls-notifications/agent-approvals';
import {
  type AgentApprovalRow,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import { DEMO_MODE } from '../../mode';
import { DEMO_TEAM } from '../../seed/world';
import { getDemoStore } from '../../store/current';
import { DEMO_TOOLS } from '../../tools';
import { agentBlocked, agentsPaused } from '../emergency';
import { syncloginScreenHref } from '../screen-list';
import { StoreReady } from '../store-ready';
import {
  answerRequest,
  blockAgent,
  createApprovalRows,
  unblockAgent,
} from './live';
import {
  agentName,
  Disclosure,
  dateTime,
  decisionText,
  outcomeText,
  personName,
  RiskBadge,
  timeLeft,
  windowLabel,
} from './parts';

/** The times a request can be approved for instead of once, in minutes. */
const WINDOWS = [15, 60, 120, 480] as const;

type WindowMinutes = (typeof WINDOWS)[number];

const DEFAULT_WINDOW: WindowMinutes = 60;

function Fact(props: { label: string; value: JSX.Element; hint?: string }) {
  return (
    <div class="flex min-w-0 flex-col gap-1">
      <dt class="text-xs text-ink-muted">{props.label}</dt>
      <dd class="text-sm font-medium text-ink wrap-anywhere">{props.value}</dd>
      <Show when={props.hint}>
        <dd class="text-xs text-ink-muted">{props.hint}</dd>
      </Show>
    </div>
  );
}

const BOX = 'rounded-xl border border-edge-muted bg-page p-4';

/** What the agent asks for, in the order SyncLogin always shows it. */
function RequestFacts(props: { row: AgentApprovalRow }) {
  const details = () => props.row.details;
  const open = () => approvalStatus(props.row) === 'open';
  return (
    <Card class="gap-6 rounded-2xl bg-panel p-7 mobile:p-5">
      <header class="flex flex-col gap-2">
        <p class="text-sm text-ink-muted">{t('demoSynclogin.reqEyebrow')}</p>
        <h1 class="text-3xl font-semibold text-ink">
          {t('demoSynclogin.reqTitle')}
        </h1>
        <p class="text-lg text-ink-muted">
          {t('demoSynclogin.reqLead', {
            agent: agentName(props.row),
            service: details().service,
            name: personName(props.row.addressedTo[0] ?? null),
            operation: details().operation,
          })}
        </p>
      </header>
      <dl class="grid grid-cols-2 gap-x-6 gap-y-5 mobile:grid-cols-1">
        <Fact
          label={t('demoSynclogin.reqFor')}
          value={personName(props.row.addressedTo[0] ?? null)}
        />
        <Fact label={t('demoSynclogin.reqOrg')} value={DEMO_TEAM.name} />
        <Fact
          label={t('demoSynclogin.reqAgent')}
          value={agentName(props.row)}
          hint={t('demoSynclogin.reqAgentHint')}
        />
        <Fact
          label={t('demoSynclogin.reqOpenUntil')}
          value={
            open()
              ? `${dateTime(props.row.expiresAt)} · ${timeLeft(props.row)}`
              : dateTime(props.row.expiresAt)
          }
        />
        <Fact label={t('demoSynclogin.reqTarget')} value={details().target} />
      </dl>
      <section class={BOX} data-request-part="values">
        <h2 class="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t('demoSynclogin.reqValues')}
        </h2>
        <dl class="mt-3 flex flex-col gap-3">
          <For each={details().values}>
            {(entry) => (
              <div class="flex flex-col gap-0.5">
                <dt class="font-mono text-xs text-ink-muted">{entry.label}</dt>
                <dd class="text-sm text-ink">{entry.value}</dd>
              </div>
            )}
          </For>
        </dl>
      </section>
      <section class={`${BOX} flex items-start justify-between gap-3`}>
        <div class="flex min-w-0 flex-col gap-1">
          <h2 class="text-base font-semibold text-ink">
            {details().operation}
          </h2>
          <p class="font-mono text-xs text-ink-muted wrap-anywhere">
            {details().operationId}
          </p>
          <p class="text-sm text-ink-muted">{details().effect}</p>
        </div>
        <RiskBadge row={props.row} />
      </section>
      <blockquote class="rounded-r-xl border-l-3 border-edge bg-page px-4 py-3.5">
        <p class="text-sm text-ink">{props.row.purpose}</p>
        <footer class="mt-1.5 text-xs text-ink-muted">
          {t('demoSynclogin.reqOwnWords')}
        </footer>
      </blockquote>
      <section class={`${BOX} flex flex-col items-center gap-1.5 text-center`}>
        <h2 class="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          {t('demoSynclogin.reqCode')}
        </h2>
        <p
          class="font-mono text-3xl font-medium tracking-widest text-ink mobile:text-2xl"
          data-request-part="code"
        >
          {details().code}
        </p>
        <p class="text-sm text-ink-muted">{t('demoSynclogin.reqCodeHint')}</p>
      </section>
    </Card>
  );
}

function TechnicalDetails(props: { row: AgentApprovalRow }) {
  const lines = () => [
    [t('demoSynclogin.reqId'), props.row.id],
    [t('demoSynclogin.reqOperation'), props.row.details.operationId],
    [t('demoSynclogin.reqAsked'), dateTime(props.row.createdAt)],
  ];
  return (
    <Disclosure label={t('demoSynclogin.reqTechnical')}>
      <dl class="flex flex-col gap-2.5">
        <For each={lines()}>
          {([label, value]) => (
            <div class="flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
              <dt class="w-32 text-ink-muted">{label}</dt>
              <dd class="min-w-0 font-mono text-xs leading-5 text-ink wrap-anywhere">
                {value}
              </dd>
            </div>
          )}
        </For>
      </dl>
      <div class="mt-4 flex items-start justify-between gap-4">
        <p class="text-xs text-ink-muted">{t('demoSynclogin.reqExact')}</p>
        <CopyButton
          variant="secondary"
          size="sm"
          onClick={() =>
            navigator.clipboard.writeText(
              lines()
                .map(([label, value]) => `${label}: ${value}`)
                .join('\n')
            )
          }
        >
          {t('demoSynclogin.reqCopy')}
        </CopyButton>
      </div>
    </Disclosure>
  );
}

/** Approves for a length of time instead of once. */
function WindowApproval(props: { onApprove: (minutes: number) => void }) {
  const [minutes, setMinutes] = createSignal<WindowMinutes>(DEFAULT_WINDOW);
  return (
    <div class="flex flex-wrap items-center gap-2">
      <Select<WindowMinutes>
        options={[...WINDOWS]}
        optionValue={String}
        optionTextValue={windowLabel}
        value={minutes()}
        onChange={(picked) => picked !== null && setMinutes(picked)}
        disallowEmptySelection
      >
        <Select.Trigger
          class="w-40"
          aria-label={t('demoSynclogin.reqWindowLength')}
        >
          <Select.Value<WindowMinutes>>
            {(state) => windowLabel(state.selectedOption())}
          </Select.Value>
          <Select.Icon />
        </Select.Trigger>
        <Select.Content>
          <Select.Listbox />
        </Select.Content>
      </Select>
      <Button variant="secondary" onClick={() => props.onApprove(minutes())}>
        {t('demoSynclogin.reqWindowApprove')}
      </Button>
    </div>
  );
}

function OpenActions(props: {
  onAnswer: (answer: ApprovalAnswer, windowMinutes?: number) => void;
}) {
  return (
    <>
      <div
        class="grid grid-cols-2 gap-3 mobile:grid-cols-1"
        data-request-part="answers"
      >
        <Button
          variant="primary"
          size="xl"
          class="text-base"
          onClick={() => props.onAnswer('approved')}
          data-request-part="approve"
        >
          {t('demoSynclogin.reqApprove')}
        </Button>
        <Button
          variant="outline"
          size="xl"
          class="text-base"
          onClick={() => props.onAnswer('declined')}
          data-request-part="decline"
        >
          {t('demoSynclogin.reqDecline')}
        </Button>
      </div>
      <Disclosure quiet label={t('demoSynclogin.reqWindow')}>
        <WindowApproval
          onApprove={(minutes) => props.onAnswer('approved', minutes)}
        />
      </Disclosure>
    </>
  );
}

/** Why an open request takes no answer right now. */
function Held(props: { text: string }) {
  return (
    <p
      role="status"
      class="flex items-center gap-2.5 rounded-xl border border-edge-muted bg-panel px-4 py-3 text-sm font-medium text-ink"
    >
      <ProhibitIcon class="size-5 shrink-0" />
      {props.text}
    </p>
  );
}

function Outcome(props: {
  row: AgentApprovalRow;
  text: string;
  onRevoke: () => void;
}) {
  const approved = () => props.row.status === 'approved';
  return (
    <>
      <p
        role="status"
        class="flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium"
        classList={{
          'bg-success-bg text-ink': approved(),
          'border border-edge-muted bg-panel text-ink': !approved(),
        }}
        data-request-part="outcome"
      >
        <Show
          when={approved()}
          fallback={<ProhibitIcon class="size-5 shrink-0" />}
        >
          <CheckCircleIcon class="size-5 shrink-0 text-success-ink" />
        </Show>
        <span class="flex min-w-0 flex-col gap-0.5">
          <span>{props.text}</span>
          <Show when={decisionText(props.row)}>
            {(decision) => (
              <span class="font-normal text-ink-muted">{decision()}</span>
            )}
          </Show>
        </span>
      </p>
      <div class="flex gap-3 mobile:flex-col">
        <Show when={approvalRevocable(getDemoStore(), props.row)}>
          <Button
            variant="outline"
            size="xl"
            class="flex-1 text-base mobile:flex-none"
            onClick={props.onRevoke}
          >
            {t('demoSynclogin.reqRevoke')}
          </Button>
        </Show>
        <Button
          onClick={() => {
            location.hash = props.row.channelId
              ? `#/channel/${props.row.channelId}`
              : syncloginScreenHref('requests');
          }}
          variant="primary"
          size="xl"
          class="flex-1 text-base mobile:flex-none"
          data-request-part="back"
        >
          {props.row.channelId
            ? t('demoSynclogin.reqToChannel')
            : t('demoSynclogin.reqToRequests')}
        </Button>
      </div>
    </>
  );
}

/** Blocks the asking agent alone; the emergency stop holds every agent. */
function BlockAgent(props: { row: AgentApprovalRow }) {
  const agent = () => agentName(props.row);
  const block = async () => {
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.reqBlockConfirm', { agent: agent() }),
      body: t('demoSynclogin.reqBlockAgentBody'),
      confirmLabel: t('demoSynclogin.reqBlock', { agent: agent() }),
      cancelLabel: t('demoSynclogin.cancel'),
      tone: 'danger',
    });
    if (confirmed) blockAgent(props.row.agentUserId);
  };
  return (
    <Disclosure label={t('demoSynclogin.reqBlockAgent', { agent: agent() })}>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <Show
          when={agentBlocked(props.row.agentUserId)}
          fallback={
            <>
              <p class="max-w-md text-sm text-ink-muted">
                {t('demoSynclogin.reqBlockAgentBody')}
              </p>
              <Button
                variant="danger-ghost"
                onClick={() =>
                  fireAndForget(block(), 'demo-synclogin.block-agent')
                }
              >
                {t('demoSynclogin.reqBlock', { agent: agent() })}
              </Button>
            </>
          }
        >
          <p role="status" class="max-w-md text-sm text-ink">
            {t('demoSynclogin.reqBlocked', { agent: agent() })}
          </p>
          <Button
            variant="secondary"
            onClick={() => unblockAgent(props.row.agentUserId)}
          >
            {t('demoSynclogin.reqUnblock')}
          </Button>
        </Show>
      </div>
    </Disclosure>
  );
}

/** What holds every answer back: the emergency stop, or this agent's block. */
function heldText(row: AgentApprovalRow): string | undefined {
  if (agentsPaused()) return t('demoSynclogin.reqAgentsPaused');
  return agentBlocked(row.agentUserId)
    ? t('demoSynclogin.reqBlocked', { agent: agentName(row) })
    : undefined;
}

function RequestContent(props: { row: AgentApprovalRow }) {
  const answer = (value: ApprovalAnswer, windowMinutes?: number) => {
    if (!answerRequest(props.row.id, value, windowMinutes))
      toast.failure(t('demoSynclogin.reqTooLate'));
  };
  return (
    <div class="flex flex-col gap-4">
      <RequestFacts row={props.row} />
      <TechnicalDetails row={props.row} />
      <Show
        when={outcomeText(props.row)}
        fallback={
          <Show
            when={heldText(props.row)}
            fallback={<OpenActions onAnswer={answer} />}
          >
            {(text) => <Held text={text()} />}
          </Show>
        }
      >
        {(text) => (
          <Outcome
            row={props.row}
            text={text()}
            onRevoke={() => answer('declined')}
          />
        )}
      </Show>
      <BlockAgent row={props.row} />
      <p class="pt-2 text-center text-sm text-ink-muted">
        {t('demoSynclogin.reqSignedInAs', {
          name: personName(viewerId(getDemoStore())),
        })}
      </p>
    </div>
  );
}

/**
 * SyncLogin's page for one request (`#/demo-synclogin/approve/<id>`): who asks
 * for what, the code to compare, and the answer. The parts and their order are
 * SyncLogin's own; colours, type and controls come from the brand. It answers
 * the row the channel's card shows. Demo tools only.
 */
export function RequestScreen(props: { id: string | undefined }) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;
  return (
    <StoreReady>
      <Request id={props.id} />
    </StoreReady>
  );
}

function Request(props: { id: string | undefined }) {
  const rows = createApprovalRows();
  const row = () => rows().find((each) => each.id === props.id);
  return (
    <Show
      when={row()}
      fallback={
        <p class="text-sm text-ink-muted">{t('demoSynclogin.reqMissing')}</p>
      }
    >
      {(found) => <RequestContent row={found()} />}
    </Show>
  );
}
