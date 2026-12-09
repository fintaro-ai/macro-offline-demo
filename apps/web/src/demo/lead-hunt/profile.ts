import { defaultProfile } from './profiles/default';
import { fintaroProfile } from './profiles/fintaro';
import { kiraProfile } from './profiles/kira';
import type { LeadProfile } from './types';

/**
 * The world's profile for a booted kit id: kits whose id starts with `fintaro`
 * or `kira` have their own leads, every other kit and original Macro (no kit)
 * use the default world.
 */
export function selectProfile(kitId: string | undefined): LeadProfile {
  if (kitId?.startsWith('fintaro')) return fintaroProfile;
  if (kitId?.startsWith('kira')) return kiraProfile;
  return defaultProfile;
}
