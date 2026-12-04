import { createContext, useContext } from 'solid-js';
import type { LiveAgent } from '../runtime/agent';

export const LiveAgentContext = createContext<LiveAgent>();

export function useLiveAgent(): LiveAgent {
  const agent = useContext(LiveAgentContext);
  if (!agent) throw new Error('useLiveAgent needs the live agent above it');
  return agent;
}

/**
 * The page's live agent for the demo shell's own entry points, or undefined
 * where the demo's tools are off (`../../tools`): the page has no agent then,
 * and nothing may offer one.
 */
export function useOfferedLiveAgent(): LiveAgent | undefined {
  return useContext(LiveAgentContext);
}
