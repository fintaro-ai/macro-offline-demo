/**
 * Live moments: who is looking at a channel (presence avatars), colleagues
 * typing and answering after Lena posts, a new @mention shortly after the
 * demo starts, and presenter hooks (`window.__MACRO_DEMO__.comms`).
 */
import { onGatewayClientFrame, emitGateway } from '../../runtime/ws/gateway';
import { detach, scheduleDemoEvent } from '../../runtime/timing';
import { getDemoStore } from '../../store/current';
import type { DemoStore } from '../../store/store';
import { startCall } from './calls';
import { requestAccess } from './channels';
import { isHouseAiConversation } from './house-ai';
import { emitMessageEvent, onViewerPost, postMessage, toggleReaction } from './messages';
import {
  activeParticipants,
  commsTables,
  type MessageRow,
  personOf,
  timeOf,
  userMention,
  viewerId,
} from './model';

/* ---------------------------------------------------------------- presence */

const TRACKED = new Map<string, number>();

function presenceOf(store: DemoStore, channelId: string): string[] {
  const viewer = viewerId(store);
  const channel = commsTables(store).channels.get(channelId);
  const watchers = (channel?.watchers ?? []).filter((id) => id !== viewer);
  return [viewer, ...watchers];
}

onGatewayClientFrame((frame, reply) => {
  if (typeof frame !== 'object' || frame === null) return;
  const message = frame as { type?: string; entity_type?: string; entity_id?: string; action?: string };
  if (message.type !== 'track_entity' || !message.entity_id || !message.entity_type) return;
  let store: DemoStore;
  try {
    store = getDemoStore();
  } catch {
    return;
  }
  if (message.action === 'close') {
    TRACKED.delete(message.entity_id);
    return;
  }
  TRACKED.set(message.entity_id, Date.now());
  const userIds =
    message.entity_type === 'channel' ? presenceOf(store, message.entity_id) : [viewerId(store)];
  reply({
    type: 'user_tracking_change',
    data: JSON.stringify({ entity_id: message.entity_id, entity_type: message.entity_type, user_ids: userIds }),
  });
});

/* -------------------------------------------------------- typing, replies */

const REPLIES: Record<'de' | 'en', string[]> = {
  de: [
    'Danke {name}, schaue ich mir gleich an! 👍',
    'Klingt gut – ich kümmere mich darum und melde mich bis morgen.',
    'Passt für mich. Soll ich das auch im Jour fixe ansprechen?',
    'Gute Idee! Ich stimme mich kurz mit dem Team ab.',
    'Erledigt ✅ Details stehen im Ticket.',
    'Verstanden, ich bereite eine kurze Übersicht vor.',
  ],
  en: [
    'Thanks {name}, I will take a look right away! 👍',
    'Sounds good – I will take care of it and get back to you by tomorrow.',
    'Works for me. Should I bring it up in the jour fixe too?',
    'Good idea! I will quickly align with the team.',
    'Done ✅ Details are in the ticket.',
    'Got it, I will prepare a short overview.',
  ],
};

let replyCount = 0;

/** Channels whose answers a show tells itself (`agent/show/`). */
const HELD_CHANNELS = new Set<string>();

/** No colleague answers a post in this channel by themselves, until released. */
export function holdAnswers(channelId: string, held: boolean): void {
  if (held) HELD_CHANNELS.add(channelId);
  else HELD_CHANNELS.delete(channelId);
}

export function typing(channelId: string, actor: string, active: boolean, threadId: string | null) {
  emitMessageEvent({ type: 'channel', id: channelId }, actor, { type: 'typing', active, thread_id: threadId, agent: null });
}

/** The colleague who answers in a channel: the last other person who wrote, else any member. */
function responder(store: DemoStore, row: MessageRow): string | undefined {
  const viewer = viewerId(store);
  const channel = commsTables(store).channels.get(row.parentId);
  if (!channel) return undefined;
  const members = activeParticipants(channel).map((participant) => participant.userId).filter((id) => id !== viewer);
  const recent = commsTables(store)
    .messages.list((message) => message.parentId === row.parentId && message.senderId !== viewer && members.includes(message.senderId))
    .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt))[0];
  return recent?.senderId ?? members[0];
}

/** A colleague types and answers a moment after the viewer posts. */
onViewerPost((store, row) => {
  if (row.parentType !== 'channel') return;
  // The house AI answers its own conversation (`house-ai.ts`).
  if (isHouseAiConversation(store, row.parentId)) return;
  if (HELD_CHANNELS.has(row.parentId)) return;
  const who = responder(store, row);
  if (!who) return;
  const threadId = row.threadId;
  const pool = REPLIES[store.locale];
  const text = pool[replyCount++ % pool.length]!.replace('{name}', personOf(viewerId(store))?.firstName ?? '');
  scheduleDemoEvent(1500, () => typing(row.parentId, who, true, threadId));
  scheduleDemoEvent(5500, () => {
    typing(row.parentId, who, false, threadId);
    postMessage(store, {
      parent: { type: 'channel', id: row.parentId },
      senderId: who,
      content: text,
      threadId,
    });
  });
  // Someone agrees with a reaction.
  scheduleDemoEvent(8000, () => {
    const fresh = commsTables(store).messages.get(row.id);
    if (fresh && !fresh.deletedAt) toggleReaction(store, fresh, who, '👍', true);
  });
});

