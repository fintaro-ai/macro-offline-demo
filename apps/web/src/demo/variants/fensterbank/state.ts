/**
 * Fensterbank's saved state: what it showed last, which colour mode it is in,
 * what is pinned to its taskbar and what was opened lately, and whether it
 * follows the applied brand. A per-viewer convenience under the demo's world
 * prefix, so `?demo-reset` clears it; never Macro data. A save from another
 * schema starts fresh (add a migration in `validateState` when the schema
 * grows).
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { createKitStore } from '../kit/persist';
import { DEFAULT_PINNED, MAX_PINNED, MAX_RECENT } from './catalog';

export const STORAGE_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}variant-fensterbank`;
export const SCHEMA = 1;

export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_CHOICES: readonly ThemeChoice[] = [
  'system',
  'light',
  'dark',
];

export type FensterbankState = {
  schema: typeof SCHEMA;
  /** The module shown last (a phone starts there). */
  active: string;
  /** Whether an applied Branding Studio kit lends its accent and fonts. */
  followBrand: boolean;
  /** The kit's colour mode: its own, or the system's. */
  theme: ThemeChoice;
  /** The modules pinned to the taskbar, in order. */
  pinned: string[];
  /** The modules opened lately, newest first. */
  recent: string[];
};

export function freshState(): FensterbankState {
  return {
    schema: SCHEMA,
    active: 'home',
    followBrand: true,
    theme: 'system',
    pinned: [...DEFAULT_PINNED],
    recent: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An entry id as a link could carry it. */
const ENTRY_ID = /^[a-z][a-z0-9-]{0,47}$/;

function isThemeChoice(value: unknown): value is ThemeChoice {
  return THEME_CHOICES.some((choice) => choice === value);
}

/** A list of entry ids: valid, each once, at most `limit`; else `fallback`. */
function readIds(
  value: unknown,
  limit: number,
  fallback: readonly string[]
): string[] {
  if (!Array.isArray(value)) return [...fallback];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !ENTRY_ID.test(item)) continue;
    if (ids.includes(item)) continue;
    ids.push(item);
  }
  return ids.slice(0, limit);
}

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
    theme: isThemeChoice(data.theme) ? data.theme : fresh.theme,
    pinned: readIds(data.pinned, MAX_PINNED, fresh.pinned),
    recent: readIds(data.recent, MAX_RECENT, fresh.recent),
  };
}

export const kitStore = createKitStore<FensterbankState>({
  key: STORAGE_KEY,
  validate: validateState,
  fresh: freshState,
});
