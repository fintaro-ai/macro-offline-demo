/**
 * Where the house AI's chat hands a request to the live agent: the agent
 * layer (`ui/agent-layer.tsx`) registers its `ask` while it is mounted (only
 * with the demo's tools); without it the chat answers in words alone.
 * Import-free, so the backend's chat answer can read it.
 */
type HandOver = (request: string) => Promise<unknown>;

let current: HandOver | undefined;

/** Registers the live agent; returns the function that takes it away. */
export function offerPersonaHandOver(handOver: HandOver): () => void {
  current = handOver;
  return () => {
    if (current === handOver) current = undefined;
  };
}

/** The live agent, while one is mounted. */
export function personaHandOver(): HandOver | undefined {
  return current;
}
