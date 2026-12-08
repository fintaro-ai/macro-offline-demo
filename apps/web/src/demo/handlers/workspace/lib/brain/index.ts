/**
 * The brain of the workspace backend: the test brain over the bundled notes,
 * with rights per department or project. Other areas (chat, handover) use it
 * through `brain()` with the signed-in person as `nutzer(...)`, or over HTTP
 * through `/workspace/brain/:tool` (see `../../brain.ts`).
 */
import { testBrain } from './test-brain';
import type { BrainAdapter, BrainNutzer } from './types';

export function brain(): BrainAdapter {
  return testBrain;
}
export function brainModus() {
  return 'Test-Brain';
}
export function nutzer(p: BrainNutzer): BrainNutzer {
  return { id: p.id, name: p.name, gruppen: p.gruppen };
}
export { BEREICHE, DATEIEN, PROJEKTE } from './data';
export { darfFreigeben, darfSehen, sichtbareBereiche } from './test-brain';
export type * from './types';
export { type NetzKante, type NetzKnoten, wissensnetz } from './wissensnetz';
