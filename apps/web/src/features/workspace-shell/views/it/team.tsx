import { t } from '@app/lib/i18n';
import { onElementConnect } from '@core/util/onElementConnect';
import CheckIcon from '@icon/system/regular/check.svg';
import PauseIcon from '@icon/system/regular/pause.svg';
import PencilSimpleIcon from '@icon/system/regular/pencil-simple.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import PlusIcon from '@icon/system/regular/plus.svg';
import { useMutation, useQuery } from '@tanstack/solid-query';
import { cn } from '@ui/utils/classname';
import { type Accessor, createSignal, For, onCleanup, Show } from 'solid-js';
import { Avatar } from '../../components/avatar';
import { euroCent, spentShare, statusText } from '../../components/it/format';
import { AgentTile, BudgetBar, StatusDot } from '../../components/it/parts';
import { PageHeader } from '../../components/page-header';
import {
  changeAgentMutationOptions,
  itTeamQueryOptions,
} from '../../queries/it/it';
import type { ItAgent, ItTeamPage } from '../../queries/it/types';
import { ItPage, ItSendToSetup } from './it-page';
import { useOpenItPage } from './open-page';

/** The org chart of the digital team (`/it/organigramm`). */
export function ItTeamView() {
  const query = useQuery(() => itTeamQueryOptions());
  const open = useOpenItPage();
  return (
    <ItPage query={query}>
      {(data) => (
        <Show
          when={data().firma}
          fallback={<ItSendToSetup onOpen={() => open('setup')} />}
        >
          <OrgChart data={data} />
        </Show>
      )}
    </ItPage>
  );
}

/**
 * Scrolls a wide org chart so its root (the CEO agent) starts centred in
 * view, as the original shows it, instead of at the chart's left edge.
 */
function centreOn(scroller: HTMLElement, root: HTMLElement) {
  const view = scroller.getBoundingClientRect();
  const node = root.getBoundingClientRect();
  // A miniature is scaled: screen pixels back to the scroller's own.
  const scale = view.width ? scroller.offsetWidth / view.width : 1;
  scroller.scrollLeft +=
    (node.left + node.width / 2 - (view.left + view.width / 2)) * scale;
}

/** Marks which sides of a scroller have more to show (`data-links`, `data-rechts`), for the edge fades. */
function markEdges(el: HTMLElement) {
  el.dataset.links = el.scrollLeft > 2 ? '1' : '';
  el.dataset.rechts =
    el.scrollLeft + el.clientWidth < el.scrollWidth - 2 ? '1' : '';
}

function OrgChart(props: { data: Accessor<ItTeamPage> }) {
  const open = useOpenItPage();
  let rootNode: HTMLDivElement | undefined;
  const ceo = () =>
    props.data().agenten.find((a) => a.role === 'ceo') ??
    props.data().agenten.find((a) => !a.reportsTo);
  const team = () => props.data().agenten.filter((a) => a.id !== ceo()?.id);
  const openTasks = (id: string) => props.data().offen[id] ?? 0;
  return (
    <>
      <PageHeader
        eyebrow={props.data().firma?.name}
        titel={t('workspaceIt.digitalTeam')}
        text={t('workspaceIt.teamIntro')}
      >
        <button
          type="button"
          class="ws-btn"
          onClick={() =>
            open('ceo', { frage: t('workspaceIt.ceoSuggestPurchasing') })
          }
        >
          <PlusIcon class="size-[15px]" /> {t('workspaceIt.requestAgent')}
        </button>
      </PageHeader>
      <div class="px-4 pb-10 md:px-8">
        <div
          class="ws-card ws-scroll-x overflow-x-auto p-6 md:p-10"
          onScroll={(e) => markEdges(e.currentTarget)}
          ref={(scroller) =>
            onElementConnect(scroller, () => {
              if (rootNode) centreOn(scroller, rootNode);
              markEdges(scroller);
              const observer = new ResizeObserver(() => markEdges(scroller));
              observer.observe(scroller);
              onCleanup(() => observer.disconnect());
            })
          }
        >
          <div class="mx-auto flex w-fit flex-col items-center">
            <div class="mb-3 flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-3xl bg-ws-bg px-4 py-1.5 text-xs text-ws-muted">
              <span>{t('workspaceIt.humansWithApproval')}</span>
              <For
                each={props.data().freigeber}
                fallback={
                  <span>{t('workspaceIt.humansWithApprovalNone')}</span>
                }
              >
                {(person) => (
                  <span class="flex items-center gap-1.5 rounded-full bg-ws-card-solid py-0.5 pr-2.5 pl-0.5 text-ws-ink">
                    <Avatar name={person.name} farbe={person.farbe} size={20} />
                    {person.name}
                  </span>
                )}
              </For>
            </div>
            <div class="h-6 w-px bg-ws-line" />
            <Show when={ceo()}>
              {(c) => (
                <div ref={rootNode}>
                  <AgentCard agent={c()} open={openTasks(c().id)} />
                </div>
              )}
            </Show>
            <Show when={team().length > 0}>
              <div class="h-8 w-px bg-ws-line" />
            </Show>
            <div class="flex gap-3">
              <For each={team()}>
                {(a, i) => (
                  <div class="relative flex flex-col items-center pt-8">
                    <span
                      class="absolute top-0 h-px bg-ws-line"
                      style={{
                        left: i() === 0 ? '50%' : '-0.375rem',
                        right: i() === team().length - 1 ? '50%' : '-0.375rem',
                      }}
                    />
                    <span class="absolute top-0 h-8 w-px bg-ws-line" />
                    <AgentCard agent={a} open={openTasks(a.id)} />
                  </div>
                )}
              </For>
            </div>
          </div>
        </div>
        <div class="ws-card mt-6 p-5">
          <h2 class="font-semibold">{t('workspaceIt.goals')}</h2>
          <ul class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <For each={props.data().ziele}>
              {(z) => (
                <li class="rounded-[10px] border border-ws-line p-3 text-sm">
                  <span class="ws-pill ws-pill-ok mb-1">
                    {z.status === 'active'
                      ? t('workspaceIt.goalActive')
                      : z.status}
                  </span>
                  <div>{z.title}</div>
                </li>
              )}
            </For>
          </ul>
        </div>
      </div>
    </>
  );
}

