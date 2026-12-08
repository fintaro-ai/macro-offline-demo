/**
 * Everyone the brain's rights apply to, with their effective groups (rights
 * matrix applied), and the departments that need two releases (four eyes).
 */
import { personaById } from '../personas';
import { allePersonenMitRechten, rechteStand } from '../rechte';
import type { BrainNutzer, BrainPerson } from './types';

export function allePersonen(): BrainPerson[] {
  return allePersonenMitRechten();
}

export function vierAugenBereiche(): string[] {
  return rechteStand().vierAugen ?? [];
}

/** A demo person by persona id with default groups, for seeded proposals; null when unknown. */
export function seedPerson(id: string): BrainNutzer | null {
  const p = personaById(id);
  return p ? { id: p.id, name: p.name, gruppen: p.gruppen } : null;
}
