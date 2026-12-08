/**
 * Werkbank's saved state: what it showed last, its appearance and whether it
 * follows the applied brand. A per-viewer convenience under the demo's world
 * prefix, so `?demo-reset` clears it; never Macro data. A save from another
 * schema starts fresh (add a migration in `validateState` when the schema
 * grows); each field of a current save is checked on its own.
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { createKitStore } from '../kit/persist';

export const STORAGE_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}variant-werkbank`;
export const SCHEMA = 1;

/** The appearance: the system's, or one of the two fixed looks. */
export type WerkbankTheme = 'auto' | 'light' | 'dark';

export const THEMES: readonly WerkbankTheme[] = ['auto', 'light', 'dark'];

export type WerkbankState = {
  schema: typeof SCHEMA;
  /** The launcher entry shown last: a Macro module or a kit view. */
  active: string;
  /** Whether an applied Branding Studio kit lends its accent and fonts. */
  followBrand: boolean;
  /** Light, dark or the system's. */
  theme: WerkbankTheme;
};

export function freshState(): WerkbankState {
  return { schema: SCHEMA, active: 'home', followBrand: true, theme: 'auto' };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An entry id as a link could carry it. */
const ENTRY_ID = /^[a-z][a-z0-9-]{0,47}$/;

/** A stored value made safe: unknown fields dropped, the rest checked. */
export function validateState(data: unknown): WerkbankState {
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
    theme: THEMES.find((theme) => theme === data.theme) ?? fresh.theme,
  };
}

export const kitStore = createKitStore<WerkbankState>({
  key: STORAGE_KEY,
  validate: validateState,
  fresh: freshState,
});
