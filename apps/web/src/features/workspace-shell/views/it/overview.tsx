import { t } from '@app/lib/i18n';
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import SparkleIcon from '@icon/system/regular/sparkle.svg';
import WarningCircleIcon from '@icon/system/regular/warning-circle.svg';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { cn } from '@ui/utils/classname';
import { type Accessor, createSignal, For, Show } from 'solid-js';
import { PackageIcon } from '../../components/it/agent-icon';
import {
  actionText,
  approvalTypeText,
  euroCent,
  isHiredAgent,
  isQuietAction,
  spentShare,
  statusText,
  when,
} from '../../components/it/format';
import {
  AgentTile,
  BudgetBar,
  StatTile,
  StatusLabel,
} from '../../components/it/parts';
import { PageHeader } from '../../components/page-header';
import {
  fillDemoMutationOptions,
  itOverviewQueryOptions,
} from '../../queries/it/it';
import type { ItDashboard, ItOverview } from '../../queries/it/types';
import { ItPage, ItSendToSetup } from './it-page';
import { useItHandoff, useOpenItPage } from './open-page';
import { orderStepTitle } from './order-steps';

function greeting(name: string) {
  const hour = new Date().getHours();
  if (hour < 11) return t('workspaceIt.greetMorning', { name });
  if (hour < 17) return t('workspaceIt.greetDay', { name });
  return t('workspaceIt.greetEvening', { name });
}

/** The IT's overview (`/it`): the digital team at a glance. */
export function ItOverviewPage() {
  const query = useQuery(() => itOverviewQueryOptions());
  const open = useOpenItPage();
  const handoff = useItHandoff();
  return (
    <ItPage query={query}>
      {(data) => (
        <Show
          when={data().firma}
          fallback={<ItSendToSetup onOpen={() => open('setup')} />}
        >
          <Overview data={data} neu={handoff.neu === true} />
        </Show>
      )}
    </ItPage>
  );
}

