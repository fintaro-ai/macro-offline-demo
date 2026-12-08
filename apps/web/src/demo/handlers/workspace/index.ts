/**
 * The workspace shell's backend in the demo: the `/workspace` routes of the
 * document storage service (`@service-storage/workspace`). Each area lives in
 * its own module here and registers its routes when it loads; `loadParts`
 * loads them all, so adding an area needs no edit here. `lib/` holds the
 * shared model (profile and roles, the digital team, the brain, the sandbox …)
 * that the areas read and write through the demo store (`lib/store.ts`).
 */
import { WORKSPACE_SHELL } from '@core/constant/featureFlags';

const AREAS = import.meta.glob(['./*.ts', '!./index.ts', '!./*.test.ts']);

/**
 * Loads the areas only while the shell is on; off, `/workspace` stays
 * unanswered, as in main. `loadDemoDomains` awaits it before the demo serves
 * requests.
 */
export async function loadParts() {
  if (WORKSPACE_SHELL) await loadWorkspaceAreas();
}

/** Loads every area, whatever the flag (the areas' tests). */
export async function loadWorkspaceAreas() {
  await Promise.all(Object.values(AREAS).map((load) => load()));
}
