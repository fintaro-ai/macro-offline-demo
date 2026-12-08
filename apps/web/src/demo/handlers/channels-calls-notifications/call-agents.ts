/**
 * The brand's AI as a member of the workspace. In a branded world (a Kira or
 * Fintaro kit, by link or picked) the kit's house AI (`housePersonaForKit`:
 * Kira, Fintaro) is its own person: an agent account (`isAgent`, the
 * original Agent tag), a member of the viewer's team, in the directory for
 * mentions and assignees, and a direct message that greets the viewer
 * (`house-ai.ts` answers it), and that DM offers no call
 * (`silentCallChannels`). With the demo's tools and the live agent
 * offered, the brand's live agent persona (`personaForKit`: also Fintaro
 * under Original Macro) has that account, and the conversation's own Call
 * button calls it (`agent/call/`). Its calls join the agent to the fake room as a program
 * participant (`macro.program`, the original Agent badge, no camera, no
 * random speaking), and their transcript holds only what the agent said.
 *
 * On the plain Original Macro page every load removes the account and its
 * conversation again, so it stays macro main.
 */
import { bootKitId } from '../../agent/persona/current';
import { housePersonaForKit, personaForKit } from '../../agent/persona/persona';
import { initialsAvatar } from '../../seed/avatars';
import {
  demoAgentOffered,
  setDemoSilentCallChannels,
} from '../../settings/access';
import { registerLoadHook } from '../../store/hooks';
import { ids, macroUserId } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { DEMO_TOOLS } from '../../tools';
import {
  type DemoUserRow,
  memberId,
  teamMembers,
  teamOf,
  users,
} from '../auth/model';
import { favoritesTable, historyTable } from '../storage-drive-projects/model';
import { createChannel } from './channels';
import { postMessage } from './messages';
import {
  type CallRow,
  commsTables,
  nowIso,
  personOf,
  setDemoAccountLabel,
  type TranscriptSegment,
  timeOf,
  viewerId,
} from './model';

/** Call agents' addresses end here; other agent accounts are not called. */
export const CALL_AGENT_DOMAIN = 'call-agents.demo.invalid';

/** The `macro.program` attribute a call agent joins the room with. */
export const CALL_AGENT_PROGRAM = 'demo-live-agent';

/** What the backend needs of a persona: who it is and its name. */
export type CallAgentPersona = { id: string; name: string };

export function callAgentUserId(personaId: string): string {
  return macroUserId(`${personaId}@${CALL_AGENT_DOMAIN}`);
}

/** The persona's conversation with the viewer: one stable id per persona. */
export function callAgentDmId(personaId: string): string {
  return ids.uuid(`call-agent-dm:${personaId}`);
}

function callAgentRows(store: DemoStore): DemoUserRow[] {
  return users(store).list(
    (row) => row.isAgent && row.email.endsWith(`@${CALL_AGENT_DOMAIN}`)
  );
}

export function isCallAgent(store: DemoStore, userId: string): boolean {
  const row = users(store).get(userId);
  return Boolean(row?.isAgent && row.email.endsWith(`@${CALL_AGENT_DOMAIN}`));
}

/** A call with a call agent in the room: its transcript is what it said. */
export function isAgentCall(store: DemoStore, call: CallRow): boolean {
  return (call.liveColleagues ?? []).some((id) => isCallAgent(store, id));
}

/** How a call agent stands in the RTC ticket (`fake-livekit.ts`). */
export function callAgentTicket(
  store: DemoStore,
  userId: string
):
  | { identity: string; name: string; camera: false; program: string }
  | undefined {
  if (!isCallAgent(store, userId)) return undefined;
  const row = users(store).get(userId)!;
  return {
    identity: userId,
    name: [row.firstName, row.lastName].filter(Boolean).join(' '),
    camera: false,
    program: CALL_AGENT_PROGRAM,
  };
}

/** The AI label after the name, in the world's language. */
function aiLabel(store: DemoStore): string {
  return store.locale === 'de' ? '· KI' : '· AI';
}

/**
 * The first message: an invitation to call when calling is offered (the
 * demo's tools), else an introduction as a new member of the team.
 */
