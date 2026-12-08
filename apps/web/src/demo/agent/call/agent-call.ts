/**
 * Calling the live agent. The brand's agent persona has an agent account and
 * a conversation with the viewer (`handlers/channels-calls-notifications/
 * call-agents.ts`); the conversation's own Call button calls it. Once the
 * agent joins the fake room (`program-bus.ts`), it greets the caller, then
 * plays a tour chapter while it talks: every line it says goes into the
 * call's live transcript, lights its speaking ring and is read aloud in the
 * interface language (`call-session.ts`). The chapter navigates away from the
 * call, so the original mini player (or the phone's call island) takes over.
 * Hanging up stops the agent.
 *
 * The original per-person volume control is the voice switch: at 0 nothing
 * is read aloud, the ring and the transcript go on.
 */
import { createEffect, createRoot, on } from 'solid-js';
import { users } from '../../handlers/auth/model';
import {
  CALL_AGENT_PROGRAM,
  isCallAgent,
} from '../../handlers/channels-calls-notifications/call-agents';
import {
  onProgramParticipant,
  type ProgramParticipant,
} from '../../handlers/channels-calls-notifications/livekit/program-bus';
import { detach } from '../../runtime/timing';
import {
  SPOKEN_LANGUAGES,
  type SpokenLanguage,
  voiceLanguageFor,
} from '../../voice/core/types';
import {
  type CallSession,
  type CallSessionDeps,
  startCallSession,
} from './call-session';

/** What a call needs of the live agent. */
export type CallableAgent = {
  stage: { state: { bubble: string | undefined } };
  runChapter: (chapterId: string) => Promise<unknown>;
  stop: () => Promise<void>;
};

/** What a call needs of the page; `call-deps.ts` gives the real ones. */
export type AgentCallDeps = CallSessionDeps & {
  greeting: (name: string) => string;
  goodbye: () => string;
  /** The chapter the agent shows; one that never reloads the page. */
  chapterId: string;
};

/** The chapter a call shows: works on desktop and phone, no reload. */
export const CALL_CHAPTER_ID = 'home-und-aufgabe';

/** German or English as the interface is, else its own language if spoken. */
export function spokenLanguageFor(language: string): SpokenLanguage {
  if (language === 'de' || language === 'en') return language;
  const voice = voiceLanguageFor(language);
  return SPOKEN_LANGUAGES.find((code) => code === voice) ?? 'en';
}

function startCall(
  agent: CallableAgent,
  participant: ProgramParticipant,
  deps: AgentCallDeps,
  onEnd: () => void
): CallSession {
  const session = startCallSession(participant, deps, {
    onEnd: () => {
      disposeFollow();
      detach(agent.stop(), 'the agent call stop');
      onEnd();
    },
  });

  // Every narration line of the chapter (`stage.say`) is said in the call.
  const disposeFollow = createRoot((dispose) => {
    createEffect(
      on(
        () => agent.stage.state.bubble,
        (text) => {
          if (session.following() && text)
            detach(session.say(text), 'the agent call line');
        },
        { defer: true }
      )
    );
    return dispose;
  });

  const run = async () => {
    await agent.stop();
    const name = users(deps.store()).get(participant.identity)?.firstName;
    await session.say(deps.greeting(name ?? ''));
    if (session.ended()) return;
    session.setFollowing(true);
    await agent.runChapter(deps.chapterId);
    if (session.ended()) return;
    session.setFollowing(false);
    await session.say(deps.goodbye());
  };
  detach(run(), 'the agent call');

  return session;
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
