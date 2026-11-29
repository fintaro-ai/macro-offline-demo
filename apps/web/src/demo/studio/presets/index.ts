// The Branding Studio's bundled kits. `scripts/build-presets.ts` writes the
// JSON files; regenerate them rather than editing by hand.
//
// "Original Macro" is not among them: the engine derives it at runtime from
// the app's own themes (`originalMacroKit` in `engine/original.ts`), and
// `BrandStudioProvider` lists it first.

import { readKit } from '../engine/schema';
import type { BrandKit } from '../engine/types';
import kiraEditorial from './kira-editorial.json';

/** The kit the demo opens with: Kira, proposal A. */
export const DEFAULT_PRESET_ID = 'kira-editorial';

export type PresetGroup = 'kira' | 'brands' | 'demoCompanies';

/**
 * Presets in gallery order. `kira`: the three Kira proposals plus the
 * Fintaro starting point, all marked as not approved. `brands`: Fintaro and
 * the website imports of real companies. `demoCompanies`: the fictional
 * companies of the demo world.
 */
export const PRESET_GROUPS: Readonly<Record<PresetGroup, readonly string[]>> = {
  kira: [
    'kira-editorial',
    'kira-sculptural',
    'kira-bento',
    'kira-fintaro-baseline',
  ],
  brands: ['fintaro-workspace', 'fintaro-website', 'servas', 'macro-website'],
  demoCompanies: [
    'alpenblick',
    'donautal',
    'kaltenbach',
    'feldkirch',
    'hofmann',
    'steinbauer',
  ],
};

export const PRESET_IDS: readonly string[] =
  Object.values(PRESET_GROUPS).flat();

// Each preset loads on demand; the large ones carry inlined logo files.
const PRESET_FILES = import.meta.glob<unknown>('./*.json', {
  import: 'default',
});

function validPreset(id: string, value: unknown): BrandKit | undefined {
  const kit = readKit(value);
  if (kit?.id === id) return kit;

  console.warn(`[branding] bundled preset ${id} is not a valid kit`);
  return undefined;
}

/**
 * Kira A, synchronously, for the boot path (`bootBrand({ defaultKit })`).
 * `undefined` only if the bundled file were broken; the app then stays Macro.
 */
export function defaultPresetKit(): BrandKit | undefined {
  return validPreset(DEFAULT_PRESET_ID, kiraEditorial);
}

/** One bundled preset by id. */
export async function loadPreset(id: string): Promise<BrandKit | undefined> {
  const load = PRESET_FILES[`./${id}.json`];
  if (!load) return undefined;
  return validPreset(id, await load());
}

/** Every bundled preset, in gallery order. */
export async function loadPresets(): Promise<BrandKit[]> {
  const kits = await Promise.all(PRESET_IDS.map((id) => loadPreset(id)));
  return kits.filter((kit): kit is BrandKit => Boolean(kit));
}
