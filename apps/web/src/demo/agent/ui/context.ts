import { createContext, useContext } from 'solid-js';
import type { LiveAgent } from '../runtime/agent';

export const LiveAgentContext = createContext<LiveAgent>();

export function useLiveAgent(): LiveAgent {
  const agent = useContext(LiveAgentContext);
  if (!agent) throw new Error('useLiveAgent needs the live agent above it');
  return agent;
}
