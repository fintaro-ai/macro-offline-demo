/**
 * The workspace shell's backend in the demo: the `/workspace` routes of the
 * document storage service (`@service-storage/workspace`). Each area lives in
 * its own module here and registers its routes when it loads; this file loads
 * them all, so adding an area needs no edit here. `lib/` holds the shared
 * model (profile and roles, the digital team, the brain, the sandbox …) that
 * the areas read and write through the demo store (`lib/store.ts`).
 */
import.meta.glob(['./*.ts', '!./index.ts', '!./*.test.ts'], { eager: true });
