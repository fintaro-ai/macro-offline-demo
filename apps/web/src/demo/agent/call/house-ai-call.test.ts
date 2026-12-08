/**
 * Calling the house AI without the demo's tools: it greets the caller, and
 * its voice and transcript carry its answers to the viewer's questions, in
 * the call or in its DM. A hand-over to the live agent is run with the reply.
 *
 *   bunx vitest run --project demo src/demo/agent/call/house-ai-call.test.ts
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  CALL_AGENT_PROGRAM,
  callAgentDmId,
  callAgentUserId,
  syncCallAgent,
} from '../../handlers/channels-calls-notifications/call-agents';
import { startCall } from '../../handlers/channels-calls-notifications/calls';
import '../../handlers/channels-calls-notifications/index';
import { answerAsHouseAi } from '../../handlers/channels-calls-notifications/house-ai';
import {
  announceProgramParticipant,
  type ProgramParticipant,
} from '../../handlers/channels-calls-notifications/livekit/program-bus';
import { postMessage } from '../../handlers/channels-calls-notifications/messages';
import {
  commsTables,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import type { Narration } from '../../voice/narration';
import { houseAiCallReply } from '../persona/call-reply';
import { connectHouseAiCalls, type HouseAiCallDeps } from './house-ai-call';

const store = new DemoStore('de');

beforeAll(async () => {
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 41_209,
    seed: seedWorld,
    hooks: [],
  });
  syncCallAgent(store, { id: 'kira', name: 'Kira' });
  // The answers load the live agent's catalogue; warm it once.
  await import('../persona/answer');
}, 120_000);

afterEach(() => {
  vi.useRealTimers();
});

function fakeNarration(heard = true) {
  const narration = {
    supported: () => true,
    enabled: vi.fn(() => true),
    setEnabled: vi.fn(),
    available: async () => heard,
    speak: vi.fn(async () => heard),
    cancel: vi.fn(),
  };
  return narration satisfies Narration;
}

const GREETING = 'Guten Tag, ich bin Kira, eine KI.';

function deps(narration: Narration) {
  return {
    store: () => store,
    refreshRecord: vi.fn<(callId: string) => void>(),
    narration,
    language: () => 'de',
    greeting: (name: string) => `Guten Tag, ich bin ${name}, eine KI.`,
  } satisfies HouseAiCallDeps;
}

function joinAgent(callId: string, volume = { value: 1 }) {
  let left: () => void = () => undefined;
  const speaking: boolean[] = [];
  const participant: ProgramParticipant = {
    callId,
    identity: callAgentUserId('kira'),
    program: CALL_AGENT_PROGRAM,
    setSpeaking: (on) => speaking.push(on),
    volume: () => volume.value,
    onLeft: (listener) => {
      left = listener;
      return () => undefined;
    },
  };
  announceProgramParticipant(participant);
  return { speaking, hangUp: () => left() };
}

const transcriptOf = (callId: string) =>
  commsTables(store).calls.get(callId)!.transcript;

const said = (callId: string) =>
  transcriptOf(callId).map((line) => line.content);

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Lets pending promise steps run, without timers (for fake clocks). */
async function settle() {
  for (let index = 0; index < 50; index += 1) await Promise.resolve();
}

