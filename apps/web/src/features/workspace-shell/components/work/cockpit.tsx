/**
 * The admin cockpit: what the team's agents do, what is in progress and
 * what waits for this person's approval. Presentation from the backend's
 * read; navigation and approving come in as callbacks.
 */
import { t } from '@app/lib/i18n';
import CheckSquareOffsetIcon from '@icon/system/regular/check-square-offset.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import ScreencastIcon from '@icon/system/regular/screencast.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import UsersIcon from '@icon/system/regular/users.svg';
import WrenchIcon from '@icon/system/regular/wrench.svg';
import XIcon from '@icon/system/regular/x.svg';
import { cn } from '@ui/utils/classname';
import { type Component, For, type JSX, Show } from 'solid-js';
import type { CockpitState } from '../../queries/work/types';
import { Kugel } from '../kugel';
import { Face } from './parts';
import { sinceText } from './time';

type CockpitPage = 'brain-approvals' | 'workshop' | 'approvals' | 'sandbox';

export type CockpitProps = {
  state: CockpitState;
  open: (page: CockpitPage) => void;
  /** Decide a sandbox step from here (`freigeben` / `ablehnen`). */
  decide: (id: string, approve: boolean) => void;
  deciding: boolean;
  /** The outcome of the last decision, shown under the list. */
  notice: string | null;
};

/** A task status as the original words it; unknown ones as they come. */
export function taskStatusText(status: string): string {
  const known: Record<string, () => string> = {
    todo: () => t('workspaceWork.taskOpen'),
    backlog: () => t('workspaceWork.taskOpen'),
    pending: () => t('workspaceWork.taskOpen'),
    in_progress: () => t('workspaceWork.taskInProgress'),
    in_review: () => t('workspaceWork.taskInReview'),
    done: () => t('workspaceWork.taskDone'),
    blocked: () => t('workspaceWork.taskBlocked'),
    cancelled: () => t('workspaceWork.taskCancelled'),
  };
  return known[status]?.() ?? status;
}

function presenceText(
  status: NonNullable<CockpitState['kollegen']>[number]['status'],
) {
  const texts: Record<typeof status, () => string> = {
    da: () => t('workspaceWork.presenceAvailable'),
    besprechung: () => t('workspaceWork.presenceMeeting'),
    fokus: () => t('workspaceWork.presenceFocus'),
    weg: () => t('workspaceWork.presenceAway'),
  };
  return texts[status]();
}