/** One agent: state, open tasks, budget; change its budget or pause it. */
function AgentCard(props: { agent: ItAgent; open: number }) {
  const change = useMutation(() => changeAgentMutationOptions());
  const [editing, setEditing] = createSignal(false);
  const [budget, setBudget] = createSignal(
    Math.round(props.agent.budgetMonthlyCents / 100)
  );
  const ceo = () => props.agent.role === 'ceo';
  const paused = () => props.agent.status === 'paused';
  const toggleEdit = () => {
    setBudget(Math.round(props.agent.budgetMonthlyCents / 100));
    setEditing(!editing());
  };
  return (
    <div class={cn('ws-card w-52 p-4', ceo() && 'border-2 border-ws-accent')}>
      <div class="flex items-start gap-3">
        <AgentTile
          icon={props.agent.icon}
          ceo={ceo()}
          size={40}
          iconSize={20}
          radius={12}
        />
        <div class="min-w-0">
          <div
            class="line-clamp-2 leading-tight font-semibold [overflow-wrap:anywhere] hyphens-auto"
            title={props.agent.name}
          >
            {props.agent.name}
          </div>
          <div class="flex items-center gap-1 whitespace-nowrap text-[11px] text-ws-muted">
            <StatusDot status={props.agent.status} />
            {statusText(props.agent.status)} ·{' '}
            {t('workspaceIt.taskCount', { count: props.open })}
          </div>
        </div>
      </div>
      <p class="mt-2 line-clamp-2 text-xs text-ws-muted">
        {props.agent.capabilities}
      </p>
      <BudgetBar
        class="mt-3"
        percent={spentShare(
          props.agent.spentMonthlyCents ?? 0,
          props.agent.budgetMonthlyCents
        )}
      />
      <div class="mt-1.5 flex items-center justify-between text-xs text-ws-muted">
        <Show
          when={editing()}
          fallback={
            <span>
              {euroCent(props.agent.spentMonthlyCents ?? 0)} /{' '}
              {euroCent(props.agent.budgetMonthlyCents)}
            </span>
          }
        >
          <form
            class="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              setEditing(false);
              change.mutate({ id: props.agent.id, budgetEuro: budget() });
            }}
          >
            <input
              class="ws-input !w-16 !py-0.5 text-xs"
              type="number"
              value={budget()}
              onInput={(e) => setBudget(Number(e.currentTarget.value))}
              aria-label={t('workspaceIt.budgetInEuro')}
            />
            <button type="submit" aria-label={t('workspaceIt.saveBudget')}>
              <CheckIcon class="size-3.5" />
            </button>
          </form>
        </Show>
        <span class="flex gap-1">
          <button
            type="button"
            onClick={toggleEdit}
            class="grid min-h-9 min-w-9 place-items-center rounded-lg p-1 hover:bg-ws-bg md:min-h-0 md:min-w-0"
            aria-label={t('workspaceIt.changeBudget')}
            title={t('workspaceIt.changeBudget')}
          >
            <PencilSimpleIcon class="size-[13px]" />
          </button>
          <button
            type="button"
            onClick={() =>
              change.mutate({ id: props.agent.id, pause: !paused() })
            }
            class="grid min-h-9 min-w-9 place-items-center rounded-lg p-1 hover:bg-ws-bg md:min-h-0 md:min-w-0"
            aria-label={
              paused() ? t('workspaceIt.resume') : t('workspaceIt.pause')
            }
            title={paused() ? t('workspaceIt.resume') : t('workspaceIt.pause')}
          >
            <Show when={paused()} fallback={<PauseIcon class="size-[13px]" />}>
              <PlayIcon class="size-[13px]" />
            </Show>
          </button>
        </span>
      </div>
    </div>
  );
}
