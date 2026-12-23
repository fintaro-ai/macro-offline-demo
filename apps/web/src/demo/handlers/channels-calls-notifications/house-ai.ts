/**
 * The house AI answers (`call-agents.ts` makes it a member): a message in
 * its direct message, or a message that mentions it anywhere else (answered
 * in the thread), gets a reply a moment later, typed like a colleague's
 * (`agent/persona/answer.ts` words it with the live agent's matcher, and
 * with the demo's tools hands what it can show to the live agent).
 */
import { houseAiCallReply } from '../../agent/persona/call-reply';
import { personaById } from '../../agent/persona/persona';
import { detach, scheduleDemoEvent } from '../../runtime/timing';
import type { DemoStore } from '../../store/store';
import { users } from '../auth/model';
import { callAgentDmId, isCallAgent } from './call-agents';
import { emitMessageEvent, onViewerPost, postMessage } from './messages';
import {
  CALL_AGENT_DOMAIN,
  commsTables,
  type MessageRow,
  mentionedUserIds,
  plainText,
  timeOf,
} from './model';

const TYPING_MS = 900;
const ANSWER_MS = 2600;

/** The house AI in the world, if it has one: its account and persona. */
function houseAi(store: DemoStore) {
  const row = users(store).list(
    (user) => user.isAgent && user.email.endsWith(`@${CALL_AGENT_DOMAIN}`)
  )[0];
  const persona = row && personaById(row.email.split('@')[0] ?? '');
  return row && persona ? { userId: row.id, persona } : undefined;
}

function typing(
  channelId: string,
  actor: string,
  active: boolean,
  threadId: string | null
) {
  emitMessageEvent({ type: 'channel', id: channelId }, actor, {
    type: 'typing',
    active,
    thread_id: threadId,
    agent: null,
  });
}

/**
 * Where the AI answers `row`, if it was addressed: in its DM as the
 * conversation goes on, elsewhere in the thread of the message.
 */
export function houseAiReplyTarget(
  store: DemoStore,
  row: MessageRow
): { userId: string; channelId: string; threadId: string | null } | undefined {
  if (row.parentType !== 'channel') return undefined;
  const ai = houseAi(store);
  if (!ai || row.senderId === ai.userId) return undefined;
  if (row.parentId === callAgentDmId(ai.persona.id)) {
    return {
      userId: ai.userId,
      channelId: row.parentId,
      threadId: row.threadId,
    };
  }
  const mentioned =
    row.mentions.some((mention) => mention.entity_id === ai.userId) ||
    mentionedUserIds(row.content).includes(ai.userId);
  if (!mentioned) return undefined;
  return {
    userId: ai.userId,
    channelId: row.parentId,
    threadId: row.threadId ?? row.id,
  };
}

/**
 * The call under way in `channelId` that the AI is in, the latest one if
 * several are still marked active.
 */
function liveCallWith(
  store: DemoStore,
  channelId: string,
  userId: string
): string | undefined {
  const calls = commsTables(store).calls.list(
    (call) =>
      call.isActive &&
      call.channelId === channelId &&
      (call.liveColleagues ?? []).includes(userId)
  );
  let latest: (typeof calls)[number] | undefined;
  for (const call of calls) {
    if (!latest || timeOf(call.startedAt) > timeOf(latest.startedAt))
      latest = call;
  }
  return latest?.id;
}

/** Answers `row` as the house AI; resolves once the reply is posted. */
export async function answerAsHouseAi(
  store: DemoStore,
  row: MessageRow
): Promise<MessageRow | undefined> {
  const target = houseAiReplyTarget(store, row);
  const ai = houseAi(store);
  if (!target || !ai) return undefined;
  const { answerPersonaMessage } = await import('../../agent/persona/answer');
  const question = plainText(row.content, 1000);
  const answer = await answerPersonaMessage({
    request: question,
    persona: ai.persona,
    locale: store.locale,
  });
  const reply = postMessage(store, {
    parent: { type: 'channel', id: target.channelId },
    senderId: target.userId,
    content: answer.text,
    threadId: target.threadId,
  });
  // In a call with the AI, the call's session writes and speaks the answer
  // (and hands the request over); otherwise the chat hands over alone.
  const callId = liveCallWith(store, target.channelId, target.userId);
  const heard =
    callId !== undefined &&
    houseAiCallReply({
      callId,
      question,
      answer: answer.text,
      handOver: answer.handOver,
    });
  if (answer.handOver && !heard)
    detach(answer.handOver(), 'the house AI hand-over');
  return reply;
}

onViewerPost((store, row) => {
  const target = houseAiReplyTarget(store, row);
  if (!target) return;
  const { userId, channelId, threadId } = target;
  scheduleDemoEvent(TYPING_MS, () => typing(channelId, userId, true, threadId));
  scheduleDemoEvent(ANSWER_MS, async () => {
    typing(channelId, userId, false, threadId);
    // The message may have been deleted meanwhile.
    const fresh = commsTables(store).messages.get(row.id);
    if (!fresh || fresh.deletedAt) return;
    await answerAsHouseAi(store, fresh);
  });
});

/** Colleagues leave the house AI's DM to the AI (`live.ts`). */
export function isHouseAiConversation(
  store: DemoStore,
  channelId: string
): boolean {
  const channel = commsTables(store).channels.get(channelId);
  return Boolean(
    channel?.channelType === 'direct_message' &&
      channel.participants.some((participant) =>
        isCallAgent(store, participant.userId)
      )
  );
}
