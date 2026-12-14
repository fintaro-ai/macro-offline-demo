/**
 * The shell's digital team: four agent teammates on the viewer's team while
 * the workspace shell is on (`WORKSPACE_SHELL`: `?workspace-shell`, or `VITE_WORKSPACE_SHELL=true`).
 *
 * Not a seed: a seed would change the seed version and reseed every saved
 * world, and a seed's output must not depend on the URL. A load hook adds the
 * team while the shell is on and takes it out again while it is off, so a
 * world with the shell off shows only Macro's own team and chat. The team's
 * direct messages stay in that demo world for the next switch back.
 *
 * Rows follow what `POST /team_agents` writes (team-agents.ts): an agent user,
 * its team membership, and the agent with its computer. Ids come from fixed
 * keys, so every load writes the same rows; an agent the visitor removed
 * stays removed while the shell stays on.
 */

import { WORKSPACE_SHELL } from '@core/constant/featureFlags';
import type { TeamAgent } from '@service-auth/generated/schemas/teamAgent';
import type { DemoText } from '../../seed/world';
import { registerLoadHook } from '../../store/hooks';
import { ids, macroUserId } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import {
  type ActivityRow,
  type ChannelRow,
  commsTables,
  type MessageRow,
  type NotificationRow,
} from '../channels-calls-notifications/model';
import {
  type DemoTeamAgent,
  type DemoUserRow,
  memberId,
  teamAgents,
  teamMembers,
  teamOf,
  users,
} from './model';

type WorkspaceAgentSeed = {
  key: string;
  name: DemoText;
  job: DemoText;
  status: TeamAgent['status'];
};

const WORKSPACE_AGENTS: readonly WorkspaceAgentSeed[] = [
  {
    key: 'ceo',
    name: { de: 'CEO-Agent', en: 'CEO agent' },
    job: {
      de: 'Koordiniert das digitale Team und verteilt Aufgaben',
      en: 'Coordinates the digital team and hands out work',
    },
    status: 'running',
  },
  {
    key: 'sales',
    name: { de: 'Vertriebs-Agent', en: 'Sales agent' },
    job: {
      de: 'Bereitet Angebote vor und pflegt die Pipeline',
      en: 'Prepares quotes and keeps the pipeline current',
    },
    status: 'running',
  },
  {
    key: 'accounting',
    name: { de: 'Buchhaltungs-Agent', en: 'Accounting agent' },
    job: {
      de: 'Sammelt Belege für die Steuerberatung',
      en: 'Collects receipts for the tax adviser',
    },
    status: 'failed',
  },
  {
    key: 'research',
    name: { de: 'Recherche-Agent', en: 'Research agent' },
    job: {
      de: 'Sucht Informationen und fasst sie zusammen',
      en: 'Finds information and sums it up',
    },
    status: 'paused',
  },
];

const DAY_MS = 86_400_000;

function agentEmail(key: string): string {
  return `${key}@agents.demo.invalid`;
}

function workspaceAgentRows(
  store: DemoStore,
  viewer: DemoUserRow,
  teamId: string
) {
  const text = (value: DemoText) => value[store.locale];
  return WORKSPACE_AGENTS.map((seed, index) => {
    const id = ids.uuid(`workspace-agent:${seed.key}`);
    const email = agentEmail(seed.key);
    const userId = macroUserId(email);
    const computerId = ids.uuid(`workspace-agent-computer:${seed.key}`);
    const createdAt = new Date(
      Date.now() - (30 - index) * DAY_MS
    ).toISOString();
    const name = text(seed.name);
    const user: DemoUserRow = {
      id: userId,
      email,
      firstName: name,
      lastName: '',
      avatarUrl: null,
      licenseStatus: 'active',
      tutorialComplete: true,
      isAgent: true,
      hasTrialed: false,
      hasChromeExt: false,
      aiDataConsent: false,
      referralCode: '',
      permissions: [],
      language: null,
      group: viewer.group,
      createdAt,
    };
    const teamAgent: DemoTeamAgent = {
      id,
      agent: {
        userId,
        teamId,
        name,
        jobDescription: text(seed.job),
        personality: '',
        createdBy: viewer.id,
        computerId,
        status: seed.status,
        createdAt,
      },
      computer: {
        id: computerId,
        name,
        size: 'standard',
        status: 'ready',
        vcpus: 4,
        memoryGib: 8,
        diskGib: 100,
        catalogEntry: 'offline-demo-standard',
        createdAt,
        purchasedBy: viewer.id,
        poweredOn: seed.status !== 'paused',
        canRestore: false,
        canUndoCancel: false,
        agentCount: 1,
        setupCompletedAt: createdAt,
      },
    };
    return {
      user,
      member: {
        id: memberId(teamId, userId),
        team_id: teamId,
        user_id: userId,
        role: 'member' as const,
        plan: 'premium' as const,
        crm_access: false,
      },
      teamAgent,
    };
  });
}

/** Adds the digital team to the viewer's team. */
function addWorkspaceAgents(store: DemoStore): void {
  const userId = store.session.userId;
  const viewer = userId ? users(store).get(userId) : undefined;
  const team = viewer ? teamOf(store, viewer.id) : undefined;
  if (!viewer || !team) return;
  for (const row of workspaceAgentRows(store, viewer, team.id)) {
    if (teamAgents(store).get(row.teamAgent.id)) continue;
    if (!users(store).get(row.user.id)) users(store).insert(row.user);
    if (!teamMembers(store).get(row.member.id))
      teamMembers(store).insert(row.member);
    teamAgents(store).insert(row.teamAgent);
  }
  restoreDirectMessages(store, team.id);
}

