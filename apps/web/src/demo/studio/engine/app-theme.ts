import { macroDarkTheme } from '@theme/themes/macro-dark';
import { macroLightTheme } from '@theme/themes/macro-light';
import {
  paletteTokens,
  type ThemeColorTokens,
  type ThemeV3,
} from '@theme/types/themeTypes';
import { addressParam } from '../../url-state/code';
import {
  DEMO_DARK_THEME_KEY,
  DEMO_LIGHT_THEME_KEY,
  themeSlug,
} from '../../url-state/params';
import {
  composite,
  formatHex,
  mixOklch,
  oklchToHex,
  rgbaOf,
  toOklch,
  withAlpha,
} from './color';
import { fixContrast, WCAG } from './contrast';
import type { BrandKit, ColorHex, ThemeColors, ThemeMode } from './types';

/** Ids of the app themes the engine registers for a kit: `brand:<kitId>:light|dark`. */
export const BRAND_THEME_PREFIX = 'brand:';

export const ORIGINAL_THEME_IDS: Readonly<Record<ThemeMode, string>> = {
  light: macroLightTheme.id,
  dark: macroDarkTheme.id,
};

export function brandThemeId(kitId: string, mode: ThemeMode): string {
  return `${BRAND_THEME_PREFIX}${kitId}:${mode}`;
}

export function isBrandThemeId(id: string): boolean {
  return id.startsWith(BRAND_THEME_PREFIX);
}

/** Whether the address names `id` as this mode's theme (`?demo-dark-theme=macro-dark`). */
function addressNamesTheme(id: string, mode: ThemeMode): boolean {
  try {
    const key = mode === 'light' ? DEMO_LIGHT_THEME_KEY : DEMO_DARK_THEME_KEY;
    // Readable, or packed into the state code once the sync has run.
    const value = addressParam(key);
    return !!value && themeSlug(value) === themeSlug(id);
  } catch {
    return false;
  }
}

/**
 * Whether a mode keeps the theme a person picked instead of moving to
 * `target`: a non-brand theme other than Macro's default for that mode (a
 * built-in like Ember, or one of their own). A brand's theme gives way to
 * the kit being applied, and so does Macro's default, unless the address
 * names it for that mode (a branded page where it was picked by hand).
 */
export function keepsPickedTheme(
  stored: unknown,
  target: string,
  mode: ThemeMode
): boolean {
  return (
    typeof stored === 'string' &&
    stored !== target &&
    !isBrandThemeId(stored) &&
    (stored !== ORIGINAL_THEME_IDS[mode] || addressNamesTheme(stored, mode))
  );
}

/** The original kit keeps the app's own Macro Light / Macro Dark themes. */
export function isOriginalKit(kit: Pick<BrandKit, 'status'>): boolean {
  return kit.status === 'original';
}

type PaletteToken = (typeof paletteTokens)[number];

// The app's palette hues (Tailwind 500 angles), for placing brand colours.
const PALETTE_HUES: Readonly<Record<PaletteToken, number>> = {
  red: 25.331,
  orange: 47.604,
  amber: 70.08,
  yellow: 86.047,
  lime: 130.85,
  green: 149.579,
  teal: 182.503,
  cyan: 215.221,
  blue: 259.815,
  violet: 292.717,
  purple: 303.9,
  pink: 354.308,
};

const PALETTE_MATCH_DEGREES = 24;

function hueDistance(a: number, b: number): number {
  const delta = Math.abs(a - b) % 360;
  return delta > 180 ? 360 - delta : delta;
}

/**
 * The mode's palette (Macro's, which entity icons, charts and labels use)
 * with each brand colour moved into the slot nearest its hue: the slot keeps
 * its lightness, so icons stay as legible as before, and takes the brand's
 * hue and chroma. Greys and far-off hues leave the palette alone.
 */
