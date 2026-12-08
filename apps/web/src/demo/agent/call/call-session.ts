/**
 * One call with a call agent (the house AI, or the live agent): the agent's
 * lines go into the call's live transcript, light its speaking ring and are
 * read aloud (`speech-queue.ts`, `voice/narration.ts`); the viewer's written
 * questions in the call's chat are answered the same way, through
 * `persona/call-reply.ts`. The session ends when the viewer leaves the room,
 * or when another call with an agent starts.
 */

import { appendCallTranscript } from '../../handlers/channels-calls-notifications/call-agents';
import type { ProgramParticipant } from '../../handlers/channels-calls-notifications/livekit/program-bus';
import { viewerId } from '../../handlers/channels-calls-notifications/model';
import { detach } from '../../runtime/timing';
import type { DemoStore } from '../../store/store';
import type { SpokenLanguage } from '../../voice/core/types';
import type { Narration } from '../../voice/narration';
import { sayHoldMs } from '../core/runner';
import { offerHouseAiCallReply } from '../persona/call-reply';
import { createSpeechQueue } from './speech-queue';

/** What a call session needs of the page. */
export type CallSessionDeps = {
  store: () => DemoStore;
  /** Refetches the call's record, so its transcript shows the new line. */
  refreshRecord: (callId: string) => void;
  narration: Narration;
  /** The language lines are read in: the interface's. */
  language: () => SpokenLanguage;
  /** False while the visitor muted the agent in its call window. */
  audible?: () => boolean;
  /** Told when the call begins and ends (the call window's voice). */
  onCall?: (active: boolean) => void;
  /** How often the volume is checked while muted, in ms. */
  volumePollMs?: number;
};

export type CallSession = {
  /** The agent says a line: transcript, speaking ring, read aloud. */
  say: (text: string) => Promise<void>;
  /** A line a person wrote in the call's chat: in the transcript, not read. */
  note: (speakerId: string, text: string) => void;
  /** Whether the agent's own on-screen lines are said too (a hand-over runs). */
  following: () => boolean;
  setFollowing: (on: boolean) => void;
  ended: () => boolean;
  /** Ends the session: the viewer left the room, or another call started. */
  end: () => void;
};

export type CallSessionOptions = {
  /** Runs once when the session ends, after its speech stopped. */
  onEnd?: () => void;
};

export function startCallSession(
  participant: ProgramParticipant,
  deps: CallSessionDeps,
  options: CallSessionOptions = {}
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

  const record = (speakerId: string, content: string) => {
    appendCallTranscript(deps.store(), participant.callId, speakerId, content);
    deps.refreshRecord(participant.callId);
  };

  const say = (text: string): Promise<void> => {
    if (ended) return Promise.resolve();
    record(participant.identity, text);
    return queue.say(text);
  };

  const note = (speakerId: string, text: string) => {
    if (!ended) record(speakerId, text);
  };

  // A reply to the viewer's question in this call's chat: the question goes
  // into the transcript, the answer is said, and a request the live agent can
  // show is handed over while its lines are followed.
  const offReply = offerHouseAiCallReply((reply) => {
    if (ended || reply.callId !== participant.callId) return false;
    note(viewerId(deps.store()), reply.question);
    detach(say(reply.answer), 'the call reply');
    if (reply.handOver) {
      following = true;
      detach(
        reply.handOver().finally(() => {
          following = false;
        }),
        'the call hand-over'
      );
    }
    return true;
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
    offReply();
    clearInterval(mutePoll);
    queue.cancel();
    narration.setEnabled(false);
    deps.onCall?.(false);
    options.onEnd?.();
  };
  const stopLeft = participant.onLeft(end);

  return {
    say,
    note,
    following: () => following,
    setFollowing: (on) => {
      following = on;
    },
    ended: () => ended,
    end,
  };
}
