/**
 * Lotse's saved state: what it showed last, whether it follows the applied
 * brand, whether the pilot panel is open, whether the person watches the
 * pilot (else has taken over) and the log of what the pilot finished. A
 * per-viewer convenience under the demo's world prefix, so `?demo-reset`
 * clears it; never Macro data. A save from another schema starts fresh,
 * except schema 1 (the entry and the brand switch), which moves up.
 */
import { LOCAL_STORAGE_WORLD_PREFIX } from '../../store/persistence';
import { createKitStore } from '../kit/persist';
import type { LogEntry } from './pilot';
import { planOf } from './pilot-plans';

export const STORAGE_KEY = `${LOCAL_STORAGE_WORLD_PREFIX}variant-lotse`;
export const SCHEMA = 2;

/** How many finished tasks the log keeps. */
export const LOG_KEEP = 12;

export type LotseState = {
  schema: typeof SCHEMA;
  /** The launcher entry shown last: a Macro module or a kit view. */
  active: string;
  /** Whether an applied Branding Studio kit lends its accent and fonts. */
  followBrand: boolean;
  /** Whether the pilot panel on the right is open. */
  panel: boolean;
  /** Whether the person watches the pilot; false: they took over. */
  watching: boolean;
  /** Finished pilot tasks, newest first. */
  log: LogEntry[];
};

export function freshState(): LotseState {
  return {
    schema: SCHEMA,
    active: 'home',
    followBrand: true,
    panel: true,
    watching: true,
    log: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An entry id as a link could carry it. */
const ENTRY_ID = /^[a-z][a-z0-9-]{0,47}$/;

/** The log entries that name a known plan and a real time; the rest drop. */
function readLog(value: unknown): LogEntry[] {
  if (!Array.isArray(value)) return [];
  const log: LogEntry[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const { plan, at } = item;
    if (typeof plan !== 'string' || typeof at !== 'number') continue;
    const known = planOf(plan);
    if (!known || !Number.isFinite(at) || at < 0) continue;
    log.push({ plan: known.id, at });
  }
  return log.slice(0, LOG_KEEP);
}

/** A stored value made safe: unknown fields dropped, the rest checked. */
export function validateState(data: unknown): LotseState {
  const fresh = freshState();
  if (!isRecord(data)) return fresh;
  // Schema 1 held only the first two fields; they carry over.
  if (data.schema !== SCHEMA && data.schema !== 1) return fresh;
  const migrated = data.schema === 1;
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
    panel:
      !migrated && typeof data.panel === 'boolean' ? data.panel : fresh.panel,
    watching:
      !migrated && typeof data.watching === 'boolean'
        ? data.watching
        : fresh.watching,
    log: migrated ? [] : readLog(data.log),
  };
}

export const kitStore = createKitStore<LotseState>({
  key: STORAGE_KEY,
  validate: validateState,
  fresh: freshState,
});
