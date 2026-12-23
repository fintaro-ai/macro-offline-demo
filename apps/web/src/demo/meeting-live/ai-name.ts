import { bootHousePersona } from '../agent/persona/current';
import { FINTARO_PERSONA } from '../agent/persona/persona';

/** Who the simulated meeting invites: the brand's house AI, else Fintaro. */
export function meetingAiName(): string {
  return (bootHousePersona() ?? FINTARO_PERSONA).name;
}
