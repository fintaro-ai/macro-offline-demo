import type { DemoLoadHook } from './store';

const LOAD_HOOKS: DemoLoadHook[] = [];

/**
 * Runs on every world load, after seeding and the time shift: apply a
 * pending start, carry the language over, repair invariants.
 */
export function registerLoadHook(hook: DemoLoadHook): void {
  LOAD_HOOKS.push(hook);
}

export function loadHooks(): readonly DemoLoadHook[] {
  return LOAD_HOOKS;
}
