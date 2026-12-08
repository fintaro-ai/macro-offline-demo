/**
 * Fensterbank's saved state: what it showed last and whether it follows the
 * applied brand. A per-viewer convenience under the demo's world prefix,
 * so `?demo-reset` clears it; never Macro data. A save from another schema
 * starts fresh (add a migration in `validateState` when the schema grows).
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { createKitStore } from '../kit/persist';

export const STORAGE_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}variant-fensterbank`;
export const SCHEMA = 1;

export type FensterbankState = {
  schema: typeof SCHEMA;
  /** The launcher entry shown last: a Macro module or a kit view. */
  active: string;
  /** Whether an applied Branding Studio kit lends its accent and fonts. */
  followBrand: boolean;
};

export function freshState(): FensterbankState {
  return { schema: SCHEMA, active: 'home', followBrand: true };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An entry id as a link could carry it. */
const ENTRY_ID = /^[a-z][a-z0-9-]{0,47}$/;

/** A stored value made safe: unknown fields dropped, the rest checked. */
export function validateState(data: unknown): FensterbankState {
  const fresh = freshState();
  if (!isRecord(data) || data.schema !== SCHEMA) return fresh;
  return {
    schema: SCHEMA,
    active:
      typeof data.active === 'string' && ENTRY_ID.test(data.active)
        ? data.active
        : fresh.active,
    followBrand:
      typeof data.followBrand === 'boolean'
        ? data.followBrand
        : fresh.followBrand,
  };
}

export const kitStore = createKitStore<FensterbankState>({
  key: STORAGE_KEY,
  validate: validateState,
  fresh: freshState,
});
