import { isThemeV3 } from '@theme/utils/themeValidation';
import { describe, expect, it } from 'vitest';
import { brandThemeId, kitAppTheme } from './app-theme';
import { toOklch } from './color';
import { contrastRatio } from './contrast';
import {
  completeKit,
  deriveScale,
  deriveThemeColors,
  deriveThemes,
  SCALE_STEPS,
} from './derive';
import { contrastMatrix, fixAllPairs } from './matrix';
import { originalMacroKit } from './original';
import type { BrandColors, ThemeColors, ThemeMode } from './types';

const MODES: ThemeMode[] = ['light', 'dark'];

// Brand palettes across hue, lightness and chroma: a navy with a light sky
// accent, a light-only colour, a saturated yellow, a near-black, a grey, a
// near-white, a vivid magenta and a muted green with an explicit neutral.
const PALETTES: BrandColors[] = [
  { primary: '#192a6e', accent: '#99ceeb', secondary: '#4360b4' },
  { primary: '#99ceeb' },
  { primary: '#ffd400', accent: '#0b3d91' },
  { primary: '#111111' },
  { primary: '#808080' },
  { primary: '#f7f7f2', secondary: '#c2410c' },
  { primary: '#e6007e', accent: '#00a19a' },
  {
    primary: '#5b7f5e',
    neutral: '#78716c',
    danger: '#ff3b30',
    warning: '#ffcc00',
  },
];

describe('deriveScale', () => {
  const bases = [
    '#192a6e',
    '#99ceeb',
    '#ff0000',
    '#ffd400',
    '#7a7a7a',
    '#fafafa',
    '#050505',
    '#00a19a',
  ];

  it.each(bases)('runs from light to dark without a reversal (%s)', (base) => {
    for (const kind of ['chromatic', 'neutral'] as const) {
      const scale = deriveScale(base, kind);
      expect(Object.keys(scale)).toEqual([...SCALE_STEPS]);
      const lightness = SCALE_STEPS.map((step) => toOklch(scale[step]).l);
      for (let index = 1; index < lightness.length; index++) {
        expect(lightness[index]).toBeLessThan(lightness[index - 1] ?? 1);
      }
    }
  });

  it('keeps the brand colour as one of its steps', () => {
    expect(Object.values(deriveScale('#192a6e'))).toContain('#192a6e');
    expect(deriveScale('#99ceeb')['300']).toBe('#99ceeb');
  });

  it('keeps the hue of a chromatic base', () => {
    const scale = deriveScale('#4360b4');
    const hue = toOklch('#4360b4').h;
    for (const step of ['200', '400', '600', '800'] as const) {
      expect(Math.abs(toOklch(scale[step]).h - hue)).toBeLessThan(3);
    }
  });
});

function textPairs(theme: ThemeColors): [string, number][] {
  const surfaces = [theme.background, theme.surface, theme.surfaceRaised];
  return [
    ...surfaces.map((surface): [string, number] => [
      `text`,
      contrastRatio(theme.text, surface),
    ]),
    ...surfaces.map((surface): [string, number] => [
      `muted`,
      contrastRatio(theme.textMuted, surface),
    ]),
    ...surfaces.map((surface): [string, number] => [
      `link`,
      contrastRatio(theme.link, surface),
    ]),
    ['on-primary', contrastRatio(theme.onPrimary, theme.primary)],
    ['on-accent', contrastRatio(theme.onAccent, theme.accent)],
    ['inverse', contrastRatio(theme.textInverse, theme.text)],
  ];
}

function uiPairs(theme: ThemeColors): number[] {
  const surfaces = [theme.background, theme.surface, theme.surfaceRaised];
  const ui = [
    theme.primary,
    theme.accent,
    theme.focus,
    theme.success,
    theme.warning,
    theme.danger,
  ];
  return ui.flatMap((color) =>
    surfaces.map((surface) => contrastRatio(color, surface))
  );
}

