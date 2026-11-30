import {
  formatHex,
  type Oklch,
  oklchToHex,
  rgbaOf,
  toOklch,
  withAlpha,
} from './color';
import { contrastRatio, fixContrast, WCAG } from './contrast';
import { semanticColors, tintedNeutral } from './palette';
import type {
  BrandColors,
  BrandKit,
  BrandScales,
  ColorHex,
  ColorScale,
  ScaleStep,
  ThemeColors,
  ThemeMode,
} from './types';

export const SCALE_STEPS: readonly ScaleStep[] = [
  '50',
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
  '950',
];

// OKLCH lightness per step, after Tailwind v4's palettes: chromatic scales
// stop at 0.28 so 950 still shows its hue, neutral ones reach the dark
// surfaces dark themes need.
const CHROMATIC_LIGHTNESS = [
  0.971, 0.936, 0.885, 0.808, 0.708, 0.623, 0.546, 0.488, 0.424, 0.379, 0.282,
] as const;
const NEUTRAL_LIGHTNESS = [
  0.985, 0.967, 0.922, 0.87, 0.708, 0.556, 0.439, 0.371, 0.269, 0.205, 0.145,
] as const;

// Chroma per step relative to the scale's peak: tints and shades fade.
const CHROMATIC_CHROMA = [
  0.08, 0.18, 0.34, 0.56, 0.82, 0.97, 1, 0.94, 0.8, 0.66, 0.5,
] as const;
const NEUTRAL_CHROMA = [
  0.5, 0.6, 0.75, 0.9, 1, 1, 1, 1, 0.95, 0.9, 0.85,
] as const;

const MAX_PEAK_CHROMA = 0.32;

/**
 * An 11-step OKLCH scale (50 lightest … 950 darkest) around `base`. The base
 * itself sits unchanged at the step nearest its lightness, so the brand colour
 * is always one of the steps; every other step has a fixed lightness, which
 * keeps the scale strictly monotonic.
 */
export function deriveScale(
  base: string,
  kind: 'chromatic' | 'neutral' = 'chromatic'
): ColorScale {
  const color = toOklch(base);
  const lightness =
    kind === 'neutral' ? NEUTRAL_LIGHTNESS : CHROMATIC_LIGHTNESS;
  const chromaCurve = kind === 'neutral' ? NEUTRAL_CHROMA : CHROMATIC_CHROMA;

  let anchor = 0;
  for (let index = 1; index < lightness.length; index++) {
    const distance = Math.abs(lightness[index] - color.l);
    if (distance < Math.abs(lightness[anchor] - color.l)) anchor = index;
  }
  const peak = Math.min(MAX_PEAK_CHROMA, color.c / chromaCurve[anchor]);

  const scale: Partial<ColorScale> = {};
  SCALE_STEPS.forEach((step, index) => {
    scale[step] =
      index === anchor
        ? formatHex({ ...rgbaOf(base), alpha: 1 })
        : oklchToHex({
            l: lightness[index],
            c: peak * chromaCurve[index],
            h: color.h,
            alpha: 1,
          });
  });
  return scale as ColorScale;
}

/** The kit's neutral, or a grey tinted with the primary hue. */
export function neutralBase(colors: BrandColors): ColorHex {
  return colors.neutral ?? tintedNeutral(colors.primary);
}

export function deriveScales(colors: BrandColors): BrandScales {
  return {
    primary: colors.scales?.primary ?? deriveScale(colors.primary),
    neutral:
      colors.scales?.neutral ?? deriveScale(neutralBase(colors), 'neutral'),
    ...(colors.secondary && {
      secondary: colors.scales?.secondary ?? deriveScale(colors.secondary),
    }),
    ...(colors.accent && {
      accent: colors.scales?.accent ?? deriveScale(colors.accent),
    }),
  };
}

export type BrandColorRole = 'primary' | 'secondary' | 'accent';

export type DeriveOptions = {
  /** `high` lifts muted text and links to AAA (7:1) and UI colours to 4.5:1. */
  contrast?: 'standard' | 'high';
  /** How much of the neutral's hue the surfaces carry, 0 (grey) … 1. Default 0.6. */
  surfaceTint?: number;
  /**
   * Which brand colour leads a mode (buttons, links, focus). `auto` (default)
   * keeps the primary unless it needs a large lightness change there and
   * another brand colour fits as it is (a navy primary, a sky accent in dark).
   */
  lead?: Partial<Record<ThemeMode, BrandColorRole | 'auto'>>;
};

type Targets = { text: number; mutedText: number; ui: number };

function targetsFor(options: DeriveOptions): Targets {
  return options.contrast === 'high'
    ? { text: 12, mutedText: WCAG.aaaNormal, ui: WCAG.aaNormal }
    : { text: WCAG.aaaNormal, mutedText: WCAG.aaNormal, ui: WCAG.uiComponent };
}

// Above this lightness change the primary no longer reads as itself.
const LEAD_SHIFT_LIMIT = 0.12;

