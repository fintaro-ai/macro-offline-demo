/**
 * What a call's page shows in the Kira world beyond the record the app reads.
 * Asks for the boot's house AI instead of the world, which app code must not
 * pull in.
 */
import { bootHousePersona } from '../../agent/persona/current';
import { KIRA_PERSONA } from '../../agent/persona/persona';
import { ids } from '../../store/ids';
import { DAY_CALL } from './call';

export type DayCallPage = {
  /** Everyone in the call agreed to the written record. */
  agreedToRecord: boolean;
};

/** Undefined outside the Kira world: its call pages stay the product's own. */
export function dayCallPage(callId: string): DayCallPage | undefined {
  if (bootHousePersona()?.id !== KIRA_PERSONA.id) return undefined;
  const isDayCall = callId === ids.uuid(`dialpad-call:${DAY_CALL.key}`);
  return { agreedToRecord: isDayCall && DAY_CALL.agreedToRecord };
}