describe('deriveThemeColors', () => {
  it.each(PALETTES)('passes WCAG AA for text and 3:1 for UI (%o)', (colors) => {
    for (const mode of MODES) {
      const theme = deriveThemeColors(colors, mode);
      for (const [, ratio] of textPairs(theme))
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      for (const ratio of uiPairs(theme))
        expect(ratio).toBeGreaterThanOrEqual(3);
      expect(
        contrastMatrix(theme).filter(
          (entry) => entry.usage !== 'decorative' && entry.level === 'fail'
        )
      ).toEqual([]);
    }
  });

  it('gives body text AAA and keeps surfaces in the mode', () => {
    const light = deriveThemeColors(
      PALETTES[0] ?? { primary: '#192a6e' },
      'light'
    );
    const dark = deriveThemeColors(
      PALETTES[0] ?? { primary: '#192a6e' },
      'dark'
    );
    expect(contrastRatio(light.text, light.background)).toBeGreaterThanOrEqual(
      7
    );
    expect(contrastRatio(dark.text, dark.surfaceRaised)).toBeGreaterThanOrEqual(
      7
    );
    expect(toOklch(light.background).l).toBeGreaterThan(0.9);
    expect(toOklch(dark.background).l).toBeLessThan(0.25);
  });

  it('raises muted text and links to AAA in high contrast', () => {
    for (const mode of MODES) {
      const theme = deriveThemeColors({ primary: '#e6007e' }, mode, {
        contrast: 'high',
      });
      for (const surface of [
        theme.background,
        theme.surface,
        theme.surfaceRaised,
      ]) {
        expect(contrastRatio(theme.textMuted, surface)).toBeGreaterThanOrEqual(
          7
        );
        expect(contrastRatio(theme.link, surface)).toBeGreaterThanOrEqual(7);
      }
    }
  });

  it('leads with the brand colour that fits each mode', () => {
    const themes = deriveThemes({ primary: '#192a6e', accent: '#99ceeb' });
    expect(themes.light.primary).toBe('#192a6e');
    expect(themes.dark.primary).toBe('#99ceeb');
    const forced = deriveThemes(
      { primary: '#192a6e', accent: '#99ceeb' },
      { lead: { dark: 'primary' } }
    );
    expect(toOklch(forced.dark.primary).h).toBeCloseTo(toOklch('#192a6e').h, 0);
  });
});

describe('fixAllPairs', () => {
  it('repairs a hand-edited theme without touching its surfaces', () => {
    const theme = deriveThemeColors({ primary: '#192a6e' }, 'light');
    const broken = {
      ...theme,
      textMuted: '#c8c8c8',
      link: '#a6beff',
      onPrimary: '#1a1a1a',
    } as const;
    const fixed = fixAllPairs(broken);
    expect(fixed.background).toBe(theme.background);
    expect(
      contrastMatrix(fixed).filter(
        (entry) => entry.usage !== 'decorative' && entry.level === 'fail'
      )
    ).toEqual([]);
  });
});

describe('kit themes', () => {
  const kit = completeKit({
    schema: 'macro-demo-brandkit/1',
    id: 'test-kit',
    name: 'Test',
    appName: 'Testa',
    status: 'custom',
    logos: {},
    colors: { primary: '#192a6e', accent: '#99ceeb' },
    typography: {
      heading: {
        family: 'Plus Jakarta Sans',
        source: 'bundled',
        fileIds: ['plus-jakarta-sans'],
      },
      body: {
        family: 'Plus Jakarta Sans',
        source: 'bundled',
        fileIds: ['plus-jakarta-sans'],
      },
      mono: {
        family: 'JetBrains Mono',
        source: 'bundled',
        fileIds: ['jetbrains-mono'],
      },
    },
    shape: { radius: 8, density: 'default' },
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  });

  it('derives the scales and both themes a draft lacks', () => {
    expect(kit.colors.scales?.primary?.['950']).toBe('#192a6e');
    expect(kit.themes.dark.primary).toBe('#99ceeb');
  });

  it.each(MODES)('registers as a valid app theme (%s)', (mode) => {
    const theme = kitAppTheme(kit, mode);
    expect(isThemeV3(theme)).toBe(true);
    expect(theme.id).toBe(brandThemeId('test-kit', mode));
    expect(theme.mode).toBe(mode);
    expect(theme.colorTokens['surface-0']).toBe(kit.themes[mode].background);
    expect(theme.colorTokens.accent).toBe(kit.themes[mode].primary);
    expect(theme.colorTokens['edge-focus']).toBe(kit.themes[mode].focus);
    const ink = theme.colorTokens['failure-ink'] ?? '';
    expect(
      contrastRatio(ink, kit.themes[mode].background)
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the app’s own themes for Original Macro', () => {
    const original = originalMacroKit();
    expect(kitAppTheme(original, 'light').id).toBe('Macro Light');
    expect(kitAppTheme(original, 'dark').id).toBe('Macro Dark');
    expect(original.themes.light.background).toBe('#f5f5f5');
    expect(original.themes.dark.background).toBe('#0e0e0e');
  });
});
