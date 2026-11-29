import type { BrandColors, ColorHex } from '../engine/types';
import {
  colorDistance,
  hueDistance,
  isNeutral,
  type ParsedColor,
  parseColor,
} from './color';
import type { ColorUsage, SemanticRole, StyleFacts } from './styles';

export type SwatchRole =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'neutral'
  | 'background'
  | 'text'
  | SemanticRole;

/** One colour the site uses, merged with its near-duplicates. */
export type Swatch = {
  hex: ColorHex;
  /** Share of all colour weight on the page, 0…1. */
  share: number;
  neutral: boolean;
  role?: SwatchRole;
  variables: string[];
};

/** Brand signals outside the CSS: theme-color, mask icon, manifest, logo paint. */
export type PaletteSignals = {
  themeColors: readonly ColorHex[];
  logoColors: readonly ParsedColor[];
};

export type Palette = {
  colors: BrandColors;
  background: ColorHex;
  text: ColorHex;
  darkBackground?: ColorHex;
  darkText?: ColorHex;
  swatches: Swatch[];
  /** What decided the primary colour. */
  primarySource: 'logo' | 'theme-color' | 'css' | 'neutral';
};

type Cluster = {
  color: ParsedColor;
  weight: number;
  neutral: boolean;
  brandVariable: boolean;
  semantic?: ColorUsage['semantic'];
  variables: string[];
  roles: ColorUsage['roles'];
};

// Below this OKLab distance two colours are one brand colour (hover shades,
// rounding differences between stylesheets).
const MERGE_DISTANCE = 0.045;

// Chromatic colours need this share of all weight before a near-grey stops
// being the brand colour ("ignore greys unless they dominate").
const CHROMATIC_MINIMUM_SHARE = 0.04;

function cluster(usages: readonly ColorUsage[]): Cluster[] {
  const clusters: Cluster[] = [];
  for (const usage of usages) {
    if (usage.weight <= 0) continue;

    const neutral = isNeutral(usage.color);
    const target = clusters.find(
      (candidate) =>
        candidate.neutral === neutral &&
        colorDistance(candidate.color, usage.color) < MERGE_DISTANCE
    );
    if (!target) {
      clusters.push({
        color: usage.color,
        weight: usage.weight,
        neutral,
        brandVariable: usage.brandVariable,
        semantic: usage.semantic,
        variables: [...usage.variables],
        roles: { ...usage.roles },
      });
      continue;
    }

    target.weight += usage.weight;
    target.brandVariable ||= usage.brandVariable;
    target.semantic ??= usage.semantic;
    target.variables.push(
      ...usage.variables.filter((name) => !target.variables.includes(name))
    );
    for (const role of Object.keys(
      target.roles
    ) as (keyof ColorUsage['roles'])[]) {
      target.roles[role] += usage.roles[role];
    }
  }
  return clusters.sort((a, b) => b.weight - a.weight);
}

function near(
  color: ParsedColor,
  others: readonly ParsedColor[],
  distance: number
): boolean {
  return others.some((other) => colorDistance(color, other) < distance);
}

/**
 * Distinct enough from the colours already picked to be another brand colour:
 * a different hue, or the same hue clearly lighter or darker (navy and
 * periwinkle are two brand colours, two navy shades are one).
 */
function isDistinct(
  color: ParsedColor,
  picked: readonly ParsedColor[]
): boolean {
  return picked.every(
    (other) =>
      hueDistance(color.h, other.h) >= 25 || colorDistance(color, other) >= 0.15
  );
}

type Scored = {
  cluster: Cluster;
  score: number;
  fromLogo: boolean;
  fromTheme: boolean;
};

function scoreChromatic(
  clusters: readonly Cluster[],
  signals: PaletteSignals
): Scored[] {
  const themeColors = signals.themeColors
    .map((hex) => parseColor(hex))
    .filter((color): color is ParsedColor => Boolean(color));

  return clusters
    .filter((entry) => !entry.neutral && !entry.semantic?.strong)
    .map((entry) => {
      const fromLogo = near(entry.color, signals.logoColors, 0.08);
      const fromTheme = near(entry.color, themeColors, 0.06);
      // Saturated colours read as brand colours; muted ones as decoration.
      const chroma = 0.6 + (Math.min(entry.color.c, 0.25) / 0.25) * 0.8;
      const score =
        entry.weight *
        chroma *
        (entry.brandVariable ? 2 : 1) *
        (fromLogo ? 2.5 : 1) *
        (fromTheme ? 2.5 : 1) *
        (entry.semantic ? 0.5 : 1);
      return { cluster: entry, score, fromLogo, fromTheme };
    })
    .sort((a, b) => b.score - a.score);
}

/** A logo or theme-color that is itself chromatic but never used in the CSS. */
function signalOnlyPrimary(
  signals: PaletteSignals
): { color: ParsedColor; source: Palette['primarySource'] } | undefined {
  const logo = signals.logoColors.find((color) => !isNeutral(color));
  if (logo) return { color: logo, source: 'logo' };

  for (const hex of signals.themeColors) {
    const color = parseColor(hex);
    if (color && !isNeutral(color)) return { color, source: 'theme-color' };
  }
  return undefined;
}

