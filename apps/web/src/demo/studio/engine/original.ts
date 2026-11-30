import { macroDarkTheme } from '@theme/themes/macro-dark';
import { macroLightTheme } from '@theme/themes/macro-light';
import { resolveThemeColors } from '@theme/utils/resolvedThemeColors';
import { bundledFontRef, getBundledFont } from '../fonts';
import { formatHex, oklchToHex, rgbaOf, withAlpha } from './color';
import { relativeLuminance } from './contrast';
import type { BrandKit, FontRef, ThemeColors, ThemeMode } from './types';

/** The kit that restores the app as it ships: Macro's name, mark, themes and fonts. */
export const ORIGINAL_KIT_ID = 'macro-original';

const RELEASED = '2026-01-01T00:00:00.000Z';

function token(tokens: Record<string, string>, name: string): string {
  const value = tokens[name];
  if (!value) throw new Error(`[branding] Macro theme lacks ${name}`);
  return value;
}

/** Macro Light / Macro Dark as concrete colours, resolved the way the app resolves them. */
export function originalThemeColors(mode: ThemeMode): ThemeColors {
  const theme = mode === 'light' ? macroLightTheme : macroDarkTheme;
  const resolved = resolveThemeColors(theme.colorTokens, mode);
  const hex = (name: keyof typeof resolved) => oklchToHex(resolved[name]);

  const accent = hex('accent');
  // Accent buttons pick black or white ink by luminance (buttonAccentVars).
  const onAccent =
    relativeLuminance(rgbaOf(accent)) > 0.179 ? '#000000' : '#ffffff';
  const ink = hex('ink');
  const palette = (name: string) =>
    formatHex(rgbaOf(token(theme.colorTokens, name)));

  return {
    background: hex('page'),
    surface: hex('panel'),
    surfaceRaised: hex('surface-2'),
    border: hex('edge'),
    text: ink,
    textMuted: formatHex(rgbaOf(token(theme.colorTokens, 'content-2'))),
    textInverse: mode === 'light' ? '#ffffff' : hex('page'),
    primary: accent,
    onPrimary: onAccent,
    accent,
    onAccent,
    link: accent,
    focus: withAlpha(ink, 0.4),
    selection: withAlpha(accent, 0.08),
    success: palette('green'),
    warning: palette(mode === 'light' ? 'yellow' : 'amber'),
    danger: palette('red'),
  };
}

function appFont(id: string, family: string): FontRef {
  const font = getBundledFont(id);
  return font ? bundledFontRef(font) : { family, source: 'system' };
}

/** "Original Macro": restoring it hands the app back its own identity. */
export function originalMacroKit(): BrandKit {
  return {
    schema: 'macro-demo-brandkit/1',
    id: ORIGINAL_KIT_ID,
    name: 'Original Macro',
    appName: 'Macro',
    claim: {
      de: 'Der Open-Source-Arbeitsbereich',
      en: 'The open source workspace',
    },
    status: 'original',
    source: { kind: 'preset' },
    logos: {},
    colors: {
      primary: oklchToHex(
        resolveThemeColors(macroLightTheme.colorTokens, 'light').accent
      ),
      neutral: '#737373',
    },
    themes: {
      light: originalThemeColors('light'),
      dark: originalThemeColors('dark'),
    },
    typography: {
      heading: appFont('inter', 'Inter Variable'),
      body: appFont('inter', 'Inter Variable'),
      mono: appFont('roboto-mono', 'Roboto Mono Variable'),
      baseSize: 14,
    },
    shape: {
      radius: 6,
      density: 'default',
      controls: 'pill',
      primaryButton: 'neutral',
    },
    createdAt: RELEASED,
    updatedAt: RELEASED,
  };
}