describe('calling the house AI without the tools', () => {
  it('greets the caller and stays on the call until they hang up', async () => {
    const call = startCall(store, callAgentDmId('kira'), viewerId(store));
    const narration = fakeNarration();
    const disconnect = connectHouseAiCalls(deps(narration));

    const { speaking, hangUp } = joinAgent(call.id);
    await flush();
    expect(said(call.id)).toEqual([GREETING]);
    expect(narration.setEnabled).toHaveBeenCalledWith(true);
    expect(narration.speak).toHaveBeenCalledWith(GREETING, 'de', {
      volume: 1,
    });
    expect(speaking).toEqual([true, false]);

    hangUp();
    expect(narration.setEnabled).toHaveBeenLastCalledWith(false);
    expect(narration.cancel).toHaveBeenCalled();
    disconnect();
  });

  it('writes the answer to the viewer’s question into the transcript and reads it aloud', async () => {
    const call = startCall(store, callAgentDmId('kira'), viewerId(store));
    const narration = fakeNarration();
    const disconnect = connectHouseAiCalls(deps(narration));

    const { hangUp } = joinAgent(call.id);
    await flush();
    const handled = houseAiCallReply({
      callId: call.id,
      question: 'Was kannst du?',
      answer: 'Ich beantworte kurze Fragen.',
    });
    expect(handled).toBe(true);
    await flush();

    expect(said(call.id)).toEqual([
      GREETING,
      'Was kannst du?',
      'Ich beantworte kurze Fragen.',
    ]);
    // The greeting and the answer are the AI's; the question is the viewer's.
    expect(transcriptOf(call.id).map((line) => line.speakerId)).toEqual([
      callAgentUserId('kira'),
      viewerId(store),
      callAgentUserId('kira'),
    ]);
    expect(narration.speak).toHaveBeenLastCalledWith(
      'Ich beantworte kurze Fragen.',
      'de',
      { volume: 1 }
    );
    hangUp();
    disconnect();
  });

  it('keeps the answer in the transcript but reads nothing aloud at volume 0', async () => {
    const call = startCall(store, callAgentDmId('kira'), viewerId(store));
    const narration = fakeNarration();
    const disconnect = connectHouseAiCalls(deps(narration));

    const { hangUp } = joinAgent(call.id, { value: 0 });
    await flush();
    houseAiCallReply({
      callId: call.id,
      question: 'Wer bist du?',
      answer: 'Ich bin Kira.',
    });
    await flush();
    expect(said(call.id)).toEqual([GREETING, 'Wer bist du?', 'Ich bin Kira.']);
    expect(narration.speak).not.toHaveBeenCalled();
    hangUp();
    disconnect();
  });

  it('takes no reply for another call, and none after the call ended', async () => {
    const call = startCall(store, callAgentDmId('kira'), viewerId(store));
    const narration = fakeNarration();
    const disconnect = connectHouseAiCalls(deps(narration));

    const { hangUp } = joinAgent(call.id);
    await flush();
    expect(
      houseAiCallReply({
        callId: 'another-call',
        question: 'Hallo?',
        answer: 'Hallo.',
      })
    ).toBe(false);
    hangUp();
    expect(
      houseAiCallReply({
        callId: call.id,
        question: 'Nach dem Auflegen?',
        answer: 'Nein.',
      })
    ).toBe(false);
    expect(said(call.id)).not.toContain('Nach dem Auflegen?');
    disconnect();
  });

  it('hands a request over to the live agent with its reply', async () => {
    const call = startCall(store, callAgentDmId('kira'), viewerId(store));
    const narration = fakeNarration();
    const disconnect = connectHouseAiCalls(deps(narration));
    const { hangUp } = joinAgent(call.id);
    await flush();

    const handOver = vi.fn(async () => undefined);
    houseAiCallReply({
      callId: call.id,
      question: 'Zeig mir die Aufgaben',
      answer: 'Gern, ich zeige es Ihnen: Aufgaben.',
      handOver,
    });
    await flush();
    expect(handOver).toHaveBeenCalledTimes(1);
    expect(said(call.id)).toContain('Gern, ich zeige es Ihnen: Aufgaben.');
    hangUp();
    disconnect();
  });

  it('answers a written question in its DM during the call', async () => {
    vi.useFakeTimers();
    const call = startCall(store, callAgentDmId('kira'), viewerId(store));
    const narration = fakeNarration();
    const disconnect = connectHouseAiCalls(deps(narration));
    const { hangUp } = joinAgent(call.id);
    await settle();

    const ask = postMessage(store, {
      parent: { type: 'channel', id: callAgentDmId('kira') },
      senderId: viewerId(store),
      content: 'Was kannst du?',
    });
    const reply = await answerAsHouseAi(store, ask);
    await settle();

    expect(reply?.content).toMatch(/^Fragen Sie mich zum Beispiel/);
    expect(said(call.id)).toEqual([GREETING, 'Was kannst du?', reply?.content]);
    expect(narration.speak).toHaveBeenLastCalledWith(reply?.content, 'de', {
      volume: 1,
    });
    hangUp();
    disconnect();
  });
});