function harmonizedPalette(
  kit: BrandKit,
  base: ThemeColorTokens
): Record<PaletteToken, string> {
  const palette = Object.fromEntries(
    paletteTokens.map((token) => [token, base[token] ?? ''])
  ) as Record<PaletteToken, string>;
  const taken = new Set<PaletteToken>();

  const brandColors = [
    kit.colors.primary,
    kit.colors.accent,
    kit.colors.secondary,
  ];
  for (const color of brandColors) {
    if (!color) continue;
    const brand = toOklch(color);
    if (brand.c < 0.04) continue;

    const slot = paletteTokens
      .filter((token) => !taken.has(token))
      .map((token) => ({
        token,
        distance: hueDistance(PALETTE_HUES[token], brand.h),
      }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (!slot || slot.distance > PALETTE_MATCH_DEGREES) continue;

    const original = toOklch(palette[slot.token]);
    palette[slot.token] = oklchToHex({
      l: original.l,
      c: Math.min(0.25, Math.max(0.08, brand.c)),
      h: brand.h,
      alpha: 1,
    });
    taken.add(slot.token);
  }
  return palette;
}

/**
 * The app theme tokens for one appearance of a kit. Starts from Macro Light /
 * Macro Dark so every semantic and extension token the app expects exists,
 * then writes the kit's concrete colours over the input ramps and the
 * semantics the kit defines (links, selection, status, focus ring, accent ink).
 */
export function kitThemeTokens(
  kit: BrandKit,
  mode: ThemeMode
): ThemeColorTokens {
  const base = mode === 'light' ? macroLightTheme : macroDarkTheme;
  const theme: ThemeColors = kit.themes[mode];
  const light = mode === 'light';
  const surfaces = [theme.background, theme.surface, theme.surfaceRaised];
  const atLeast = (color: string, ratio: number): ColorHex =>
    fixContrast(color, surfaces, { ratio }).color;

  // A destructive button adds up to 32% of its status color over the
  // surface (pressed state). Its text needs contrast on that tint as well.
  const dangerFill = { ...rgbaOf(theme.danger), alpha: 0.32 };
  const dangerSurfaces = surfaces.map((surface) =>
    formatHex(composite(dangerFill, rgbaOf(surface)))
  );
  const failureInk = fixContrast(
    theme.danger,
    [...surfaces, ...dangerSurfaces],
    { ratio: WCAG.aaNormal }
  ).color;

  const raisedStep = (amount: number): ColorHex =>
    light
      ? theme.surfaceRaised
      : mixOklch(theme.surfaceRaised, theme.text, amount);

  const selectionAlpha = toOklch(theme.selection).alpha;

  return {
    ...base.colorTokens,
    'surface-0': theme.background,
    'surface-1': theme.surface,
    'surface-2': theme.surfaceRaised,
    'surface-3': raisedStep(0.035),
    'surface-4': raisedStep(0.07),
    'content-0': theme.text,
    'content-1': mixOklch(theme.text, theme.textMuted, 0.4),
    'content-2': theme.textMuted,
    'content-3': atLeast(
      mixOklch(theme.textMuted, theme.background, 0.25),
      WCAG.aaNormal
    ),
    'content-4': atLeast(
      mixOklch(theme.textMuted, theme.background, 0.45),
      WCAG.uiComponent
    ),
    edge: theme.border,
    'edge-muted': mixOklch(theme.border, theme.surface, 0.45),
    accent: theme.primary,
    ...harmonizedPalette(kit, base.colorTokens),
    link: theme.link,
    'link-hover': atLeast(
      mixOklch(theme.link, light ? '#000000' : '#ffffff', 0.15),
      WCAG.aaNormal
    ),
    'link-visited': theme.link,
    selected: theme.selection,
    success: theme.success,
    warning: theme.warning,
    failure: theme.danger,
    chrome: light
      ? base.colorTokens.chrome
      : mixOklch(theme.background, theme.text, 0.04),
    // Extension tokens: written as --color-<name> like every other token.
    'accent-contrast': theme.onPrimary,
    'edge-focus': theme.focus,
    'list-selected-highlighted': withAlpha(
      theme.selection,
      Math.min(0.5, selectionAlpha * 2)
    ),
    'success-ink': atLeast(theme.success, WCAG.aaNormal),
    'warning-ink': atLeast(theme.warning, WCAG.aaNormal),
    'failure-ink': failureInk,
    'brand-accent': theme.accent,
    'brand-on-accent': theme.onAccent,
  };
}

/** The app theme a kit's appearance registers as (`brand:<kitId>:<mode>`). */
export function kitAppTheme(kit: BrandKit, mode: ThemeMode): ThemeV3 {
  if (isOriginalKit(kit))
    return mode === 'light' ? macroLightTheme : macroDarkTheme;
  return {
    id: brandThemeId(kit.id, mode),
    name: `${kit.name} · ${mode === 'light' ? 'Light' : 'Dark'}`,
    version: 3,
    mode,
    colorTokens: kitThemeTokens(kit, mode),
  };
}

export function kitAppThemes(kit: BrandKit): Record<ThemeMode, ThemeV3> {
  return { light: kitAppTheme(kit, 'light'), dark: kitAppTheme(kit, 'dark') };
}

/** The colours index.html's boot shell paints before the app runs (`html-color-theme`). */
export function bootShellColors(theme: ThemeColors): {
  color: string;
  panel: string;
  ink: string;
  muted: string;
  input: string;
} {
  return {
    color: theme.background,
    panel: theme.surface,
    ink: theme.text,
    muted: theme.textMuted,
    input: theme.surfaceRaised,
  };
}
