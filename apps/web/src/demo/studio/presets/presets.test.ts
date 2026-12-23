import { describe, expect, it } from 'vitest';
import { kitThemeTokens } from '../engine/app-theme';
import { isColorHex, toOklch } from '../engine/color';
import { contrastRatio } from '../engine/contrast';
import { kitModeVars, kitShapeVars } from '../engine/kit-style';
import { readKit } from '../engine/schema';
import type { BrandKit, ThemeColors } from '../engine/types';
import { getBundledFont } from '../fonts';
import { loadPresets, PRESET_GROUPS, PRESET_IDS } from './index';
import { PRESET_REVISIONS } from './revisions';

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

  it('records the revision of each preset for the boot path', () => {
    expect(PRESET_REVISIONS).toEqual(
      Object.fromEntries(KITS.map((kit) => [kit.id, kit.updatedAt]))
    );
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

  it('builds Kira Secure Suite from its brand repository: tokens, logo, fonts', () => {
    const kira = KITS.find((kit) => kit.id === 'kira');
    if (!kira) throw new Error('the official Kira Secure Suite kit is missing');

    expect(kira.status).toBe('approved');
    expect(kira.name).toBe('Kira Secure Suite');
    expect(kira.appName).toBe('Kira Secure Suite');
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
    // Dark mode on KIRA's own colours: ink grounds, slate lines, paper text,
    // gold leading with ink on it.
    expect(kira.themes.dark).toMatchObject({
      surfaceRaised: '#272f3c',
      border: '#3b475a',
      text: '#f2f2f2',
      textInverse: '#272f3c',
      primary: '#ffae00',
      onPrimary: '#272f3c',
      accent: '#ffae00',
      onAccent: '#272f3c',
      warning: '#fdba5f',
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

    // The square marks are the wordmark's own K alone: in the text colour, so
    // it shows in both modes, and in ink on a gold tile for tabs and icons.
    const letter = / d="(M .+?) M /.exec(logo)?.[1] ?? '';
    expect(letter.length).toBeGreaterThan(1000);
    const shapes = (svg = '') => Array.from(svg.matchAll(/<(path|rect) /g));
    for (const slot of ['icon', 'mono'] as const) {
      const svg = kira.logos[slot]?.svg;
      expect(shapes(svg), slot).toHaveLength(1);
      expect(svg, slot).toContain(` d="${letter}"`);
      expect(svg, slot).toContain('fill="currentColor"');
    }
    for (const slot of ['favicon', 'appIcon192', 'appIcon512'] as const) {
      const svg = kira.logos[slot]?.svg;
      expect(shapes(svg), slot).toHaveLength(2);
      expect(svg, slot).toMatch(/<rect [^>]*fill="#FFAE00"\/>/);
      expect(svg, slot).toContain(` d="${letter}"`);
      expect(svg, slot).toContain('fill="#272F3C"');
    }
    expect(contrastRatio('#272f3c', '#ffae00')).toBeGreaterThan(4.5);
    for (const slot of [
      'icon',
      'mono',
      'favicon',
      'appIcon192',
      'appIcon512',
    ] as const) {
      const box = /viewBox="([^"]+)"/.exec(kira.logos[slot]?.svg ?? '')?.[1];
      const [x = 0, y = 0, width, height] = (box ?? '').split(' ').map(Number);
      expect(width, slot).toBe(height);
      // The K spans 391 to 718 and 342 to 718: centred, nothing cut off.
      expect(x + (width ?? 0) / 2, slot).toBeCloseTo(554.6, 0);
      expect(y + (height ?? 0) / 2, slot).toBeCloseTo(530, 0);
      expect(376 / (height ?? 1), slot).toBeGreaterThan(0.65);
    }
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
    // Light: lots of white, navy actions, blue links.
    expect(fintaro.themes.light).toMatchObject({
      background: '#ffffff',
      surface: '#ffffff',
      surfaceRaised: '#ffffff',
      text: '#1a1a1a',
      primary: '#192a6e',
      onPrimary: '#ffffff',
      link: '#4360b4',
      accent: '#99ceeb',
      onAccent: '#192a6e',
    });
    // Dark: black with Fintaro blue, Türkis as the accent.
    expect(fintaro.themes.dark).toMatchObject({
      background: '#050608',
      primary: '#547aff',
      onPrimary: '#050608',
      link: '#789bff',
      focus: '#789bff',
      accent: '#99ceeb',
    });
    for (const surface of ['background', 'surface', 'surfaceRaised'] as const) {
      const { l, c } = toOklch(fintaro.themes.dark[surface]);
      expect(l, surface).toBeLessThan(0.22);
      // Neutral near-black, no navy tint.
      expect(c, surface).toBeLessThan(0.01);
    }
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
      expect(kit.name).toMatch(/^Kira Secure Suite · [ABC] /);
      expect(kit.appName).toBe('Kira Secure Suite');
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

  it('adds six fictional example brands, each with its own drawn mark', () => {
    const examples = PRESET_GROUPS.examples.map((id) => {
      const kit = KITS.find((candidate) => candidate.id === id);
      if (!kit) throw new Error(`example brand ${id} is missing`);
      return kit;
    });
    expect(examples).toHaveLength(6);
    // Not mixed into the demo world's companies.
    for (const id of PRESET_GROUPS.examples) {
      expect(PRESET_GROUPS.demoCompanies).not.toContain(id);
    }

    for (const kit of examples) {
      expect(kit.status, kit.id).toBe('approved');
      expect(kit.appName, kit.id).toBeTruthy();
      expect(kit.claim?.de, kit.id).toBeTruthy();
      expect(kit.claim?.en, kit.id).toBeTruthy();
      expect(kit.source?.notes?.join(' '), kit.id).toContain(
        'Fictional example brand'
      );
      expect(kit.shape.primaryButton, kit.id).toBe('brand');
      // A text wordmark in the heading face, and a mark drawn as inline SVG
      // in the brand colours, one colour and as an app icon.
      expect(kit.logos.wordmark?.wordmark?.fontFamily, kit.id).toBe(
        kit.typography.heading.family
      );
      for (const slot of [
        'icon',
        'mono',
        'favicon',
        'appIcon192',
        'appIcon512',
      ] as const) {
        const svg = kit.logos[slot]?.svg ?? '';
        expect(svg, `${kit.id} ${slot}`).toMatch(
          /^<svg [^>]*viewBox="0 0 64 64"/
        );
        expect(svg, `${kit.id} ${slot}`).not.toMatch(/<(?:image|text|use)\b/);
      }
      expect(kit.logos.icon?.svg, kit.id).toContain(kit.colors.primary);
      expect(kit.logos.mono?.svg, kit.id).toContain('currentColor');
    }

    // Six different trades: no two share their brand colour or heading face.
    expect(new Set(examples.map((kit) => kit.colors.primary)).size).toBe(6);
    expect(
      new Set(examples.map((kit) => kit.typography.heading.family)).size
    ).toBe(6);
  });

  describe.each([
    ['kira', 'Wix Madefor Display', 'Instrument Sans'],
    ['fintaro-workspace', 'Plus Jakarta Sans', 'Plus Jakarta Sans'],
    ['fintaro-finance', 'Plus Jakarta Sans', 'Plus Jakarta Sans'],
  ])('%s in light and dark', (id, headingFamily, bodyFamily) => {
    const kit = KITS.find((candidate) => candidate.id === id);
    if (!kit) throw new Error(`${id} is missing`);
    const tokens = [
      'background',
      'surface',
      'surfaceRaised',
      'border',
      'text',
      'textMuted',
      'textInverse',
      'primary',
      'onPrimary',
      'accent',
      'onAccent',
      'link',
      'focus',
      'selection',
      'success',
      'warning',
      'danger',
    ] as const satisfies readonly (keyof ThemeColors)[];

    it.each(['light', 'dark'] as const)('sets every %s token', (mode) => {
      const theme = kit.themes[mode];
      expect(Object.keys(theme).sort()).toEqual([...tokens].sort());
      for (const token of tokens) {
        expect(isColorHex(theme[token]), `${mode} ${token}`).toBe(true);
      }
    });

    it.each(['light', 'dark'] as const)('reads in %s mode', (mode) => {
      const theme = kit.themes[mode];
      const surfaces = ['background', 'surface', 'surfaceRaised'] as const;
      const ratio = (foreground: keyof ThemeColors, background: string) =>
        contrastRatio(theme[foreground], background);
      for (const surface of surfaces) {
        const ground = theme[surface];
        for (const text of ['text', 'textMuted', 'link'] as const) {
          expect(
            ratio(text, ground),
            `${text} on ${surface}`
          ).toBeGreaterThanOrEqual(4.5);
        }
        for (const control of ['primary', 'focus'] as const) {
          expect(
            ratio(control, ground),
            `${control} on ${surface}`
          ).toBeGreaterThanOrEqual(3);
        }
      }
      // Primary buttons: brand fill (Fintaro) or gold accent fill (Kira).
      expect(ratio('onPrimary', theme.primary)).toBeGreaterThanOrEqual(4.5);
      expect(ratio('onAccent', theme.accent)).toBeGreaterThanOrEqual(4.5);
      const button = kitModeVars(kit, mode);
      expect(
        contrastRatio(
          button['--button-primary-ink'] ?? '',
          button['--button-primary-bg'] ?? ''
        )
      ).toBeGreaterThanOrEqual(4.5);

      // The app tokens the engine writes keep the kit's colours.
      const app = kitThemeTokens(kit, mode);
      expect(app['surface-0']).toBe(theme.background);
      expect(app['content-0']).toBe(theme.text);
      expect(app.link).toBe(theme.link);
      expect(app.accent).toBe(theme.primary);
      expect(app['edge-focus']).toBe(theme.focus);
    });

    it('sets its type in both modes', () => {
      expect(kit.typography.heading.family).toBe(headingFamily);
      expect(kit.typography.body.family).toBe(bodyFamily);
      // Fonts live on :root, not in a mode's variables.
      const shape = kitShapeVars(kit);
      expect(shape['--brand-font-heading']).toContain(headingFamily);
      expect(shape['--font-sans']).toContain(bodyFamily);
      for (const mode of ['light', 'dark'] as const) {
        expect(Object.keys(kitModeVars(kit, mode))).not.toContain(
          '--font-sans'
        );
      }
    });
  });
});
