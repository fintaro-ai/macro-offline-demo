/**
 * Calling the live agent (`agent/call/`): with the demo's tools the brand's
 * agent persona (Fintaro, Kira under a Kira kit) has an agent account and a
 * direct message with the viewer, so the conversation's own Call button
 * calls it. Its calls join the agent to the fake room as a program
 * participant (`macro.program`, the original Agent badge, no camera, no
 * random speaking), and their transcript holds only what the agent said.
 *
 * Without the tools, or with the agent hidden, every load removes the
 * account and its conversation again, so the plain page stays macro main.
 */
import { personaForKit } from '../../agent/persona/persona';
import { demoAgentOffered } from '../../settings/access';
import { registerLoadHook } from '../../store/hooks';
import { ids, macroUserId } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { readBootSnapshot } from '../../studio/engine/persistence';
import { DEMO_TOOLS } from '../../tools';
import { type DemoUserRow, users } from '../auth/model';
import { createChannel } from './channels';
import { postMessage } from './messages';
import {
  type CallRow,
  commsTables,
  nowIso,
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

function greeting(store: DemoStore, name: string): string {
  return store.locale === 'de'
    ? `Hallo, ich bin ${name}, eine KI. Rufen Sie mich hier an, dann zeige ich Ihnen Macro, während wir sprechen.`
    : `Hi, I’m ${name}, an AI. Call me here and I’ll show you around Macro while we talk.`;
}

function removeCallAgent(store: DemoStore, row: DemoUserRow): void {
  const tables = commsTables(store);
  for (const channel of tables.channels.list((channel) =>
    channel.participants.some((participant) => participant.userId === row.id)
  )) {
    for (const message of tables.messages.list(
      (message) => message.parentId === channel.id
    )) {
      tables.messages.remove(message.id);
    }
    tables.channels.remove(channel.id);
  }
  users(store).remove(row.id);
}

/**
 * Makes `persona` the one call agent: its account and its conversation with
 * the viewer (a greeting on first creation), the other personas' removed.
 * `undefined` removes them all. Says whether anything changed.
 */
export function syncCallAgent(
  store: DemoStore,
  persona: CallAgentPersona | undefined
): boolean {
  const userId = persona ? callAgentUserId(persona.id) : undefined;
  let changed = false;
  for (const row of callAgentRows(store)) {
    if (row.id === userId) continue;
    removeCallAgent(store, row);
    changed = true;
  }
  if (!persona || !userId) return changed;

  const label = aiLabel(store);
  const existing = users(store).get(userId);
  if (existing?.firstName !== persona.name || existing.lastName !== label) {
    const createdAt = existing?.createdAt ?? nowIso();
    users(store).upsert({
      id: userId,
      email: `${persona.id}@${CALL_AGENT_DOMAIN}`,
      firstName: persona.name,
      lastName: label,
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
      group: null,
      createdAt,
    });
    changed = true;
  }

  const dmId = callAgentDmId(persona.id);
  if (!commsTables(store).channels.get(dmId)) {
    const viewer = viewerId(store);
    createChannel(store, {
      id: dmId,
      ownerId: viewer,
      channelType: 'direct_message',
      participants: [userId],
    });
    postMessage(store, {
      parent: { type: 'channel', id: dmId },
      senderId: userId,
      content: greeting(store, persona.name),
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

/** The persona of the kit this page boots with, when the agent is offered. */
function bootPersona(): CallAgentPersona | undefined {
  if (!DEMO_TOOLS || !demoAgentOffered()) return undefined;
  const snapshot = readBootSnapshot();
  const kitId = snapshot?.kind === 'kit' ? snapshot.kit.id : snapshot?.kitId;
  return personaForKit(kitId);
}

registerLoadHook((store) => {
  syncCallAgent(store, bootPersona());
});
