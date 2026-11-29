import { composite, formatHex, rgbaOf } from './color';
import {
  type ContrastUsage,
  checkContrast,
  contrastLevel,
  fixContrast,
  USAGE_TARGETS,
} from './contrast';
import type { ColorHex, ContrastResult, ThemeColors } from './types';

type Token = keyof ThemeColors;

/** One foreground/background pairing the app actually paints. */
export type ContrastPair = {
  /** Stable id, e.g. `text-on-surface`; the studio names it with `t()`. */
  id: string;
  foreground: Token;
  background: Token;
  /** A translucent background is painted over this token first. */
  over?: Token;
  usage: ContrastUsage;
};

function pair(
  foreground: Token,
  background: Token,
  usage: ContrastUsage,
  over?: Token
): ContrastPair {
  return {
    id: `${foreground}-on-${background}`,
    foreground,
    background,
    usage,
    over,
  };
}

/**
 * Every pairing the matrix checks: body and muted text, links, button labels
 * on primary and accent, inverted text, text on a selected row (selection
 * over the panel), and the UI colours (buttons, focus ring, status) against
 * the page, panel and menu surfaces. Borders are informational.
 */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  pair('text', 'background', 'text'),
  pair('text', 'surface', 'text'),
  pair('text', 'surfaceRaised', 'text'),
  pair('textMuted', 'background', 'text'),
  pair('textMuted', 'surface', 'text'),
  pair('textMuted', 'surfaceRaised', 'text'),
  pair('link', 'background', 'text'),
  pair('link', 'surface', 'text'),
  pair('link', 'surfaceRaised', 'text'),
  pair('onPrimary', 'primary', 'text'),
  pair('onAccent', 'accent', 'text'),
  pair('textInverse', 'text', 'text'),
  pair('text', 'selection', 'text', 'surface'),
  pair('primary', 'background', 'ui'),
  pair('primary', 'surface', 'ui'),
  pair('accent', 'background', 'ui'),
  pair('accent', 'surface', 'ui'),
  pair('focus', 'background', 'ui'),
  pair('focus', 'surface', 'ui'),
  pair('success', 'background', 'ui'),
  pair('warning', 'background', 'ui'),
  pair('danger', 'background', 'ui'),
  pair('danger', 'surfaceRaised', 'ui'),
  pair('border', 'background', 'decorative'),
];

export type ContrastEntry = ContrastPair & {
  foregroundColor: ColorHex;
  /** The background as painted (a translucent one composited over `over`). */
  backgroundColor: ColorHex;
  result: ContrastResult;
  level: 'aaa' | 'aa' | 'fail';
};

function paintedBackground(theme: ThemeColors, entry: ContrastPair): ColorHex {
  const background = theme[entry.background];
  if (!entry.over) return background;
  return formatHex(composite(rgbaOf(background), rgbaOf(theme[entry.over])));
}

/** The matrix for one appearance. */
export function contrastMatrix(
  theme: ThemeColors,
  pairs: readonly ContrastPair[] = CONTRAST_PAIRS
): ContrastEntry[] {
  return pairs.map((entry) => {
    const backgroundColor = paintedBackground(theme, entry);
    const result = checkContrast(theme[entry.foreground], backgroundColor);
    return {
      ...entry,
      foregroundColor: theme[entry.foreground],
      backgroundColor,
      result,
      level: contrastLevel(result, entry.usage),
    };
  });
}

/**
 * `theme` with `token` moved (OKLCH lightness, hue kept) until it passes AA
 * against every background it is paired with, so fixing one pair never
 * breaks another pair of the same colour.
 */
export function fixToken(
  theme: ThemeColors,
  token: Token,
  pairs: readonly ContrastPair[] = CONTRAST_PAIRS
): ThemeColors {
  const uses = pairs.filter(
    (entry) => entry.foreground === token && entry.usage !== 'decorative'
  );
  if (uses.length === 0) return theme;
  const target = Math.max(
    ...uses.map((entry) => USAGE_TARGETS[entry.usage].aa)
  );
  const backgrounds = uses.map((entry) => paintedBackground(theme, entry));
  const fixed = fixContrast(theme[token], backgrounds, { ratio: target });
  return fixed.changed ? { ...theme, [token]: fixed.color } : theme;
}

/** One-click fix for a failing pair: moves its foreground (see `fixToken`). */
export function fixPair(theme: ThemeColors, pairId: string): ThemeColors {
  const entry = CONTRAST_PAIRS.find((candidate) => candidate.id === pairId);
  return entry ? fixToken(theme, entry.foreground) : theme;
}

/** Fixes every failing pair; surfaces stay as they are. */
export function fixAllPairs(theme: ThemeColors): ThemeColors {
  const failing = new Set(
    contrastMatrix(theme)
      .filter((entry) => entry.level === 'fail' && entry.usage !== 'decorative')
      .map((entry) => entry.foreground)
  );
  let next = theme;
  for (const token of failing) next = fixToken(next, token);
  return next;
}
