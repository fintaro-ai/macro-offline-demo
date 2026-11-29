import { normalizeHue, oklchToHex, toOklch } from './color';
import type { ColorHex } from './types';

/** Colour-wheel relationships, rotated in OKLCH hue (perceptually even, unlike HSL). */
export type HarmonyKind =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-complementary'
  | 'tetradic';

export const HARMONY_KINDS: readonly HarmonyKind[] = [
  'complementary',
  'analogous',
  'triadic',
  'split-complementary',
  'tetradic',
];

const HARMONY_OFFSETS: Readonly<Record<HarmonyKind, readonly number[]>> = {
  complementary: [180],
  analogous: [-30, 30],
  triadic: [120, 240],
  'split-complementary': [150, 210],
  tetradic: [90, 180, 270],
};

/** The base colour followed by its partners for `kind`, same lightness and chroma. */
export function harmony(base: string, kind: HarmonyKind): ColorHex[] {
  const color = toOklch(base);
  return [
    oklchToHex(color),
    ...HARMONY_OFFSETS[kind].map((offset) =>
      oklchToHex({ ...color, h: normalizeHue(color.h + offset) })
    ),
  ];
}

/**
 * `steps` tints from `base` toward white, evenly spaced in OKLCH lightness
 * (the base itself excluded). Chroma fades with the distance travelled.
 */
export function tints(base: string, steps = 5): ColorHex[] {
  const color = toOklch(base);
  return Array.from({ length: steps }, (_, index) => {
    const amount = (index + 1) / (steps + 1);
    return oklchToHex({
      ...color,
      l: color.l + (0.985 - color.l) * amount,
      c: color.c * (1 - amount * 0.85),
    });
  });
}

/** `steps` shades from `base` toward black, evenly spaced in OKLCH lightness. */
export function shades(base: string, steps = 5): ColorHex[] {
  const color = toOklch(base);
  return Array.from({ length: steps }, (_, index) => {
    const amount = (index + 1) / (steps + 1);
    return oklchToHex({
      ...color,
      l: color.l + (0.12 - color.l) * amount,
      c: color.c * (1 - amount * 0.5),
    });
  });
}

/** Status hues the app's palette uses (Tailwind 500 angles). */
const SEMANTIC_HUES = {
  success: 149.6,
  warning: 70.1,
  danger: 25.3,
  info: 259.8,
} as const;

export type SemanticColors = Record<keyof typeof SEMANTIC_HUES, ColorHex>;

const SEMANTIC_LIGHTNESS = {
  light: { success: 0.62, warning: 0.75, danger: 0.6, info: 0.6 },
  dark: { success: 0.74, warning: 0.8, danger: 0.7, info: 0.72 },
} as const;

/**
 * Success, warning, danger and info that sit with a brand colour: fixed,
 * recognisable hues, with chroma moved toward the brand's (a muted brand gets
 * calmer status colours, a vivid one livelier ones), lighter for dark themes.
 */
export function semanticColors(
  brand: string,
  mode: 'light' | 'dark' = 'light'
): SemanticColors {
  const color = toOklch(brand);
  const chroma = Math.min(0.2, Math.max(0.11, (color.c + 0.16) / 2));
  const lightness = SEMANTIC_LIGHTNESS[mode];
  const make = (hue: number, l: number) =>
    oklchToHex({ l, c: chroma, h: hue, alpha: 1 });
  return {
    success: make(SEMANTIC_HUES.success, lightness.success),
    warning: make(SEMANTIC_HUES.warning, lightness.warning),
    danger: make(SEMANTIC_HUES.danger, lightness.danger),
    info: make(SEMANTIC_HUES.info, lightness.info),
  };
}

/**
 * A neutral grey carrying the brand's hue: chroma `amount` × the brand's,
 * capped so it still reads as grey.
 */
export function tintedNeutral(
  brand: string,
  amount = 0.12,
  lightness = 0.55
): ColorHex {
  const color = toOklch(brand);
  return oklchToHex({
    l: lightness,
    c: Math.min(0.02, color.c * amount),
    h: color.h,
    alpha: 1,
  });
}
