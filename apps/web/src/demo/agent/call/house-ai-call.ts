/**
 * Calling the house AI (Kira, Fintaro) without the demo's tools. Nobody else
 * speaks for it there, so it answers its own calls: when the call agent joins
 * the room it greets the caller, and its voice and transcript carry what it
 * says and the answers to the viewer's written questions (in the call's chat
 * or in its DM, `handlers/.../house-ai.ts`, through `persona/call-reply.ts`).
 * With the demo's tools and the live agent offered, `agent-call.ts` answers
 * the calls instead, with its tour and its hand-overs.
 *
 *   bunx vitest run --project demo src/demo/agent/call
 */
import { onCleanup, onMount } from 'solid-js';
import { users } from '../../handlers/auth/model';
import {
  CALL_AGENT_PROGRAM,
  callsOffered,
  isCallAgent,
} from '../../handlers/channels-calls-notifications/call-agents';
import { onProgramParticipant } from '../../handlers/channels-calls-notifications/livekit/program-bus';
import { detach } from '../../runtime/timing';
import { bootHousePersona } from '../persona/current';
import { houseAiCallDeps } from './call-deps';
import {
  type CallSession,
  type CallSessionDeps,
  startCallSession,
} from './call-session';

/** What a house AI call needs: the call session, and its greeting. */
export type HouseAiCallDeps = CallSessionDeps & {
  /** The first line, said to the caller by the house AI's name. */
  greeting: (name: string) => string;
};

/**
 * Lets the house AI answer calls to its call agent; returns the disconnect.
 * One call at a time: a new one ends the one before.
 */
export function connectHouseAiCalls(deps: HouseAiCallDeps): () => void {
  let session: CallSession | undefined;
  const off = onProgramParticipant((participant) => {
    if (participant.program !== CALL_AGENT_PROGRAM) return;
    if (!isCallAgent(deps.store(), participant.identity)) return;
    session?.end();
    const current = startCallSession(participant, deps, {
      onEnd: () => {
        if (session === current) session = undefined;
      },
    });
    session = current;
    const name = users(deps.store()).get(participant.identity)?.firstName;
    detach(current.say(deps.greeting(name ?? '')), 'the house AI greeting');
  });
  return () => {
    off();
    session?.end();
  };
}

/**
 * Mounts the house AI's calls on a branded page without the demo's tools
 * (`ui/shell.tsx`): nothing without a house AI, and nothing where the live
 * agent answers the calls.
 */
export function HouseAiCalls(): null {
  onMount(() => {
    if (!bootHousePersona() || callsOffered()) return;
    const deps = houseAiCallDeps();
    onCleanup(deps.dispose);
    onCleanup(connectHouseAiCalls(deps));
  });
  return null;
}
