/**
 * Where the live agent offers itself to the WebMCP tools. The agent exists
 * only while the demo shell is mounted, so the action tools come and go with
 * it; the read tools need no agent.
 */
import { createSignal } from 'solid-js';
import type { AgentBridge } from './command-tools';

const [bridge, setBridge] = createSignal<AgentBridge | undefined>();

/** The live agent's bridge, or undefined while no agent is on the page. Reactive. */
export const liveAgentBridge = bridge;

/** Offers an agent to the tools; returns the function that takes it away. */
export function connectLiveAgent(next: AgentBridge): () => void {
  setBridge(() => next);
  return () => {
    setBridge((current) => (current === next ? undefined : current));
  };
}
