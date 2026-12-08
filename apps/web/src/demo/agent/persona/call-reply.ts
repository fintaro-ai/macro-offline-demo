/**
 * Where the house AI's reply to a written question goes while the viewer is
 * in a call with it: the open call session of that call (`agent/call/
 * call-session.ts`) writes the question and the answer into the transcript
 * and reads the answer aloud. Import-free, like `hand-over.ts`, so the
 * backend's chat answer (`handlers/.../house-ai.ts`) can call it; nothing
 * listens while no call with an agent is open.
 */

export type HouseAiCallReply = {
  /** The call the viewer's question was asked in (its DM, while it is on). */
  callId: string;
  /** The viewer's question, as plain text. */
  question: string;
  /** The AI's answer, as posted in the chat. */
  answer: string;
  /** Starts the live agent on the request; absent when it answers in words. */
  handOver?: () => Promise<unknown>;
};

/** Takes a reply; false when no open call of that call id takes it. */
export type HouseAiCallReplyListener = (reply: HouseAiCallReply) => boolean;

let current: HouseAiCallReplyListener | undefined;

/** Registers the open call; returns the function that takes it away. */
export function offerHouseAiCallReply(
  listener: HouseAiCallReplyListener
): () => void {
  current = listener;
  return () => {
    if (current === listener) current = undefined;
  };
}

/** Whether an open call took the reply (spoken and written there). */
export function houseAiCallReply(reply: HouseAiCallReply): boolean {
  return current?.(reply) ?? false;
}
