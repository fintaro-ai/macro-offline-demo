/**
 * Calling the agent: it greets, plays its chapter while every narration line
 * goes into the call's transcript and is read aloud at the viewer's volume,
 * and stops when the caller hangs up.
 *
 *   bunx vitest run --project demo src/demo/agent/call
 */
import { createStore } from 'solid-js/store';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  CALL_AGENT_PROGRAM,
  callAgentDmId,
  callAgentUserId,
  syncCallAgent,
} from '../../handlers/channels-calls-notifications/call-agents';
import { startCall } from '../../handlers/channels-calls-notifications/calls';
import '../../handlers/channels-calls-notifications/index';
import {
  announceProgramParticipant,
  type ProgramParticipant,
} from '../../handlers/channels-calls-notifications/livekit/program-bus';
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
import {
  type AgentCallDeps,
  connectAgentCalls,
  spokenLanguageFor,
} from './agent-call';

const store = new DemoStore('de');

beforeAll(async () => {
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 41_209,
    seed: seedWorld,
    hooks: [],
  });
  syncCallAgent(store, { id: 'fintaro', name: 'Fintaro' });
});

afterEach(() => {
  vi.useRealTimers();
});

function fakeAgent() {
  const [state, setState] = createStore<{ bubble: string | undefined }>({
    bubble: undefined,
  });
  let finishChapter: () => void = () => undefined;
  const agent = {
    stage: { state },
    runChapter: vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishChapter = resolve;
        })
    ),
    stop: vi.fn(async () => undefined),
  };
  return {
    agent,
    say: (text: string) => setState('bubble', text),
    finishChapter: () => finishChapter(),
  };
}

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

function deps(narration: Narration) {
  return {
    store: () => store,
    refreshRecord: vi.fn<(callId: string) => void>(),
    narration,
    language: () => 'de',
    greeting: (name) => `Guten Tag, ich bin ${name}, eine KI.`,
    goodbye: () => 'Das war die kurze Tour.',
    chapterId: 'home-und-aufgabe',
  } satisfies AgentCallDeps;
}

function joinAgent(callId: string, volume = { value: 1 }) {
  let left: () => void = () => undefined;
  const speaking: boolean[] = [];
  const participant: ProgramParticipant = {
    callId,
    identity: callAgentUserId('fintaro'),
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

const said = (callId: string) =>
  commsTables(store)
    .calls.get(callId)!
    .transcript.map((line) => line.content);

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('calling the agent', () => {
  it('greets, shows its chapter while talking, and stops on hang-up', async () => {
    const call = startCall(store, callAgentDmId('fintaro'), viewerId(store));
    const { agent, say, finishChapter } = fakeAgent();
    const narration = fakeNarration();
    const callDeps = deps(narration);
    const disconnect = connectAgentCalls(agent, callDeps);

    const { speaking, hangUp } = joinAgent(call.id);
    await flush();
    expect(agent.stop).toHaveBeenCalled();
    expect(said(call.id)).toEqual(['Guten Tag, ich bin Fintaro, eine KI.']);
    expect(callDeps.refreshRecord).toHaveBeenCalledWith(call.id);
    expect(narration.setEnabled).toHaveBeenCalledWith(true);
    expect(narration.speak).toHaveBeenCalledWith(
      'Guten Tag, ich bin Fintaro, eine KI.',
      'de',
      { volume: 1 }
    );
    expect(agent.runChapter).toHaveBeenCalledWith('home-und-aufgabe');

    say('Das ist Home.');
    await flush();
    expect(said(call.id)).toEqual([
      'Guten Tag, ich bin Fintaro, eine KI.',
      'Das ist Home.',
    ]);
    expect(speaking).toEqual([true, false, true, false]);

    finishChapter();
    await flush();
    expect(said(call.id).at(-1)).toBe('Das war die kurze Tour.');

    hangUp();
    expect(narration.cancel).toHaveBeenCalled();
    expect(narration.setEnabled).toHaveBeenLastCalledWith(false);
    const stops = agent.stop.mock.calls.length;
    say('Nach dem Auflegen.');
    await flush();
    expect(said(call.id)).not.toContain('Nach dem Auflegen.');
    expect(agent.stop.mock.calls.length).toBe(stops);
    disconnect();
  });

  it('keeps the ring and the transcript but reads nothing aloud at volume 0', async () => {
    vi.useFakeTimers();
    const call = startCall(store, callAgentDmId('fintaro'), viewerId(store));
    const { agent } = fakeAgent();
    const narration = fakeNarration();
    const disconnect = connectAgentCalls(agent, deps(narration));

    const { speaking, hangUp } = joinAgent(call.id, { value: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(said(call.id)).toHaveLength(1);
    expect(narration.speak).not.toHaveBeenCalled();
    expect(speaking).toEqual([true]);
    // The muted line holds for its reading time, then the chapter starts.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(speaking).toEqual([true, false]);
    expect(agent.runChapter).toHaveBeenCalled();
    hangUp();
    disconnect();
  });

  it('tells the call window when it begins and ends, and its Mute silences the call', async () => {
    const call = startCall(store, callAgentDmId('fintaro'), viewerId(store));
    const { agent } = fakeAgent();
    const narration = fakeNarration();
    const onCall = vi.fn<(active: boolean) => void>();
    const disconnect = connectAgentCalls(agent, {
      ...deps(narration),
      onCall,
      audible: () => false,
    });

    const { hangUp } = joinAgent(call.id);
    await flush();
    expect(onCall).toHaveBeenCalledWith(true);
    expect(said(call.id)).toHaveLength(1);
    expect(narration.speak).not.toHaveBeenCalled();
    hangUp();
    expect(onCall).toHaveBeenLastCalledWith(false);
    disconnect();
  });

  it('answers only its own call agent', async () => {
    const { agent } = fakeAgent();
    const disconnect = connectAgentCalls(agent, deps(fakeNarration()));
    announceProgramParticipant({
      callId: 'other',
      identity: 'macro|nova@agents.demo.invalid',
      program: CALL_AGENT_PROGRAM,
      setSpeaking: () => undefined,
      volume: () => 1,
      onLeft: () => () => undefined,
    });
    await flush();
    expect(agent.stop).not.toHaveBeenCalled();
    disconnect();
  });
});

describe('the spoken language', () => {
  it('follows the interface: German, English, else the language or English', () => {
    expect(spokenLanguageFor('de')).toBe('de');
    expect(spokenLanguageFor('en')).toBe('en');
    expect(spokenLanguageFor('fr')).toBe('fr');
    expect(spokenLanguageFor('zh-Hant')).toBe('zh');
    expect(spokenLanguageFor('xx')).toBe('en');
  });
});