function Overview(props: { data: Accessor<ItOverview>; neu: boolean }) {
  const open = useOpenItPage();
  const d = () => props.data();
  const dash = () => d().dashboard;
  const pending = () => d().freigaben.filter((f) => f.status === 'pending');
  const hired = () => d().agenten.filter(isHiredAgent);
  const agentName = (id: string | null) =>
    d().agenten.find((a) => a.id === id)?.name ?? t('workspaceIt.human');
  const intro = () =>
    [
      t('workspaceIt.overviewIntro', {
        agents: t('workspaceIt.agentCount', { count: hired().length }),
        goals: t('workspaceIt.goalCount', { count: d().ziele.length }),
      }),
      d().modus === 'demo' ? t('workspaceIt.overviewDemo') : '',
    ]
      .filter(Boolean)
      .join(' ');

  return (
    <>
      <PageHeader
        eyebrow={d().firma?.name}
        titel={greeting(d().person.vorname)}
        text={intro()}
      >
        <Show when={d().modus === 'demo'}>
          <DemoFill />
        </Show>
        <button
          type="button"
          class="ws-btn ws-btn-primary"
          onClick={() => open('ceo')}
        >
          {t('workspaceIt.talkToCeo')} <ArrowRightIcon class="size-4" />
        </button>
      </PageHeader>

      <div class="space-y-6 px-4 pb-10 md:px-8">
        <Show when={props.neu}>
          <div class="ws-card ws-fade-up flex items-start gap-3 border-ws-ok/40 bg-ws-ok-soft p-4 text-sm">
            <ShieldCheckIcon class="mt-0.5 size-[18px] shrink-0 text-ws-ok" />
            <div>
              <b>{t('workspaceIt.setUpTitle')}</b> {t('workspaceIt.setUpText')}{' '}
              <button
                type="button"
                class="font-medium underline"
                onClick={() => open('approvals')}
              >
                {t('workspaceIt.approvalsLink')}
              </button>
              .
            </div>
          </div>
        </Show>

        <Show when={d().bestellung}>
          {(order) => (
            <button
              type="button"
              class="ws-card flex w-full flex-wrap items-center gap-3 p-4 text-left text-sm transition hover:border-ws-accent"
              onClick={() => open('order')}
            >
              <PackageIcon class="size-[18px] text-ws-accent" />
              <span class="font-medium">
                {t('workspaceIt.orderNumber', { number: order().nummer })}
              </span>
              <span class="text-ws-muted">
                {t('workspaceIt.orderBanner', {
                  package: order().kalkulation.paket,
                  step: orderStepTitle(order().status),
                })}
              </span>
              <span class="flex-1" />
              <span class="flex items-center gap-1 font-medium">
                {t('workspaceIt.progress')} <ArrowRightIcon class="size-3.5" />
              </span>
            </button>
          )}
        </Show>

        <Show when={dash()}>
          {(dash) => (
            <>
              <section class="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile
                  label={t('workspaceIt.tileAgents')}
                  value={String(hired().length)}
                  sub={t('workspaceIt.tileAgentsSub', {
                    running: dash().agents.running,
                    paused: dash().agents.paused,
                  })}
                />
                <StatTile
                  label={t('workspaceIt.tileTasks')}
                  value={String(dash().tasks.inProgress + dash().tasks.open)}
                  sub={t('workspaceIt.tileTasksSub', {
                    inProgress: dash().tasks.inProgress,
                    done: dash().tasks.done,
                  })}
                />
                <div class="ws-card p-5">
                  <div class="text-sm text-ws-muted">
                    {t('workspaceIt.tileSpend')}
                  </div>
                  <div class="mt-1 text-2xl font-semibold">
                    {euroCent(dash().costs.monthSpendCents)}
                  </div>
                  <div class="mt-2 h-2 overflow-hidden rounded-full bg-ws-line">
                    <div
                      class="h-full rounded-full bg-ws-accent"
                      style={{
                        width: `${Math.min(100, dash().costs.monthUtilizationPercent)}%`,
                      }}
                    />
                  </div>
                  <div class="mt-1.5 text-xs text-ws-muted">
                    {t('workspaceIt.tileSpendSub', {
                      percent: dash().costs.monthUtilizationPercent,
                      budget: euroCent(dash().costs.monthBudgetCents),
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  class={cn(
                    'ws-card p-5 text-left transition hover:border-ws-accent',
                    pending().length > 0 && 'border-ws-accent/60'
                  )}
                  onClick={() => open('approvals')}
                >
                  <div class="text-sm text-ws-muted">
                    {t('workspaceIt.tileApprovals')}
                  </div>
                  <div class="mt-1 flex items-center gap-2 text-2xl font-semibold">
                    {pending().length}
                    <Show when={pending().length > 0}>
                      <WarningCircleIcon class="size-5 text-ws-accent" />
                    </Show>
                  </div>
                  <div class="mt-1.5 text-xs text-ws-muted">
                    {pending().length
                      ? t('workspaceIt.waitingForYou')
                      : t('workspaceIt.allDecided')}
                  </div>
                </button>
              </section>

              <section class="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <div class="ws-card p-5">
                  <div class="flex items-baseline justify-between">
                    <h2 class="font-semibold">
                      {t('workspaceIt.digitalTeam')}
                    </h2>
                    <button
                      type="button"
                      class="text-sm text-ws-accent-readable hover:underline"
                      onClick={() => open('team')}
                    >
                      {t('workspaceIt.orgChart')}
                    </button>
                  </div>
                  <ul class="mt-4 divide-y divide-ws-line">
                    <For each={d().agenten}>
                      {(a) => (
                        <li class="flex items-center gap-3 py-3">
                          <AgentTile
                            icon={a.icon}
                            ceo={a.role === 'ceo'}
                            size={36}
                            radius={10}
                          />
                          <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-2 text-sm font-medium">
                              {a.name}
                              <StatusLabel status={a.status} />
                            </div>
                            <div class="truncate text-xs text-ws-muted">
                              {a.capabilities}
                            </div>
                          </div>
                          <div class="hidden w-36 sm:block">
                            <BudgetBar
                              percent={spentShare(
                                a.spentMonthlyCents ?? 0,
                                a.budgetMonthlyCents
                              )}
                            />
                            <div class="mt-1 text-right text-[11px] text-ws-muted">
                              {euroCent(a.spentMonthlyCents ?? 0)} /{' '}
                              {euroCent(a.budgetMonthlyCents)}
                            </div>
                          </div>
                        </li>
                      )}
                    </For>
                  </ul>
                </div>

                <div class="space-y-6">
                  <RunsChart runs={dash().runActivity} />
                  <div class="ws-card p-5">
                    <h2 class="font-semibold">
                      {t('workspaceIt.tileApprovals')}
                    </h2>
                    <ul class="mt-3 space-y-2">
                      <Show when={pending().length === 0}>
                        <li class="text-sm text-ws-muted">
                          {t('workspaceIt.nothingOpen')}
                        </li>
                      </Show>
                      <For each={pending().slice(0, 4)}>
                        {(f) => (
                          <li>
                            <button
                              type="button"
                              class="block w-full rounded-[10px] border border-ws-line p-3 text-left transition hover:border-ws-accent"
                              onClick={() =>
                                open('approvals', { freigabe: f.id })
                              }
                            >
                              <span class="ws-pill mb-1">
                                {approvalTypeText(f.type)}
                              </span>
                              <div class="text-sm font-medium">
                                {String(
                                  f.payload.title || approvalTypeText(f.type)
                                )}
                              </div>
                              <div class="mt-0.5 text-xs text-ws-muted">
                                {agentName(f.requestedByAgentId)} ·{' '}
                                {when(f.createdAt)}
                              </div>
                            </button>
                          </li>
                        )}
                      </For>
                    </ul>
                  </div>
                </div>
              </section>

              <section class="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div class="ws-card p-5">
                  <h2 class="font-semibold">{t('workspaceIt.tasks')}</h2>
                  <ul class="mt-3 divide-y divide-ws-line">
                    <For each={d().aufgaben.slice(0, 8)}>
                      {(task) => (
                        <li class="flex items-center gap-3 py-2.5 text-sm">
                          <span class="w-16 shrink-0 font-mono text-xs text-ws-muted">
                            {task.identifier}
                          </span>
                          <span class="min-w-0 flex-1 truncate">
                            {task.title}
                          </span>
                          <span class="hidden text-xs text-ws-muted sm:inline">
                            {agentName(task.assigneeAgentId)}
                          </span>
                          <span
                            class={cn(
                              'ws-pill shrink-0',
                              task.status === 'done' && 'ws-pill-ok',
                              task.status === 'in_progress' && 'ws-pill-info',
                              task.status !== 'done' &&
                                task.status !== 'in_progress' &&
                                'ws-pill-muted'
                            )}
                          >
                            {statusText(task.status)}
                          </span>
                        </li>
                      )}
                    </For>
                  </ul>
                </div>
                <div class="ws-card p-5">
                  <h2 class="font-semibold">{t('workspaceIt.protocol')}</h2>
                  <ul class="mt-3 space-y-2.5">
                    <For
                      each={d()
                        .aktivitaet.filter((a) => !isQuietAction(a.action))
                        .slice(0, 9)}
                    >
                      {(a) => (
                        <li class="flex gap-3 text-sm">
                          <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ws-accent" />
                          <span class="min-w-0 flex-1">
                            <b class="font-medium">
                              {a.agentId
                                ? agentName(a.agentId)
                                : t('workspaceIt.human')}
                            </b>{' '}
                            · {actionText(a.action)}
                            <Show when={a.details?.title || a.details?.name}>
                              {(detail) => <> – {String(detail())}</>}
                            </Show>
                          </span>
                          <span class="shrink-0 text-xs text-ws-muted">
                            {when(a.createdAt)}
                          </span>
                        </li>
                      )}
                    </For>
                  </ul>
                </div>
              </section>
            </>
          )}
        </Show>
      </div>
    </>
  );
}

function RunsChart(props: { runs: ItDashboard['runActivity'] }) {
  const max = () => Math.max(1, ...props.runs.map((r) => r.total));
  const empty = () => !props.runs.some((r) => r.succeeded + r.failed > 0);
  return (
    <div class="ws-card p-5">
      <h2 class="font-semibold">{t('workspaceIt.runsTitle')}</h2>
      <Show when={empty()}>
        <p class="mt-3 text-sm text-ws-muted">{t('workspaceIt.runsEmpty')}</p>
      </Show>
      <div
        class="mt-4 flex h-28 items-end gap-1.5"
        role="img"
        aria-label={t('workspaceIt.runsLabel')}
      >
        <For each={props.runs}>
          {(r) => (
            <div
              class="flex h-full flex-1 flex-col justify-end"
              title={t('workspaceIt.runsDay', {
                date: r.date,
                succeeded: r.succeeded,
                failed: r.failed,
              })}
            >
              <div
                class="rounded-t-[3px] bg-ws-warn"
                style={{ height: `${(r.failed / max()) * 100}%` }}
              />
              <div
                class="bg-ws-accent"
                style={{
                  height: `${(r.succeeded / max()) * 100}%`,
                  'border-radius': r.failed ? '0' : '3px 3px 0 0',
                }}
              />
            </div>
          )}
        </For>
      </div>
      <div class="mt-2 flex justify-between text-[11px] text-ws-muted">
        <span>{t('workspaceIt.runsFrom')}</span>
        <span class="flex gap-3">
          <span class="flex items-center gap-1">
            <i class="h-2 w-2 rounded-sm bg-ws-accent" />{' '}
            {t('workspaceIt.runsSucceeded')}
          </span>
          <span class="flex items-center gap-1">
            <i class="h-2 w-2 rounded-sm bg-ws-warn" />{' '}
            {t('workspaceIt.runsFailed')}
          </span>
        </span>
        <span>{t('workspaceIt.runsToday')}</span>
      </div>
    </div>
  );
}

/** Demo only: fills the company, team, day and dashboards with sample data. */
function DemoFill() {
  const fill = useMutation(() => fillDemoMutationOptions());
  const [message, setMessage] = createSignal<string | null>(null);
  const run = () => {
    setMessage(null);
    fill.mutate(undefined, {
      onSuccess: (r) =>
        setMessage(
          t('workspaceIt.demoFilled', {
            agents: r.agenten ?? 0,
            tasks: r.aufgaben ?? 0,
            requests: r.anfragen ?? 0,
          })
        ),
      onError: () => setMessage(t('workspaceIt.demoFillFailed')),
    });
  };
  return (
    <>
      <button
        type="button"
        class="ws-btn"
        onClick={run}
        disabled={fill.isPending}
        title={t('workspaceIt.demoFillHint')}
      >
        <Show
          when={fill.isPending}
          fallback={<SparkleIcon class="size-[15px]" />}
        >
          <CircleNotchIcon class="size-[15px] animate-spin" />
        </Show>{' '}
        {t('workspaceIt.demoFill')}
      </button>
      {/* Its own line below the actions; zero width while sizing, so it never squeezes the title. */}
      <Show when={message()}>
        <span
          class="order-last w-0 min-w-full text-xs text-ws-muted sm:text-right"
          role="status"
        >
          {message()}
        </span>
      </Show>
    </>
  );
}