function leadColor(
  colors: BrandColors,
  surfaces: readonly string[],
  ui: number,
  choice: BrandColorRole | 'auto'
): ColorHex {
  const fixFor = (color: string) => {
    const fixed = fixContrast(color, surfaces, { ratio: ui });
    return {
      color: fixed.color,
      shift: Math.abs(toOklch(fixed.color).l - toOklch(color).l),
    };
  };

  if (choice !== 'auto') {
    return fixFor(colors[choice] ?? colors.primary).color;
  }

  const primary = fixFor(colors.primary);
  if (primary.shift <= LEAD_SHIFT_LIMIT) return primary.color;

  const others = [colors.accent, colors.secondary]
    .filter((color): color is ColorHex => color !== undefined)
    .map(fixFor)
    .filter((candidate) => candidate.shift < primary.shift)
    .sort((a, b) => a.shift - b.shift);
  return (others[0] ?? primary).color;
}

/** Black or white ink for a fill: white while it reaches 4.5:1, else the darker ink. */
function inkOn(fill: string, darkInk: string): ColorHex {
  if (contrastRatio('#ffffff', fill) >= WCAG.aaNormal) return '#ffffff';
  return contrastRatio(darkInk, fill) >= contrastRatio('#000000', fill)
    ? formatHex(rgbaOf(darkInk))
    : '#000000';
}

function neutralTint(colors: BrandColors, options: DeriveOptions): Oklch {
  const neutral = toOklch(neutralBase(colors));
  const tint = Math.min(1, Math.max(0, options.surfaceTint ?? 0.6));
  return { ...neutral, c: Math.min(0.03, neutral.c) * tint };
}

/**
 * The concrete UI colours of one appearance. Every text colour meets WCAG AA
 * (body text AAA) against every surface, and primary, accent, focus and the
 * status colours meet 3:1 (WCAG 1.4.11); `contrast: 'high'` raises both.
 */
export function deriveThemeColors(
  colors: BrandColors,
  mode: ThemeMode,
  options: DeriveOptions = {}
): ThemeColors {
  const targets = targetsFor(options);
  const tint = neutralTint(colors, options);
  const at = (l: number, chroma: number): ColorHex =>
    oklchToHex({ l, c: chroma, h: tint.h, alpha: 1 });
  const light = mode === 'light';

  const background = light ? at(0.972, tint.c * 0.55) : at(0.165, tint.c * 0.9);
  const surface = light ? at(0.988, tint.c * 0.3) : at(0.195, tint.c * 0.9);
  const surfaceRaised = light ? at(1, 0) : at(0.235, tint.c * 0.8);
  const border = light ? at(0.905, tint.c * 0.9) : at(0.32, tint.c * 0.8);
  const surfaces = [background, surface, surfaceRaised];

  const text = fixContrast(
    light ? at(0.2, Math.min(0.03, tint.c * 1.6)) : at(0.965, tint.c * 0.4),
    surfaces,
    { ratio: targets.text }
  ).color;
  const textMuted = fixContrast(
    light ? at(0.47, tint.c * 1.3) : at(0.75, tint.c * 0.6),
    surfaces,
    { ratio: targets.mutedText }
  ).color;

  const primary = leadColor(
    colors,
    surfaces,
    targets.ui,
    options.lead?.[mode] ?? 'auto'
  );
  const accentSource = colors.accent ?? colors.secondary ?? primary;
  const accent = fixContrast(accentSource, surfaces, {
    ratio: targets.ui,
  }).color;
  const link = fixContrast(primary, surfaces, {
    ratio: targets.mutedText,
  }).color;
  const focus = fixContrast(primary, surfaces, { ratio: targets.ui }).color;

  const status = semanticColors(colors.primary, mode);
  const statusColor = (value: string | undefined, fallback: string) =>
    fixContrast(value ?? fallback, surfaces, { ratio: targets.ui }).color;

  return {
    background,
    surface,
    surfaceRaised,
    border,
    text,
    textMuted,
    textInverse: light ? surfaceRaised : background,
    primary,
    onPrimary: inkOn(primary, light ? text : background),
    accent,
    onAccent: inkOn(accent, light ? text : background),
    link,
    focus,
    selection: withAlpha(primary, light ? 0.14 : 0.24),
    success: statusColor(colors.success, status.success),
    warning: statusColor(colors.warning, status.warning),
    danger: statusColor(colors.danger, status.danger),
  };
}

export function deriveThemes(
  colors: BrandColors,
  options: DeriveOptions = {}
): BrandKit['themes'] {
  return {
    light: deriveThemeColors(colors, 'light', options),
    dark: deriveThemeColors(colors, 'dark', options),
  };
}

/** `kit` with its scales and both themes derived again from its brand colours. */
export function rederiveKit(
  kit: BrandKit,
  options: DeriveOptions = {}
): BrandKit {
  const colors: BrandColors = { ...kit.colors, scales: undefined };
  return {
    ...kit,
    colors: { ...colors, scales: deriveScales(colors) },
    themes: deriveThemes(colors, options),
  };
}

/** A kit as importers and generators produce it: themes may still be missing. */
export type BrandKitDraft = Omit<BrandKit, 'themes'> & {
  themes?: BrandKit['themes'];
};

/** Fills in what the engine derives: the scales and, when absent, both themes. */
export function completeKit(
  draft: BrandKitDraft,
  options: DeriveOptions = {}
): BrandKit {
  const colors: BrandColors = {
    ...draft.colors,
    scales: deriveScales(draft.colors),
  };
  return {
    ...draft,
    colors,
    themes: draft.themes ?? deriveThemes(draft.colors, options),
  };
}