function greeting(store: DemoStore, name: string, calls: boolean): string {
  if (calls) {
    return store.locale === 'de'
      ? `Hallo, ich bin ${name}, eine KI. Rufen Sie mich hier an, dann zeige ich Ihnen Macro, während wir sprechen.`
      : `Hi, I’m ${name}, an AI. Call me here and I’ll show you around Macro while we talk.`;
  }
  const viewer = personOf(viewerId(store))?.firstName;
  const hello = viewer ? ` ${viewer}` : '';
  return store.locale === 'de'
    ? `Hallo${hello}, ich bin ${name}, eine KI in Ihrem Team. Schreiben Sie mir hier oder erwähnen Sie mich mit @${name}, und weisen Sie mir gern Aufgaben zu. Fragen Sie mich zum Beispiel, was ich kann.`
    : `Hi${hello}, I’m ${name}, an AI on your team. Write to me here or mention me with @${name}, and feel free to assign me tasks. Ask me, for example, what I can do.`;
}

/**
 * Removes a call agent and everything that names it: its conversations,
 * their messages, the calls held in them or with it (the world is stored
 * per locale, shared with the plain page, so no orphaned call may stay in
 * Calls or Recents), and their activity, notification, mute, section,
 * history and favourite rows.
 */
function removeCallAgent(store: DemoStore, row: DemoUserRow): void {
  const tables = commsTables(store);
  const channelIds = new Set(
    tables.channels
      .list((channel) =>
        channel.participants.some(
          (participant) => participant.userId === row.id
        )
      )
      .map((channel) => channel.id)
  );
  const callIds = new Set(
    tables.calls
      .list(
        (call) =>
          (call.channelId !== null && channelIds.has(call.channelId)) ||
          call.createdBy === row.id ||
          (call.liveColleagues ?? []).includes(row.id) ||
          call.participants.some((participant) => participant.userId === row.id)
      )
      .map((call) => call.id)
  );
  const gone = new Set([...channelIds, ...callIds]);
  for (const message of tables.messages.list(
    (message) =>
      gone.has(message.id) ||
      gone.has(message.parentId) ||
      message.senderId === row.id
  )) {
    gone.add(message.id);
    tables.messages.remove(message.id);
  }
  for (const activity of tables.activities.list(
    (activity) => gone.has(activity.parentId) || activity.actorId === row.id
  )) {
    tables.activities.remove(activity.id);
  }
  for (const notification of tables.notifications.list(
    (notification) =>
      gone.has(notification.entityId) ||
      notification.senderId === row.id ||
      (notification.messageId !== null && gone.has(notification.messageId))
  )) {
    tables.notifications.remove(notification.id);
  }
  for (const unsubscribe of tables.unsubscribes.list((unsubscribe) =>
    gone.has(unsubscribe.item_id)
  )) {
    tables.unsubscribes.remove(unsubscribe.id);
  }
  for (const section of tables.sections.list((section) =>
    section.channelIds.some((id) => channelIds.has(id))
  )) {
    tables.sections.update(section.id, {
      channelIds: section.channelIds.filter((id) => !channelIds.has(id)),
    });
  }
  for (const viewed of historyTable(store).list((viewed) =>
    gone.has(viewed.entityId)
  )) {
    historyTable(store).remove(viewed.id);
  }
  for (const favorite of favoritesTable(store).list((favorite) =>
    gone.has(favorite.entityId)
  )) {
    favoritesTable(store).remove(favorite.id);
  }
  for (const id of callIds) tables.calls.remove(id);
  for (const id of channelIds) tables.channels.remove(id);
  for (const member of teamMembers(store).list(
    (member) => member.user_id === row.id
  )) {
    teamMembers(store).remove(member.id);
  }
  users(store).remove(row.id);
  setDemoAccountLabel(row.id, undefined);
}

/**
 * Makes `persona` the one call agent: its account, its membership in the
 * viewer's team and its conversation with the viewer (a greeting on first
 * creation, inviting a call when `calls`), the other personas' removed.
 * `undefined` removes them all. Says whether anything changed.
 */
