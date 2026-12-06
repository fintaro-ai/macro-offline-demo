import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../engine/contrast';
import { readKit } from '../engine/schema';
import type { BrandKit, ThemeColors } from '../engine/types';
import { getBundledFont } from '../fonts';
import { loadPresets, PRESET_GROUPS, PRESET_IDS } from './index';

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

  it('builds KIRA from its brand repository: tokens, logo, fonts', () => {
    const kira = KITS.find((kit) => kit.id === 'kira');
    if (!kira) throw new Error('the official KIRA kit is missing');

    expect(kira.status).toBe('approved');
    expect(kira.appName).toBe('KIRA CoWork');
    expect(kira.source?.notes?.join(' ')).toContain('kira-garage@a50ae0c');
    expect(kira.colors).toMatchObject({
      primary: '#272f3c',
      accent: '#ffae00',
      secondary: '#3b475a',
    });
    expect(kira.themes.light).toMatchObject({
      background: '#f2f2f2',
      surface: '#ffffff',
      text: '#272f3c',
      link: '#0055ff',
      focus: '#0055ff',
      accent: '#ffae00',
      // Gold is too light for white text: ink on gold buttons.
      onAccent: '#272f3c',
    });
    expect(kira.shape).toMatchObject({ radius: 8, primaryButton: 'accent' });
    expect(kira.typography.heading.family).toBe('Wix Madefor Display');
    expect(kira.typography.headingWeight).toBe(600);
    expect(kira.typography.body.family).toBe('Instrument Sans');

    // The original two-path logo, and none of Fintaro's colours.
    const logo = kira.logos.wordmark?.svg ?? '';
    expect(logo.match(/<path /g)).toHaveLength(2);
    expect(logo).toContain('#272F3C');
    expect(logo).toContain('#FFAE00');
    const kit = JSON.stringify(kira).toLowerCase();
    for (const fintaro of ['#192a6e', '#99ceeb', '#4360b4']) {
      expect(kit).not.toContain(fintaro);
    }
  });

  it('builds Fintaro from its brand kit: tokens, logo set, house face', () => {
    const fintaro = KITS.find((kit) => kit.id === 'fintaro-workspace');
    if (!fintaro) throw new Error('the official Fintaro kit is missing');

    expect(fintaro.status).toBe('approved');
    expect(fintaro.source?.notes?.join(' ')).toContain('fintaro@b905786');
    expect(fintaro.colors).toMatchObject({
      primary: '#192a6e',
      secondary: '#4360b4',
      accent: '#99ceeb',
    });
    expect(fintaro.themes.light).toMatchObject({
      background: '#f6f8fc',
      text: '#1a1a1a',
      onAccent: '#192a6e',
    });
    expect(fintaro.themes.dark).toMatchObject({
      background: '#0a0f1e',
      primary: '#99ceeb',
      onPrimary: '#0a0f1e',
    });
    expect(fintaro.typography.heading.family).toBe('Plus Jakarta Sans');
    expect(fintaro.typography.body.family).toBe('Plus Jakarta Sans');
    expect(Object.keys(fintaro.logos).sort()).toEqual(
      [
        'appIcon192',
        'appIcon512',
        'favicon',
        'icon',
        'inverted',
        'mono',
        'wordmark',
      ].sort()
    );
    expect(fintaro.logos.wordmark?.svg).toContain('#192a6e');
    expect(fintaro.logos.inverted?.svg).toContain('white');
  });

  it('marks the old Kira directions as outdated type-only drafts', () => {
    const drafts = KITS.filter(
      (kit) => PRESET_GROUPS.kira.includes(kit.id) && kit.id !== 'kira'
    );
    expect(drafts).toHaveLength(3);
    for (const kit of drafts) {
      expect(kit.status).toBe('proposal');
      expect(kit.statusNote?.de).toContain('veraltet');
      expect(kit.statusNote?.en).toContain('outdated');
      expect(kit.appName).toBe('Kira');
      expect(Object.keys(kit.logos)).toEqual(['wordmark']);
      expect(kit.logos.wordmark?.svg).toBeUndefined();
      expect(kit.logos.wordmark?.dataUrl).toBeUndefined();
    }

    // Three distinct directions: no two share their palette or heading face.
    expect(new Set(drafts.map((kit) => kit.colors.primary)).size).toBe(3);
    expect(
      new Set(drafts.map((kit) => kit.typography.heading.family)).size
    ).toBe(3);
    expect(new Set(drafts.map((kit) => kit.shape.controls)).size).toBe(3);
  });
});
