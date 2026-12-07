/**
 * Where the fake room (`fake-livekit.ts`) hands a program participant, the
 * live agent called from its conversation (`agent/call/`), to whatever
 * speaks for it. Import-free so the room stays free of the agent.
 */

/** A program participant in a connected room. */
export type ProgramParticipant = {
  callId: string;
  identity: string;
  /** The `macro.program` attribute it joined with. */
  program: string;
  /** Lights or clears its speaking ring (`isSpeaking`, active speakers). */
  setSpeaking(speaking: boolean): void;
  /** The viewer's volume for it, 0 to 1 (the original per-person control). */
  volume(): number;
  /** Runs once when it leaves or the room disconnects; returns an unsubscribe. */
  onLeft(listener: () => void): () => void;
};

type Listener = (participant: ProgramParticipant) => void;

const listeners = new Set<Listener>();

/** Runs `listener` for every program participant that joins a room. */
export function onProgramParticipant(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function announceProgramParticipant(
  participant: ProgramParticipant
): void {
  for (const listener of [...listeners]) listener(participant);
}