export function syncCallAgent(
  store: DemoStore,
  persona: CallAgentPersona | undefined,
  options: { calls?: boolean } = {}
): boolean {
  const calls = options.calls ?? true;
  const userId = persona ? callAgentUserId(persona.id) : undefined;
  let changed = false;
  for (const row of callAgentRows(store)) {
    if (row.id === userId) continue;
    removeCallAgent(store, row);
    changed = true;
  }
  if (!persona || !userId) return changed;

  const label = aiLabel(store);
  const avatarUrl = initialsAvatar(persona.name);
  // Shown as "Kira · KI" wherever the account appears by name.
  setDemoAccountLabel(userId, { name: `${persona.name} ${label}`, avatarUrl });
  const existing = users(store).get(userId);
  if (
    existing?.firstName !== persona.name ||
    existing.lastName !== label ||
    existing.avatarUrl !== avatarUrl
  ) {
    const createdAt = existing?.createdAt ?? nowIso();
    users(store).upsert({
      id: userId,
      email: `${persona.id}@${CALL_AGENT_DOMAIN}`,
      firstName: persona.name,
      lastName: label,
      avatarUrl,
      licenseStatus: 'active',
      tutorialComplete: true,
      isAgent: true,
      hasTrialed: false,
      hasChromeExt: false,
      aiDataConsent: false,
      referralCode: '',
      permissions: [],
      language: null,
      group: null,
      createdAt,
    });
    changed = true;
  }

  // A member of the viewer's team, like a hired agent teammate.
  const viewer = viewerId(store);
  const team = teamOf(store, viewer);
  if (team && !teamMembers(store).get(memberId(team.id, userId))) {
    teamMembers(store).upsert({
      id: memberId(team.id, userId),
      team_id: team.id,
      user_id: userId,
      role: 'member',
      plan: 'premium',
      crm_access: false,
    });
    changed = true;
  }

  const dmId = callAgentDmId(persona.id);
  if (!commsTables(store).channels.get(dmId)) {
    createChannel(store, {
      id: dmId,
      ownerId: viewer,
      channelType: 'direct_message',
      participants: [userId],
    });
    postMessage(store, {
      parent: { type: 'channel', id: dmId },
      senderId: userId,
      content: greeting(store, persona.name, calls),
      notificationPolicy: 'Silent',
    });
    changed = true;
  }
  return changed;
}

/**
 * Adds a line the agent said to the running call's transcript, timed from
 * the call's start like the original's segments. Undefined when the call
 * has ended.
 */
export function appendCallTranscript(
  store: DemoStore,
  callId: string,
  speakerId: string,
  content: string,
  now = Date.now()
): TranscriptSegment | undefined {
  const calls = commsTables(store).calls;
  const call = calls.get(callId);
  if (!call?.isActive || !content.trim()) return undefined;
  const startedAt = Math.max(now, timeOf(call.startedAt));
  const segment: TranscriptSegment = {
    transcriptId: `${call.id}:agent:${call.transcript.length}`,
    sequenceNum: call.transcript.length,
    speakerId,
    content: content.trim(),
    startedAt: new Date(startedAt).toISOString(),
    endedAt: new Date(startedAt + 1000).toISOString(),
  };
  calls.update(call.id, { transcript: [...call.transcript, segment] });
  return segment;
}

/**
 * Whether this page offers calling the agent: the demo's tools with the live
 * agent offered. Without them a branded world still has its house AI.
 */
function callsOffered(): boolean {
  return DEMO_TOOLS && demoAgentOffered();
}

/**
 * The persona of the kit this page boots with: the live agent's when calls
 * are offered, else the kit's house AI, if it brings one.
 */
export function bootAgentPersona(
  kitId = bootKitId(),
  calls = callsOffered()
): CallAgentPersona | undefined {
  return calls ? personaForKit(kitId) : housePersonaForKit(kitId);
}

/**
 * The conversations whose call nobody would answer: the house AI's DM while
 * calls are not offered (no live agent speaks). The app hides calling there
 * (`demoCallOffered`), as macro main does in an agent DM.
 */
export function silentCallChannels(
  persona: CallAgentPersona | undefined,
  calls: boolean
): string[] {
  return persona && !calls ? [callAgentDmId(persona.id)] : [];
}

registerLoadHook((store) => {
  const calls = callsOffered();
  const persona = bootAgentPersona(bootKitId(), calls);
  syncCallAgent(store, persona, { calls });
  setDemoSilentCallChannels(silentCallChannels(persona, calls));
});
