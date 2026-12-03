import { type Accessor, createContext, useContext } from 'solid-js';
import { type AgentPersona, FINTARO_PERSONA } from './persona';

/** The persona of the active brand; Fintaro outside a provider. */
export const PersonaContext = createContext<Accessor<AgentPersona>>(
  () => FINTARO_PERSONA
);

export function usePersona(): Accessor<AgentPersona> {
  return useContext(PersonaContext);
}
