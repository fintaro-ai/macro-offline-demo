/**
 * Calling the live agent. The brand's agent persona has an agent account and
 * a conversation with the viewer (`handlers/channels-calls-notifications/
 * call-agents.ts`); the conversation's own Call button calls it. Once the
 * agent joins the fake room (`program-bus.ts`), it greets the caller, then
 * plays a tour chapter while it talks: every line it says goes into the
 * call's live transcript, lights its speaking ring and is read aloud in the
 * interface language by a voice on this device (`speech-queue.ts`). The
 * chapter navigates away from the call, so the original mini player (or the
 * phone's call island) takes over. Hanging up stops the agent.
 *
 * The original per-person volume control is the voice switch: at 0 nothing
 * is read aloud, the ring and the transcript go on.
 */
import { createEffect, createRoot, on } from 'solid-js';
import { users } from '../../handlers/auth/model';
import {
  appendCallTranscript,
  CALL_AGENT_PROGRAM,
  isCallAgent,
} from '../../handlers/channels-calls-notifications/call-agents';
import {
  onProgramParticipant,
  type ProgramParticipant,
} from '../../handlers/channels-calls-notifications/livekit/program-bus';
import { detach } from '../../runtime/timing';
import type { DemoStore } from '../../store/store';
import {
  SPOKEN_LANGUAGES,
  type SpokenLanguage,
  voiceLanguageFor,
} from '../../voice/core/types';
import type { Narration } from '../../voice/narration';
import { sayHoldMs } from '../core/runner';
import { createSpeechQueue } from './speech-queue';

/** What a call needs of the live agent. */
export type CallableAgent = {
  stage: { state: { bubble: string | undefined } };
  runChapter: (chapterId: string) => Promise<unknown>;
  stop: () => Promise<void>;
};

/** What a call needs of the page; `call-deps.ts` gives the real ones. */
export type AgentCallDeps = {
  store: () => DemoStore;
  /** Refetches the call's record, so its transcript shows the new line. */
  refreshRecord: (callId: string) => void;
  narration: Narration;
  /** The language lines are read in: the interface's. */
  language: () => SpokenLanguage;
  greeting: (name: string) => string;
  goodbye: () => string;
  /** The chapter the agent shows; one that never reloads the page. */
  chapterId: string;
  /** How often the volume is checked while muted, in ms. */
  volumePollMs?: number;
  /** Told when the call begins and ends (the call window's voice, `../ui/explain-voice.ts`). */
  onCall?: (active: boolean) => void;
  /** False while the visitor muted the agent in its call window. */
  audible?: () => boolean;
};

/** The chapter a call shows: works on desktop and phone, no reload. */
export const CALL_CHAPTER_ID = 'home-und-aufgabe';

/** German or English as the interface is, else its own language if spoken. */
export function spokenLanguageFor(language: string): SpokenLanguage {
  if (language === 'de' || language === 'en') return language;
  const voice = voiceLanguageFor(language);
  return SPOKEN_LANGUAGES.find((code) => code === voice) ?? 'en';
}

type CallSession = { end: () => void };

function startCall(
  agent: CallableAgent,
  participant: ProgramParticipant,
  deps: AgentCallDeps,
  onEnd: () => void
): CallSession {
  let ended = false;
  let following = false;
  const { narration } = deps;
  narration.setEnabled(true);
  deps.onCall?.(true);

  const queue = createSpeechQueue({
    speak: (text) => {
      const volume = participant.volume();
      if (volume <= 0 || deps.audible?.() === false)
        return Promise.resolve(false);
      return narration.speak(text, deps.language(), { volume });
    },
    stopSpeaking: () => narration.cancel(),
    holdMs: sayHoldMs,
    onSpeaking: (speaking) => participant.setSpeaking(speaking),
  });

  const say = (text: string) => {
    if (ended) return Promise.resolve();
    appendCallTranscript(
      deps.store(),
      participant.callId,
      participant.identity,
      text
    );
    deps.refreshRecord(participant.callId);
    return queue.say(text);
  };

  // Every narration line of the chapter (`stage.say`) is said in the call.
  const disposeFollow = createRoot((dispose) => {
    createEffect(
      on(
        () => agent.stage.state.bubble,
        (text) => {
          if (following && text) detach(say(text), 'the agent call line');
        },
        { defer: true }
      )
    );
    return dispose;
  });

  // Turned down to 0 for the viewer: stop the line being read aloud.
  const mutePoll = setInterval(() => {
    if (participant.volume() <= 0 || deps.audible?.() === false)
      narration.cancel();
  }, deps.volumePollMs ?? 300);

  const end = () => {
    if (ended) return;
    ended = true;
    following = false;
    stopLeft();
    disposeFollow();
    clearInterval(mutePoll);
    queue.cancel();
    narration.setEnabled(false);
    deps.onCall?.(false);
    detach(agent.stop(), 'the agent call stop');
    onEnd();
  };
  const stopLeft = participant.onLeft(end);

  const run = async () => {
    await agent.stop();
    const name = users(deps.store()).get(participant.identity)?.firstName;
    await say(deps.greeting(name ?? ''));
    if (ended) return;
    following = true;
    await agent.runChapter(deps.chapterId);
    if (ended) return;
    following = false;
    await say(deps.goodbye());
  };
  detach(run(), 'the agent call');

  return { end };
}

/**
 * Lets the page's agent answer calls to the call agent; returns the
 * disconnect. One call at a time: a new one ends the one before.
 */
export function connectAgentCalls(
  agent: CallableAgent,
  deps: AgentCallDeps
): () => void {
  let session: CallSession | undefined;
  const off = onProgramParticipant((participant) => {
    if (participant.program !== CALL_AGENT_PROGRAM) return;
    if (!isCallAgent(deps.store(), participant.identity)) return;
    session?.end();
    const current = startCall(agent, participant, deps, () => {
      if (session === current) session = undefined;
    });
    session = current;
  });
  return () => {
    off();
    session?.end();
  };
}
