/**
 * The persona of the kit this page boots with, for code outside the live
 * agent's provider (the backend's house AI account, the demo settings' link
 * card, the guide, the WebMCP tools): the kit a link's `?demo-brand=` asked
 * for, else the kit the boot applies. A kit picked in the Branding Studio
 * takes over on the next load, like the brand's text swap.
 */
import { peekBrandRequest } from '../../studio/engine/brand-request';
import { readBootSnapshot } from '../../studio/engine/persistence';
import {
  type AgentPersona,
  housePersonaForKit,
  personaForKit,
} from './persona';

/** The kit id this boot opens with; undefined for none picked (Original Macro). */
export function bootKitId(): string | undefined {
  const requested = peekBrandRequest();
  if (requested) return requested;
  const snapshot = readBootSnapshot();
  return snapshot?.kind === 'kit' ? snapshot.kit.id : snapshot?.kitId;
}

/** The live agent's persona on this boot: the kit's house AI, else Macro's own. */
export function bootPersona(): AgentPersona {
  return personaForKit(bootKitId());
}

/** The house AI of this boot's kit, when it brings one (Kira, Fintaro). */
export function bootHousePersona(): AgentPersona | undefined {
  return housePersonaForKit(bootKitId());
}