function withoutAgents(
  byUser: Record<string, string>,
  isAgent: (userId: string) => boolean
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(byUser).filter(([userId]) => !isAgent(userId))
  );
}

type WorkspaceDirectMessages = {
  channels: ChannelRow[];
  messages: MessageRow[];
  activities: ActivityRow[];
  notifications: NotificationRow[];
};

function directMessagesKey(teamId: string): string {
  return `auth:workspace-direct-messages:${teamId}`;
}

/** Restore the original ids and read state without replaying posts or alerts. */
function restoreDirectMessages(store: DemoStore, teamId: string): void {
  const key = directMessagesKey(teamId);
  const saved = store.kv.get<WorkspaceDirectMessages>(key);
  if (!saved) return;

  const comms = commsTables(store);
  for (const row of saved.channels) comms.channels.upsert(row);
  for (const row of saved.messages) comms.messages.upsert(row);
  for (const row of saved.activities) comms.activities.upsert(row);
  for (const row of saved.notifications) comms.notifications.upsert(row);
  store.kv.delete(key);
}

/** Hide agent DMs and remove the agents' traces in shared channels. */
function removeAgentChat(
  store: DemoStore,
  agentIds: readonly string[],
  teamId: string
): void {
  const isAgent = (userId: string | null | undefined) =>
    !!userId && agentIds.includes(userId);
  const comms = commsTables(store);
  const rooms = comms.channels.list(
    (row) =>
      row.channelType === 'direct_message' &&
      row.participants.some((m) => isAgent(m.userId))
  );
  const roomIds = new Set(rooms.map((room) => room.id));
  const inRoom = (row: MessageRow | ActivityRow) =>
    row.parentType === 'channel' && roomIds.has(row.parentId);
  const messages = comms.messages.list((m) => inRoom(m) || isAgent(m.senderId));
  const activities = comms.activities.list(
    (a) => inRoom(a) || isAgent(a.actorId)
  );
  const notifications = comms.notifications.list(
    (n) => roomIds.has(n.entityId) || isAgent(n.senderId) || isAgent(n.userId)
  );

  // Keep the entire conversation, including the visitor's side. Saving only
  // these rooms lets the visitor edit unrelated channels while the shell is off.
  if (rooms.length > 0) {
    const saved: WorkspaceDirectMessages = {
      channels: rooms,
      messages: messages.filter(inRoom),
      activities: activities.filter(inRoom),
      notifications: notifications.filter((n) => roomIds.has(n.entityId)),
    };
    store.kv.set(directMessagesKey(teamId), saved);
  }

  for (const message of messages) comms.messages.remove(message.id);
  for (const activity of activities) comms.activities.remove(activity.id);
  for (const notification of notifications)
    comms.notifications.remove(notification.id);
  for (const room of rooms) comms.channels.remove(room.id);
  for (const channel of comms.channels.list((row) =>
    row.participants.some((m) => isAgent(m.userId))
  ))
    comms.channels.update(channel.id, {
      participants: channel.participants.filter((m) => !isAgent(m.userId)),
      viewedAt: withoutAgents(channel.viewedAt, isAgent),
      interactedAt: withoutAgents(channel.interactedAt, isAgent),
    });
  for (const message of comms.messages.list((m) =>
    m.reactions.some((r) => r.users.some(isAgent))
  ))
    comms.messages.update(message.id, {
      reactions: message.reactions
        .map((r) => ({ ...r, users: r.users.filter((u) => !isAgent(u)) }))
        .filter((r) => r.users.length > 0),
    });
}

/** Takes the digital team out of every team, users and chat included. */
function removeWorkspaceAgents(store: DemoStore): void {
  const agentIds = WORKSPACE_AGENTS.map((seed) =>
    macroUserId(agentEmail(seed.key))
  );
  // A world that never had the team stays untouched, not even an empty table.
  if (!agentIds.some((userId) => users(store).get(userId))) return;
  // The viewer may have signed out or switched teams since the last load.
  const agent = teamAgents(store).list((row) =>
    agentIds.includes(row.agent.userId)
  )[0];
  if (!agent) return;
  removeAgentChat(store, agentIds, agent.agent.teamId);
  for (const seed of WORKSPACE_AGENTS) {
    const userId = macroUserId(agentEmail(seed.key));
    if (!users(store).get(userId)) continue;
    teamAgents(store).remove(ids.uuid(`workspace-agent:${seed.key}`));
    for (const member of teamMembers(store).list(
      (row) => row.user_id === userId
    )) {
      teamMembers(store).remove(member.id);
    }
    users(store).remove(userId);
  }
}

/** Puts the digital team on the viewer's team, or takes it off. */
export function syncWorkspaceAgents(store: DemoStore, on: boolean): void {
  if (on) addWorkspaceAgents(store);
  else removeWorkspaceAgents(store);
}

registerLoadHook((store) => syncWorkspaceAgents(store, WORKSPACE_SHELL));
