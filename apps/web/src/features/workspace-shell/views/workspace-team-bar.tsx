import { t } from '@app/lib/i18n';
import { UserIcon } from '@core/component/UserIcon';
import { useSettingsState } from '@core/constant/SettingsState';
import { useUserId } from '@core/context/user';
import { useOpenDirectMessage } from '@core/util/open-direct-message';
import { queryReadyGate } from '@queries/gate';
import { useCurrentTeamQuery } from '@queries/team/teams';
import { useTeamAgentsQuery } from '@queries/team-agents/team-agents';
import type { TeamAgent } from '@service-auth/generated/schemas/teamAgent';
import { Dropdown } from '@ui';
import { For, Show } from 'solid-js';
import { match } from 'ts-pattern';
import { WorkspaceSphere } from '../components/workspace-mark';

/** How many teammates the bar shows before it adds a „+N“. */
const VISIBLE_TEAMMATES = 6;

function agentStatusLabel(agent: TeamAgent) {
  return match(agent.status)
    .with('running', () => t('workspaceShell.statusRunning'))
    .with('starting', () => t('workspaceShell.statusStarting'))
    .with('provisioning', () => t('workspaceShell.statusProvisioning'))
    .with('paused', () => t('workspaceShell.statusPaused'))
    .with('unhealthy', () => t('workspaceShell.statusUnhealthy'))
    .with('failed', () => t('workspaceShell.statusFailed'))
    .with('released', () => t('workspaceShell.statusReleased'))
    .exhaustive(() => '');
}

const needsAttention = (agent: TeamAgent) =>
  agent.status === 'unhealthy' || agent.status === 'failed';

/**
 * The bar above the workspace: the people on the team on the left, the
 * digital team (the team's agent teammates) as a pill in the middle. A
 * teammate's picture opens their card; the pill lists the agents, and one
 * opens a conversation with that agent.
 */
export function WorkspaceTeamBar() {
  const userId = useUserId();
  const team = useCurrentTeamQuery();
  const teamData = () => (queryReadyGate(team) ? team.data : undefined);
  const teamId = () => teamData()?.team.id ?? '';
  const agentsQuery = useTeamAgentsQuery(teamId, () => teamId() !== '');
  const agents = () =>
    (queryReadyGate(agentsQuery)
      ? agentsQuery.data?.agents
      : undefined
    )?.filter((agent) => agent.status !== 'released') ?? [];
  const agentIds = () =>
    new Set(agents().map((agent) => agent.userId.toLowerCase()));
  const teammates = () =>
    (teamData()?.members ?? [])
      .map((member) => member.user_id)
      .filter(
        (id) =>
          id.toLowerCase() !== userId()?.toLowerCase() &&
          !agentIds().has(id.toLowerCase())
      );
  const shown = () => teammates().slice(0, VISIBLE_TEAMMATES);
  const hidden = () => teammates().length - shown().length;
  const working = () =>
    agents().filter((agent) => agent.status === 'running').length;
  const attention = () => agents().filter(needsAttention).length;

  const openDirectMessage = useOpenDirectMessage();
  const settings = useSettingsState();

  return (
    <div
      data-ui="workspace-team-bar"
      class="workspace-glass relative z-10 mx-3 mt-3 flex h-[68px] shrink-0 items-center gap-3 px-4"
    >
      <div
        class="flex min-w-0 flex-1 items-center"
        role="group"
        aria-label={t('workspaceShell.teamLabel')}
      >
        <For each={shown()}>
          {(id, index) => (
            <div
              class="workspace-team-avatar relative size-9 shrink-0"
              classList={{ '-ml-1.5': index() > 0 }}
            >
              <UserIcon id={id} size="fill" />
            </div>
          )}
        </For>
        <Show when={hidden() > 0}>
          <span class="workspace-muted ml-2 text-xs font-medium tabular-nums">
            {t('workspaceShell.teamMore', { count: hidden() })}
          </span>
        </Show>
      </div>

      <Dropdown placement="bottom" gutter={8}>
        {/* The shell's own pill, not a Macro control: the trigger is bare and
            workspace-shell.css draws it. */}
        <Dropdown.Trigger
          appearance="bare"
          class="workspace-team-pill"
          aria-label={t('workspaceShell.teamOpen')}
          data-workspace-team-pill
        >
          <WorkspaceSphere size={34} />
          <span class="flex min-w-0 flex-col items-start text-left leading-tight">
            <span class="text-[11px] opacity-70">
              {t('workspaceShell.teamDigitalTeam')}
            </span>
            <span class="truncate text-sm font-semibold">
              <Show
                when={agents().length > 0}
                fallback={t('workspaceShell.teamNoAgents')}
              >
                {working() > 0
                  ? t('workspaceShell.teamWorking', { count: working() })
                  : t('workspaceShell.teamAgents', { count: agents().length })}
              </Show>
            </span>
          </span>
          <Show when={attention() > 0}>
            <span class="workspace-team-count ml-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums">
              {t('workspaceShell.teamAttention', { count: attention() })}
            </span>
          </Show>
        </Dropdown.Trigger>
        <Dropdown.Content class="min-w-[18rem] max-w-[24rem]">
          <Show when={agents().length > 0}>
            <Dropdown.Group>
              <For each={agents()}>
                {(agent) => (
                  <Dropdown.Item
                    class="gap-2.5 py-2"
                    onSelect={() => openDirectMessage(agent.userId)}
                  >
                    <div class="relative size-7 shrink-0">
                      <UserIcon
                        id={agent.userId}
                        size="fill"
                        name={agent.name}
                        suppressClick
                        showTooltip={false}
                      />
                    </div>
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="truncate text-sm text-ink">
                        {agent.name}
                      </span>
                      <span class="truncate text-xs text-ink-muted">
                        <Show
                          when={agent.jobDescription}
                          fallback={agentStatusLabel(agent)}
                        >
                          {(job) =>
                            t('workspaceShell.agentStatusJob', {
                              status: agentStatusLabel(agent),
                              job: job(),
                            })
                          }
                        </Show>
                      </span>
                    </span>
                  </Dropdown.Item>
                )}
              </For>
            </Dropdown.Group>
          </Show>
          <Dropdown.Group>
            <Dropdown.Item onSelect={() => settings.openSettings('Team')}>
              {agents().length > 0
                ? t('workspaceShell.teamTeamSettings')
                : t('workspaceShell.teamAddAgent')}
            </Dropdown.Item>
          </Dropdown.Group>
        </Dropdown.Content>
      </Dropdown>

      <div class="flex-1" />
    </div>
  );
}