function pickSurface(
  clusters: readonly Cluster[],
  preferred: ColorHex | undefined,
  role: 'background' | 'text',
  light: boolean
): ColorHex | undefined {
  if (preferred) return preferred;

  const candidate = clusters
    .filter(
      (entry) =>
        entry.neutral && (light ? entry.color.l > 0.85 : entry.color.l < 0.4)
    )
    .sort((a, b) => b.roles[role] - a.roles[role])[0];
  return candidate && candidate.roles[role] > 0
    ? candidate.color.hex
    : undefined;
}

function semanticColors(
  clusters: readonly Cluster[]
): Partial<Record<SemanticRole, ColorHex>> {
  const found: Partial<Record<SemanticRole, ColorHex>> = {};
  // Role names (`--success`) first, hue names (`--green`) only fill gaps.
  for (const strong of [true, false]) {
    for (const entry of clusters) {
      const semantic = entry.semantic;
      if (!semantic || semantic.strong !== strong || found[semantic.role])
        continue;
      found[semantic.role] = entry.color.hex;
    }
  }
  return found;
}

/**
 * The primary: the best-scored saturated colour when the site has real
 * colour, else a chromatic logo or theme-color, else (a monochrome brand)
 * its darkest heavy neutral.
 */
function choosePrimary(
  clusters: readonly Cluster[],
  scored: readonly Scored[],
  chromaticShare: number,
  signals: PaletteSignals,
  text: ColorHex
): { color: ParsedColor | undefined; source: Palette['primarySource'] } {
  const [best] = scored;
  if (best && chromaticShare >= CHROMATIC_MINIMUM_SHARE) {
    let source: Palette['primarySource'] = 'css';
    if (best.fromLogo) source = 'logo';
    else if (best.fromTheme) source = 'theme-color';
    return { color: best.cluster.color, source };
  }

  const signalPrimary = signalOnlyPrimary(signals);
  if (signalPrimary)
    return { color: signalPrimary.color, source: signalPrimary.source };

  const darkNeutral = clusters.find(
    (entry) => entry.neutral && entry.color.l < 0.4
  )?.color;
  return { color: darkNeutral ?? parseColor(text), source: 'neutral' };
}

/**
 * Chooses brand colours from the tally: the primary is the heaviest
 * saturated colour, boosted when the logo, the theme-color or a
 * `--primary`-style variable agrees; greys only win when the site has no
 * real colour.
 */
export function choosePalette(
  styles: StyleFacts,
  signals: PaletteSignals
): Palette {
  const clusters = cluster(styles.colors);
  const total = clusters.reduce((sum, entry) => sum + entry.weight, 0) || 1;
  const chromaticShare =
    clusters
      .filter((entry) => !entry.neutral)
      .reduce((sum, entry) => sum + entry.weight, 0) / total;

  const background =
    pickSurface(clusters, styles.surfaces.background, 'background', true) ??
    '#ffffff';
  const text =
    pickSurface(clusters, styles.surfaces.text, 'text', false) ?? '#111111';

  const scored = scoreChromatic(clusters, signals);
  const { color: primary, source: primarySource } = choosePrimary(
    clusters,
    scored,
    chromaticShare,
    signals,
    text
  );
  const picked: ParsedColor[] = primary ? [primary] : [];

  // A second or third brand colour needs a real presence next to the
  // primary; a status dot or one illustration is not part of the palette.
  const minimumScore = (scored[0]?.score ?? 0) * 0.1;
  const others = scored.filter(
    (entry) => entry.cluster.color !== primary && entry.score >= minimumScore
  );
  const secondary = others.find((entry) =>
    isDistinct(entry.cluster.color, picked)
  )?.cluster.color;
  if (secondary) picked.push(secondary);
  const accent = others.find(
    (entry) =>
      entry.cluster.color !== secondary &&
      isDistinct(entry.cluster.color, picked)
  )?.cluster.color;

  const neutral = clusters.find(
    (entry) => entry.neutral && entry.color.l < 0.5 && entry.roles.text > 0
  )?.color;
  const semantics = semanticColors(clusters);

  const roleOf = (entry: Cluster): SwatchRole | undefined => {
    const hex = entry.color.hex;
    if (hex === primary?.hex) return 'primary';
    if (hex === secondary?.hex) return 'secondary';
    if (hex === accent?.hex) return 'accent';
    if (hex === background) return 'background';
    if (hex === text) return 'text';
    if (hex === neutral?.hex) return 'neutral';
    const semantic = (
      Object.entries(semantics) as [SemanticRole, ColorHex][]
    ).find(([, value]) => value === hex);
    return semantic?.[0];
  };

  return {
    colors: {
      primary: primary?.hex ?? '#111111',
      secondary: secondary?.hex,
      accent: accent?.hex,
      neutral: neutral?.hex,
      success: semantics.success,
      warning: semantics.warning,
      danger: semantics.danger,
      info: semantics.info,
    },
    background,
    text,
    darkBackground: styles.surfaces.darkBackground,
    darkText: styles.surfaces.darkText,
    swatches: clusters.slice(0, 16).map((entry) => ({
      hex: entry.color.hex,
      share: entry.weight / total,
      neutral: entry.neutral,
      role: roleOf(entry),
      variables: entry.variables.slice(0, 4),
    })),
    primarySource,
  };
}
