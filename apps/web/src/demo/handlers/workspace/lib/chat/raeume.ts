/**
 * The chat's rooms on Macro: the workspace writes into the viewer's Macro
 * channels and direct messages (the comms domain's own store), so whatever
 * it posts shows in the workspace's communication page and in Macro's own
 * channel view alike, live.
 *
 * Agent rooms: an agent of the digital team that is also a Macro agent
 * teammate (same name) talks in the viewer's direct message with that
 * teammate and writes as itself. Any other agent gets a private channel of
 * the person, named after the agent and remembered here, and writes over the
 * person's account as „[Name] text“ (the original's Macro adapter did the
 * same); the page shows such a message as the agent's.
 */
import { getDemoStore } from '../../../../store/current';
import type { DemoStore } from '../../../../store/store';
import { teamAgents, teamOf } from '../../../auth/model';
import { createChannel } from '../../../channels-calls-notifications/channels';
import { postMessage } from '../../../channels-calls-notifications/messages';
import {
  activeParticipants,
  type ChannelRow,
  commsTables,
} from '../../../channels-calls-notifications/model';
import type { PcAgent } from '../paperclip';
import type { Persona } from '../personas';
import { readJson, updateJson } from '../store';

/** Agent rooms without a Macro teammate: "<person>|<agent>" → channel id. */
const AGENTEN_RAEUME = 'chat-agentenraeume';

/** How a message written over the person's account names its agent. */
export const AGENT_PRAEFIX = /^\[([^\]\n]{1,60})\] /;

/** A message the person just sent through Macro is not posted again. */
const SCHON_GESENDET_MS = 60_000;

const gleich = (a: string | undefined | null, b: string | undefined | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

function store(): DemoStore {
  return getDemoStore();
}

/** The Macro agent teammates on the person's team. */
export function macroAgenten(p: Persona): { userId: string; name: string }[] {
  const s = store();
  const team = teamOf(s, p.userId);
  if (!team) return [];
  return teamAgents(s)
    .list((row) => !row.removed && row.agent.teamId === team.id)
    .map((row) => ({ userId: row.agent.userId, name: row.agent.name }));
}

/** The Macro teammate an agent of the digital team is, by name or title. */
export function macroAgentFuer(
  p: Persona,
  agent: Pick<PcAgent, 'name'> & { title?: string | null }
): { userId: string; name: string } | undefined {
  return macroAgenten(p).find(
    (m) => gleich(m.name, agent.name) || gleich(m.name, agent.title)
  );
}

/** The agent of the digital team a Macro teammate is, by name or title. */
export function pcAgentFuer(
  roh: readonly PcAgent[],
  macroName: string
): PcAgent | undefined {
  return roh.find(
    (a) => gleich(a.name, macroName) || gleich(a.title, macroName)
  );
}

function kanal(id: string): ChannelRow | undefined {
  const row = commsTables(store()).channels.get(id);
  return row && !row.deletedAt ? row : undefined;
}

export function istTeilnehmer(channelId: string, userId: string): boolean {
  const row = kanal(channelId);
  return !!row && activeParticipants(row).some((m) => gleich(m.userId, userId));
}

/** The other person of a direct message, from the viewer's side. */
export function gegenueber(
  channelId: string,
  userId: string
): string | undefined {
  const row = kanal(channelId);
  if (!row || row.channelType !== 'direct_message') return undefined;
  return activeParticipants(row).find((m) => !gleich(m.userId, userId))?.userId;
}

/** The direct message of two people, created when there is none. */
export function direktRaum(von: string, an: string): string {
  const s = store();
  const vorhanden = commsTables(s).channels.list(
    (row) =>
      row.channelType === 'direct_message' &&
      !row.deletedAt &&
      row.participants.length === 2 &&
      row.participants.some((m) => m.userId === von) &&
      row.participants.some((m) => m.userId === an)
  )[0];
  if (vorhanden) return vorhanden.id;
  return createChannel(s, {
    ownerId: von,
    channelType: 'direct_message',
    participants: [an],
  }).id;
}

/**
 * Agent rooms of private channels, of one person: channel id → agent id.
 * Only rooms the person is still in count; one they left is no agent room.
 */
export function eigeneAgentenRaeume(p: Persona): Record<string, string> {
  const karte = readJson<Record<string, string>>(AGENTEN_RAEUME, {});
  const out: Record<string, string> = {};
  for (const [schluessel, channelId] of Object.entries(karte)) {
    if (!schluessel.startsWith(`${p.id}|`)) continue;
    if (!istTeilnehmer(channelId, p.userId)) continue;
    out[channelId] = schluessel.slice(p.id.length + 1);
  }
  return out;
}

/** The room an agent takes tasks in, for this person; created when needed. */
export function agentRaum(
  p: Persona,
  agent: Pick<PcAgent, 'id' | 'name'> & { title?: string | null }
): { id: string; macroUserId?: string } {
  const macro = macroAgentFuer(p, agent);
  if (macro)
    return {
      id: direktRaum(p.userId, macro.userId),
      macroUserId: macro.userId,
    };
  const schluessel = `${p.id}|${agent.id}`;
  const vorhanden = readJson<Record<string, string>>(AGENTEN_RAEUME, {})[
    schluessel
  ];
  if (vorhanden && istTeilnehmer(vorhanden, p.userId)) return { id: vorhanden };
  const neu = createChannel(store(), {
    ownerId: p.userId,
    channelType: 'private',
    name: agent.name,
    participants: [],
  });
  updateJson<Record<string, string>>(AGENTEN_RAEUME, {}, (k) => ({
    ...k,
    [schluessel]: neu.id,
  }));
  return { id: neu.id };
}

/** Whether the person sent this text into the room a moment ago (through Macro). */
function eben(channelId: string, userId: string, text: string): boolean {
  const jetzt = Date.now();
  return commsTables(store())
    .messages.list(
      (m) =>
        m.parentType === 'channel' &&
        m.parentId === channelId &&
        !m.threadId &&
        !m.deletedAt &&
        m.senderId === userId
    )
    .some(
      (m) =>
        jetzt - new Date(m.createdAt).getTime() < SCHON_GESENDET_MS &&
        m.content.trim() === text.trim()
    );
}

/** A message of the person, unless they just sent the same one themselves. */
export function alsPerson(channelId: string, p: Persona, text: string): void {
  if (eben(channelId, p.userId, text)) return;
  postMessage(store(), {
    parent: { type: 'channel', id: channelId },
    senderId: p.userId,
    content: text,
  });
}

/**
 * A message of an agent: as the Macro teammate when there is one, else over
 * the person's account with the agent's name in front.
 */
export function alsAgent(
  channelId: string,
  p: Persona,
  agent: { name: string; macroUserId?: string },
  text: string
): void {
  postMessage(store(), {
    parent: { type: 'channel', id: channelId },
    senderId: agent.macroUserId ?? p.userId,
    content: agent.macroUserId ? text : `[${agent.name.slice(0, 60)}] ${text}`,
    notificationPolicy: 'Silent',
  });
}
