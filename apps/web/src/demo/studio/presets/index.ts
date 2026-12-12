// The Branding Studio's bundled kits. `scripts/build-presets.ts` writes the
// JSON files; regenerate them rather than editing by hand.
//
// "Original Macro" is not among them: the engine derives it at runtime from
// the app's own themes (`originalMacroKit` in `engine/original.ts`),
// `BrandStudioProvider` lists it first, and the demo opens with it. These
// kits apply only when someone picks one in the Branding Studio.

import { readKit } from '../engine/schema';
import type { BrandKit } from '../engine/types';

export type PresetGroup = 'kira' | 'brands' | 'demoCompanies' | 'examples';

/**
 * Presets in gallery order. `kira`: the official Kira Secure Suite kit (from
 * KIRA's brand repository), then the three outdated drafts from before KIRA
 * had a brand.
 * `brands`: the official Fintaro kit (from its brand kit), the fintaro.ai
 * website import and the website imports of other real companies.
 * `demoCompanies`: the fictional companies of the demo world.
 * `examples`: fictional example brands from other industries (law firm,
 * clinic, joinery, payments, hotel, architecture), not in the demo data.
 */
export const PRESET_GROUPS: Readonly<Record<PresetGroup, readonly string[]>> = {
  kira: ['kira', 'kira-editorial', 'kira-sculptural', 'kira-bento'],
  brands: [
    'fintaro-workspace',
    'fintaro-finance',
    'fintaro-website',
    'servas',
    'macro-website',
  ],
  demoCompanies: [
    'alpenblick',
    'donautal',
    'kaltenbach',
    'feldkirch',
    'hofmann',
    'steinbauer',
  ],
  examples: [
    'grauwald',
    'auenfeld',
    'fichtenried',
    'brueckwerk',
    'mirensee',
    'hangweg',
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
