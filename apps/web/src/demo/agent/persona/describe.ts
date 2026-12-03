import type { ScriptContext } from '../core/script';
import { FINTARO_PERSONA } from './persona';

/** The persona of a script context, as the tests show it. */
export function describePersona(context: ScriptContext) {
  const persona = context.persona ?? FINTARO_PERSONA;
  return {
    id: persona.id,
    name: persona.name,
    declaredAi: persona.declaredAi,
    role: context.t(persona.roleKey),
  };
}
