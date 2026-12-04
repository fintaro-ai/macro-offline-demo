import type { TranslationKey } from '@app/lib/i18n';
import type { AgentPersona } from './persona';

/**
 * A persona as the tests see it: who it is and the role in words. It reads
 * no demo data, so it answers before the demo world has loaded.
 */
export function describePersona(
  persona: AgentPersona,
  translate: (key: TranslationKey) => string
) {
  return {
    id: persona.id,
    name: persona.name,
    declaredAi: persona.declaredAi,
    role: translate(persona.roleKey),
  };
}
