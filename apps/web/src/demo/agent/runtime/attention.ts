/**
 * Where the live agent's attention is, published for layers that follow it
 * without loading the agent (`../../focus/`): whether its cursor is on
 * screen, and the element it is about to act on or points at. The stage
 * (`stage.ts`) publishes; nothing here changes what the agent draws.
 *
 * Import-free on purpose: the focus layer reads it on a page that may never
 * start the agent.
 */

export type AgentAttention = {
  /** The agent's cursor is on screen: a run, a command or its last words. */
  active: boolean;
  /** What the cursor works on or points at; undefined between steps. */
  target: Element | undefined;
};

type Listener = (attention: AgentAttention) => void;

const listeners = new Set<Listener>();
let current: AgentAttention = { active: false, target: undefined };

export function agentAttention(): AgentAttention {
  return current;
}

/** Changes what is published; listeners hear only real changes. */
export function publishAgentAttention(next: Partial<AgentAttention>): void {
  const merged = { ...current, ...next };
  if (merged.active === current.active && merged.target === current.target) {
    return;
  }
  current = merged;
  for (const listener of listeners) listener(current);
}

/** Calls `listener` on every change; returns the unsubscribe. */
export function onAgentAttention(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