/* ----------------------------------------------------- a mention on start */

const START_MENTION: Record<'de' | 'en', string> = {
  de: '{mention} kurze Bitte: Kannst du bis morgen die Preisfreigabe für Hofmann Maschinenbau bestätigen? Herr Hofmann möchte nächste Woche starten. 🙏',
  en: '{mention} quick request: could you confirm the price approval for Hofmann Maschinenbau by tomorrow? Mr Hofmann would like to start next week. 🙏',
};

let startScheduled = false;

/** Shortly after the app opens, Sophie types in #vertrieb and mentions Lena. */
export function scheduleStartMoment(store: DemoStore, delayMs = 25_000): void {
  if (startScheduled) return;
  startScheduled = true;
  const viewer = viewerId(store);
  if (!store.session.signedIn || !personOf(viewer) || personOf(viewer)?.key !== 'lena') return;
  const channel = commsTables(store).channels.list((row) => row.name === 'vertrieb' || row.name === 'sales')[0];
  const sophie = channel?.participants.find((participant) => personOf(participant.userId)?.key === 'sophie');
  if (!channel || !sophie) return;
  scheduleDemoEvent(delayMs, () => typing(channel.id, sophie.userId, true, null));
  scheduleDemoEvent(delayMs + 4500, () => {
    typing(channel.id, sophie.userId, false, null);
    postMessage(store, {
      parent: { type: 'channel', id: channel.id },
      senderId: sophie.userId,
      content: START_MENTION[store.locale].replace('{mention}', userMention(viewer)),
    });
  });
}

/* --------------------------------------------------------- presenter hooks */

type CommsDemoHooks = {
  /** A colleague calls Lena in their DM (the incoming call ring). */
  ring(personKey?: string): string | undefined;
  /** A colleague posts in a channel (by name) or DM, mentioning Lena when asked. */
  post(channelName: string, personKey: string, text: string, mention?: boolean): string | undefined;
  /** Someone asks to join a channel Lena owns. */
  requestAccess(channelName: string, personKey: string): string | undefined;
};

function channelByName(store: DemoStore, name: string) {
  return commsTables(store).channels.list((row) => row.name === name || row.id === name)[0];
}

function dmWith(store: DemoStore, key: string) {
  const viewer = viewerId(store);
  return commsTables(store).channels.list(
    (row) =>
      row.channelType === 'direct_message' &&
      row.participants.some((participant) => participant.userId === viewer) &&
      row.participants.some((participant) => personOf(participant.userId)?.key === key)
  )[0];
}

const hooks: CommsDemoHooks = {
  ring(personKey = 'max') {
    const store = getDemoStore();
    const dm = dmWith(store, personKey);
    const caller = dm?.participants.find((participant) => personOf(participant.userId)?.key === personKey);
    if (!dm || !caller) return undefined;
    return startCall(store, dm.id, caller.userId, { colleagues: [] }).id;
  },
  post(channelName, personKey, text, mention = false) {
    const store = getDemoStore();
    const channel = channelByName(store, channelName) ?? dmWith(store, channelName);
    const sender = channel?.participants.find((participant) => personOf(participant.userId)?.key === personKey);
    if (!channel || !sender) return undefined;
    return postMessage(store, {
      parent: { type: 'channel', id: channel.id },
      senderId: sender.userId,
      content: mention ? `${userMention(viewerId(store))} ${text}` : text,
    }).id;
  },
  requestAccess(channelName, personKey) {
    const store = getDemoStore();
    const channel = channelByName(store, channelName);
    const person = [...commsTables(store).channels.list().flatMap((row) => row.participants)].find(
      (participant) => personOf(participant.userId)?.key === personKey
    );
    if (!channel || !person) return undefined;
    return requestAccess(store, channel, person.userId).id;
  },
};

function exposeHooks(): void {
  const api = (window as unknown as { __MACRO_DEMO__?: Record<string, unknown> }).__MACRO_DEMO__;
  if (api && !('comms' in api)) {
    Object.defineProperty(api, 'comms', { configurable: true, value: hooks });
  }
}

exposeHooks();
detach(
  (async () => {
    await getDemoStore().ready;
    exposeHooks();
    scheduleStartMoment(getDemoStore());
  })(),
  'comms live moments'
);

export { emitGateway };
