import { readDemoMeta } from '../../store/meta';
import { openDemoPersistence } from '../../store/persistence';
import type { DemoWorld } from '../../store/types';
import { notifyUrlState } from '../../url-state/notify';
import { frameKit, readDrafts } from './draft';
import { readKit, readUploadedFont } from './schema';
import type { BrandKit, UploadedFont } from './types';

/**
 * The studio's saved state: custom kits and edited presets by id, uploaded
 * fonts, and which kit is active. One state for the whole demo, not per
 * content locale, so a language switch keeps the brand.
 */
export type BrandState = {
  activeKitId: string;
  /** Custom kits, and presets someone edited (same id as the preset). */
  kits: Record<string, BrandKit>;
  fonts: Record<string, UploadedFont>;
};

// The brand state goes through the demo store's persistence (IndexedDB
// `macro-demo`, else localStorage, else memory) under its own key, so a
// locale switch or a restart keeps it and a demo reset clears it with the
// worlds. That layer stores world-shaped records; the state rides in one.
const STATE_KEY = 'branding:v1';
const STATE_VERSION = 1;
const KITS_TABLE = 'brand-kits';
const FONTS_TABLE = 'brand-fonts';
const ACTIVE_KEY = 'brand:active-kit';

function toEnvelope(state: BrandState): DemoWorld {
  return {
    version: STATE_VERSION,
    locale: readDemoMeta().locale,
    seededAt: new Date().toISOString(),
    session: { signedIn: false, userId: null },
    tables: { [KITS_TABLE]: state.kits, [FONTS_TABLE]: state.fonts },
    kv: { [ACTIVE_KEY]: state.activeKitId },
  };
}

function fromEnvelope(world: DemoWorld): BrandState | undefined {
  if (world.version !== STATE_VERSION) return undefined;
  const active = world.kv[ACTIVE_KEY];
  if (typeof active !== 'string') return undefined;

  const kits: Record<string, BrandKit> = {};
  for (const value of Object.values(world.tables[KITS_TABLE] ?? {})) {
    const kit = readKit(value);
    if (kit) kits[kit.id] = kit;
  }
  const fonts: Record<string, UploadedFont> = {};
  for (const value of Object.values(world.tables[FONTS_TABLE] ?? {})) {
    const font = readUploadedFont(value);
    if (font) fonts[font.id] = font;
  }
  return { activeKitId: active, kits, fonts };
}

export type BrandStorage = {
  kind: 'indexeddb' | 'localstorage' | 'memory';
  load(): Promise<BrandState | undefined>;
  save(state: BrandState): Promise<void>;
};

/** Opens the brand state's storage (the demo persistence, see above). */
export async function openBrandStorage(): Promise<BrandStorage> {
  const persistence = await openDemoPersistence();
  return {
    kind: persistence.kind,
    async load() {
      const world = await persistence.read(STATE_KEY);
      return world ? fromEnvelope(world) : undefined;
    },
    async save(state) {
      await persistence.write(STATE_KEY, toEnvelope(state));
    },
  };
}

// The active kit, readable synchronously before any app module runs (see
// boot.ts). Under the world prefix so a demo reset clears it with the worlds
// and the brand state above; a locale switch or restart keeps it. Version 2:
// version 1 also held the kit the demo used to open with (Kira A), which a
// visitor never picked; the saved brand state above still restores a kit
// someone did pick.
export const BOOT_SNAPSHOT_KEY = 'macro-demo:world:brand-boot-2';

export type BootSnapshot =
  | { kind: 'original'; kitId: string }
  | { kind: 'kit'; kit: BrandKit };

/**
 * The kit this document boots with. A studio frame that shows the draft
 * (`?demo-frame-kit=draft`, `draft.ts`) gets the applied kit's draft when
 * there is one.
 */
export function readBootSnapshot(): BootSnapshot | undefined {
  const stored = readStoredBootSnapshot();
  if (stored?.kind !== 'kit' || frameKit() !== 'draft') return stored;
  const draft = readDrafts()[stored.kit.id];
  return draft ? { kind: 'kit', kit: draft } : stored;
}

function readStoredBootSnapshot(): BootSnapshot | undefined {
  try {
    const raw = localStorage.getItem(BOOT_SNAPSHOT_KEY);
    if (!raw) return undefined;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || !('kind' in value)) {
      return undefined;
    }
    if (
      value.kind === 'original' &&
      'kitId' in value &&
      typeof value.kitId === 'string'
    ) {
      return { kind: 'original', kitId: value.kitId };
    }
    if (value.kind === 'kit' && 'kit' in value) {
      const kit = readKit(value.kit);
      return kit ? { kind: 'kit', kit } : undefined;
    }
  } catch {
    // An unreadable snapshot boots the default kit.
  }
  return undefined;
}

/** Saves the kit the next boot applies; a studio frame only follows and never saves. */
export function writeBootSnapshot(snapshot: BootSnapshot): void {
  if (frameKit()) return;
  try {
    localStorage.setItem(BOOT_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Full or unavailable storage: the next load applies the kit after boot.
  }
  // The address names the kit (`../../url-state/`).
  notifyUrlState();
}
