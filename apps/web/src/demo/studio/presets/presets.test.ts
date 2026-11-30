import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../engine/contrast';
import { readKit } from '../engine/schema';
import type { BrandKit, ThemeColors } from '../engine/types';
import { getBundledFont } from '../fonts';
import {
  DEFAULT_PRESET_ID,
  defaultPresetKit,
  loadPresets,
  PRESET_GROUPS,
  PRESET_IDS,
} from './index';

const FILES = import.meta.glob<unknown>('./*.json', {
  eager: true,
  import: 'default',
});

const KITS: BrandKit[] = Object.entries(FILES).map(([path, json]) => {
  const kit = readKit(json);
  if (!kit) throw new Error(`${path} does not match the kit schema`);
  return kit;
});

// Body text AAA, everything else readable at AA, controls visible at 3:1.
const PAIRS: [keyof ThemeColors, keyof ThemeColors, number][] = [
  ['text', 'background', 7],
  ['text', 'surface', 7],
  ['textMuted', 'background', 4.5],
  ['textMuted', 'surface', 4.5],
  ['link', 'surface', 4.5],
  ['onPrimary', 'primary', 4.5],
  ['primary', 'surface', 3],
];

describe('bundled presets', () => {
  it('lists every file once, under the id in its name', () => {
    const fileIds = Object.keys(FILES).map((path) =>
      path.replace(/^\.\/|\.json$/g, '')
    );
    expect([...fileIds].sort()).toEqual([...PRESET_IDS].sort());
    for (const kit of KITS) expect(fileIds).toContain(kit.id);
  });

  it('opens on Kira A, synchronously', () => {
    expect(defaultPresetKit()?.id).toBe(DEFAULT_PRESET_ID);
    expect(PRESET_GROUPS.kira[0]).toBe(DEFAULT_PRESET_ID);
  });

  it('loads every preset in gallery order', async () => {
    const kits = await loadPresets();
    expect(kits.map((kit) => kit.id)).toEqual(PRESET_IDS);
  });

  it('sets type only in fonts the studio ships', () => {
    for (const kit of KITS) {
      for (const slot of ['heading', 'body', 'mono'] as const) {
        const ref = kit.typography[slot];
        const font = getBundledFont(ref.fileIds?.[0] ?? '');
        expect(font?.cssFamily, `${kit.id} ${slot}`).toBe(ref.family);
      }
    }
  });

  it('keeps text and controls readable in both modes', () => {
    for (const kit of KITS) {
      for (const mode of ['light', 'dark'] as const) {
        const theme = kit.themes[mode];
        for (const [foreground, background, minimum] of PAIRS) {
          const ratio = contrastRatio(theme[foreground], theme[background]);
          expect(
            ratio,
            `${kit.id} ${mode} ${foreground}/${background}`
          ).toBeGreaterThanOrEqual(minimum);
        }
      }
    }
  });

  it('embeds every logo file, never a link to one', () => {
    for (const kit of KITS) {
      const logos = JSON.stringify(kit.logos);
      expect(logos, kit.id).not.toMatch(/(?:href|src)=\\"https?:/);
      for (const logo of Object.values(kit.logos)) {
        expect(
          Boolean(logo?.svg || logo?.dataUrl || logo?.wordmark),
          kit.id
        ).toBe(true);
      }
    }
  });

  it('marks the Kira directions as unapproved proposals with type-only wordmarks', () => {
    const kira = KITS.filter((kit) => PRESET_GROUPS.kira.includes(kit.id));
    expect(kira).toHaveLength(PRESET_GROUPS.kira.length);
    for (const kit of kira) {
      expect(kit.status).toBe('proposal');
      expect(kit.statusNote?.de).toBeTruthy();
      expect(kit.statusNote?.en).toBeTruthy();
      expect(kit.appName).toBe('Kira');
      expect(Object.keys(kit.logos)).toEqual(['wordmark']);
      expect(kit.logos.wordmark?.svg).toBeUndefined();
      expect(kit.logos.wordmark?.dataUrl).toBeUndefined();
    }

    // Three distinct directions: no two share their palette or heading face.
    const directions = kira.filter((kit) => kit.id !== 'kira-fintaro-baseline');
    expect(new Set(directions.map((kit) => kit.colors.primary)).size).toBe(3);
    expect(
      new Set(directions.map((kit) => kit.typography.heading.family)).size
    ).toBe(3);
    expect(new Set(directions.map((kit) => kit.shape.controls)).size).toBe(3);
  });
});
