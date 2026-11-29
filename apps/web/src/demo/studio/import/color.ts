import Color from 'colorjs.io';
import type { ColorHex } from '../engine/types';

/** A CSS colour reduced to what the importer compares. */
export type ParsedColor = {
  /** `#rrggbb`, mapped into the sRGB gamut, alpha dropped. */
  hex: ColorHex;
  alpha: number;
  /** OKLCH lightness 0…1, chroma, hue in degrees (0 for greys). */
  l: number;
  c: number;
  h: number;
  /** OKLab coordinates, for perceptual distances. */
  lab: readonly [number, number, number];
};

// Hex, the functional notations (one level of nested parens for calc()),
// and the two named colours brand CSS actually relies on.
const COLOR_LITERAL =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\((?:[^()]|\([^()]*\))*\)|\b(?:white|black)\b/gi;

const PARSE_CACHE = new Map<string, ParsedColor | null>();

function channelToHex(value: number | null): string {
  const clamped = Math.min(1, Math.max(0, value ?? 0));
  return Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0');
}

/** `#rrggbb` of any colorjs.io colour, gamut-mapped into sRGB. */
export function toHex(color: Color): ColorHex {
  const srgb = color.to('srgb').toGamut({ space: 'srgb' });
  const [r, g, b] = srgb.coords;
  return `#${channelToHex(r)}${channelToHex(g)}${channelToHex(b)}`;
}

function describe(color: Color): ParsedColor {
  const oklch = color.to('oklch').coords;
  const oklab = color.to('oklab').coords;
  const chroma = oklch[1] ?? 0;
  const hue = oklch[2];
  return {
    hex: toHex(color),
    alpha: color.alpha ?? 1,
    l: oklch[0] ?? 0,
    c: chroma,
    h: chroma < 0.0001 || hue === null || Number.isNaN(hue) ? 0 : hue,
    lab: [oklab[0] ?? 0, oklab[1] ?? 0, oklab[2] ?? 0],
  };
}

/** Parses one CSS colour; `undefined` for keywords and syntax colorjs.io lacks (color-mix). */
export function parseColor(text: string): ParsedColor | undefined {
  const key = text.trim().toLowerCase();
  const cached = PARSE_CACHE.get(key);
  if (cached !== undefined) return cached ?? undefined;

  let parsed: ParsedColor | null = null;
  if (key && key !== 'transparent' && !key.includes('var(')) {
    try {
      parsed = describe(new Color(key));
    } catch {
      parsed = null;
    }
  }
  PARSE_CACHE.set(key, parsed);
  return parsed ?? undefined;
}

/** The colour literals inside a CSS value (gradients and shadows hold several). */
export function findColorLiterals(value: string): string[] {
  return value.match(COLOR_LITERAL) ?? [];
}

/**
 * Greys and near-greys. Deep inks (navy-black body text) and tinted page
 * washes count as neutral too: they carry a hue but never read as a brand
 * colour on their own.
 */
export function isNeutral(color: ParsedColor): boolean {
  if (color.c < 0.03) return true;
  if (color.l < 0.3 && color.c < 0.06) return true;
  if (color.l > 0.94 && color.c < 0.045) return true;
  return false;
}

/** Perceptual distance (ΔE in OKLab); about 0.02 is a just-noticeable difference. */
export function colorDistance(a: ParsedColor, b: ParsedColor): number {
  const dl = a.lab[0] - b.lab[0];
  const da = a.lab[1] - b.lab[1];
  const db = a.lab[2] - b.lab[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

/** Smallest angle between two hues, 0…180. */
export function hueDistance(a: number, b: number): number {
  const delta = Math.abs(a - b) % 360;
  return delta > 180 ? 360 - delta : delta;
}
