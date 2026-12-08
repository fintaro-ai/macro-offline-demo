/**
 * Kulisse's saved state: what it showed last, whether the stage is on, the
 * dock's auto-hide, the stage's windows as modules, and whether it follows
 * the applied brand. A per-viewer convenience under the demo's world prefix,
 * so `?demo-reset` clears it; never Macro data.
 *
 * Schema 2 added the stage, the dock and the deck. A schema 1 save (the
 * scaffold's: `active` and `followBrand`) keeps those two and takes the
 * defaults for the rest; any other schema starts fresh.
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { createKitStore } from '../kit/persist';
import { EMPTY_SAVED_DECK, readSavedDeck, type SavedDeck } from './stage';

export const STORAGE_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}variant-kulisse`;
export const SCHEMA = 2;

export type KulisseState = {
  schema: typeof SCHEMA;
  /** The launcher entry shown last: a Macro module or a kit view. */
  active: string;
  /** Whether an applied Branding Studio kit lends its accent and fonts. */
  followBrand: boolean;
  /** One window in the centre with the rest at the side, or free windows. */
  stage: boolean;
  /** The dock slides away while the pointer is elsewhere. */
  hideDock: boolean;
  /** The stage's windows as modules: the front group, then the strip. */
  deck: SavedDeck;
};

export function freshState(): KulisseState {
  return {
    schema: SCHEMA,
    active: 'home',
    followBrand: true,
    stage: true,
    hideDock: false,
    deck: EMPTY_SAVED_DECK,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An entry id as a link could carry it. */
const ENTRY_ID = /^[a-z][a-z0-9-]{0,47}$/;

/** A stored value made safe: unknown fields dropped, the rest checked. */
export function validateState(data: unknown): KulisseState {
  const fresh = freshState();
  if (!isRecord(data)) return fresh;
  const migrating = data.schema === 1;
  if (data.schema !== SCHEMA && !migrating) return fresh;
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
    stage:
      !migrating && typeof data.stage === 'boolean' ? data.stage : fresh.stage,
    hideDock:
      !migrating && typeof data.hideDock === 'boolean'
        ? data.hideDock
        : fresh.hideDock,
    deck: migrating ? fresh.deck : readSavedDeck(data.deck),
  };
}

export const kitStore = createKitStore<KulisseState>({
  key: STORAGE_KEY,
  validate: validateState,
  fresh: freshState,
});