export function Cockpit(props: CockpitProps) {
  const team = () => props.state;
  return (
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4 @2xl:grid-cols-3">
      <section
        class="ws-card p-5 @2xl:col-span-2"
        aria-label={t('workspaceWork.cockpitAgentsAtWork')}
      >
        <h2 class="mb-3 flex items-center gap-2 font-semibold">
          <RobotIcon class="size-[17px]" />
          {t('workspaceWork.cockpitAgentsAtWork')}
        </h2>
        <Show when={!team().firma}>
          <p class="text-sm text-ws-muted">
            {t('workspaceWork.cockpitNoCompany')}
          </p>
        </Show>
        <Show when={team().firma && !team().agenten.length}>
          <p class="text-sm text-ws-muted">
            {t('workspaceWork.cockpitNoAgents')}
          </p>
        </Show>
        <ul class="grid grid-cols-[minmax(0,1fr)] gap-2.5 @xl:grid-cols-2">
          <For each={team().agenten}>
            {(agent) => (
              <li class="flex items-center gap-3 rounded-2xl bg-ws-glass-hi p-3">
                <Kugel
                  size={40}
                  zustand={agent.arbeitet ? 'arbeitet' : 'ruhe'}
                  schein={false}
                />
                <span class="min-w-0">
                  <span class="block font-medium">{agent.name}</span>
                  <span class="block truncate text-sm text-ws-muted">
                    {agent.arbeitet
                      ? t('workspaceWork.cockpitWorksOn', {
                          task:
                            agent.aufgabe ?? t('workspaceWork.cockpitATask'),
                        })
                      : t('workspaceWork.cockpitReady')}
                  </span>
                </span>
              </li>
            )}
          </For>
        </ul>
        <Show when={team().aufgaben.length}>
          <h3 class="mt-5 mb-2 font-semibold text-sm">
            {t('workspaceWork.cockpitTeamTasks', { count: team().inArbeit })}
          </h3>
          <ul class="divide-y divide-ws-line">
            <For each={team().aufgaben}>
              {(task) => (
                <li class="flex items-center gap-3 py-2 text-sm">
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-medium">{task.title}</span>
                    <span class="block text-ws-muted text-xs">
                      {task.agent} · {sinceText(task.createdAt)}
                    </span>
                  </span>
                  <span
                    class={cn(
                      'ws-pill shrink-0',
                      task.status === 'done'
                        ? 'ws-pill-ok'
                        : task.status === 'in_progress'
                          ? 'ws-pill-info'
                          : 'ws-pill-muted'
                    )}
                  >
                    {taskStatusText(task.status)}
                  </span>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </section>

      <section
        class="ws-card p-5"
        aria-label={t('workspaceWork.cockpitWaitsForYouLabel')}
      >
        <h2 class="mb-3 font-semibold">
          {t('workspaceWork.cockpitWaitsForYou')}
        </h2>
        <ul class="space-y-2">
          <For each={team().sandboxWartet}>
            {(waiting) => (
              <li class="rounded-2xl bg-ws-warn-soft p-3 text-sm">
                <div class="flex items-center gap-2 font-medium">
                  <ScreencastIcon class="size-4 text-ws-warn" />
                  {waiting.agent}
                </div>
                <p class="mt-0.5">{waiting.freigabe}</p>
                <div class="mt-2 flex gap-2">
                  <button
                    type="button"
                    class="ws-btn ws-btn-primary !py-1.5 text-xs"
                    disabled={props.deciding}
                    onClick={() => props.decide(waiting.id, true)}
                  >
                    <ShieldCheckIcon class="size-3.5" />
                    {t('workspaceWork.approve')}
                  </button>
                  <button
                    type="button"
                    class="ws-btn !py-1.5 text-xs"
                    disabled={props.deciding}
                    onClick={() => props.decide(waiting.id, false)}
                  >
                    <XIcon class="size-3.5" />
                    {t('workspaceWork.reject')}
                  </button>
                </div>
              </li>
            )}
          </For>
          <Show when={props.notice}>
            {(notice) => (
              <li class="text-sm text-ws-muted" role="status">
                {notice()}
              </li>
            )}
          </Show>
          <CountLink
            icon={ShieldCheckIcon}
            label={t('workspaceWork.cockpitKnowledgeApprovals')}
            count={team().wissenOffen}
            onClick={() => props.open('brain-approvals')}
          />
          <Show when={team().abnahmen !== null}>
            <CountLink
              icon={WrenchIcon}
              label={t('workspaceWork.cockpitAgentsToAccept')}
              count={team().abnahmen ?? 0}
              onClick={() => props.open('workshop')}
            />
          </Show>
          <Show when={team().teamFreigaben !== null}>
            <CountLink
              icon={CheckSquareOffsetIcon}
              label={t('workspaceWork.cockpitTeamApprovals')}
              count={team().teamFreigaben ?? 0}
              onClick={() => props.open('approvals')}
            />
          </Show>
          <Show when={team().sandbox}>
            <li>
              <button
                type="button"
                class="flex w-full items-center gap-3 rounded-2xl p-3 text-left text-sm hover:bg-ws-glass-hi"
                onClick={() => props.open('sandbox')}
              >
                <ScreencastIcon class="size-[18px] text-ws-muted" />
                <span class="flex-1">
                  {t('workspaceWork.cockpitWatchAgents')}
                </span>
                <span class="text-ws-muted">→</span>
              </button>
            </li>
          </Show>
        </ul>
        {/* Without a department there is no team to show */}
        <Show when={team().kollegen}>
          {(colleagues) => (
            <>
              <h2 class="mt-6 mb-3 flex items-center gap-2 font-semibold">
                <UsersIcon class="size-[17px]" />
                {t('workspaceWork.cockpitTeam')}
              </h2>
              <ul class="space-y-2">
                <For
                  each={colleagues()}
                  fallback={
                    <li class="text-ws-muted text-sm">
                      {t('workspaceWork.cockpitTeamAlone')}
                    </li>
                  }
                >
                  {(colleague) => (
                    <li class="flex items-center gap-2.5 text-sm">
                      <Face
                        name={colleague.name}
                        photo={colleague.foto}
                        color={colleague.farbe}
                        presence={colleague.status}
                        size={28}
                      />
                      <span class="min-w-0 flex-1 truncate">
                        {colleague.name}
                      </span>
                      <span class="text-ws-muted text-xs">
                        {colleague.statusText ?? presenceText(colleague.status)}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </>
          )}
        </Show>
      </section>

      <section
        class="ws-card p-5 @2xl:col-span-3"
        aria-label={t('workspaceWork.cockpitLogLabel')}
      >
        <h2 class="mb-3 font-semibold">{t('workspaceWork.cockpitLog')}</h2>
        <ul class="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2 @lg:grid-cols-2">
          <For
            each={team().protokoll}
            fallback={
              <li class="text-sm text-ws-muted">
                {t('workspaceWork.cockpitNothingYet')}
              </li>
            }
          >
            {(entry) => (
              <li class="flex gap-3 text-sm">
                <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ws-accent" />
                <span class="min-w-0 flex-1">
                  <b class="font-medium">{entry.agent}</b> · {entry.aktion}
                  <Show when={entry.titel}>
                    {(title) => <span class="text-ws-muted"> – {title()}</span>}
                  </Show>
                </span>
                <span class="shrink-0 text-ws-muted text-xs">
                  {sinceText(entry.createdAt)}
                </span>
              </li>
            )}
          </For>
        </ul>
      </section>
    </div>
  );
}

function CountLink(props: {
  icon: Component<JSX.SvgSVGAttributes<SVGSVGElement>>;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        class="flex w-full items-center gap-3 rounded-2xl bg-ws-glass-hi p-3 text-left hover:bg-ws-glass-strong"
        onClick={() => props.onClick()}
      >
        <props.icon
          class={cn(
            'size-[18px]',
            props.count ? 'text-ws-accent' : 'text-ws-muted'
          )}
        />
        <span class="flex-1 text-sm">{props.label}</span>
        <b class="text-lg">{props.count}</b>
      </button>
    </li>
  );
}
