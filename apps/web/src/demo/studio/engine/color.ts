import Color from 'colorjs.io';
import type { ColorHex } from './types';

/** Gamma-encoded sRGB channels and alpha, all 0…1. */
export type Rgba = { r: number; g: number; b: number; alpha: number };

/** OKLCH: lightness 0…1, chroma ≥ 0, hue in degrees (0 for greys), alpha 0…1. */
export type Oklch = { l: number; c: number; h: number; alpha: number };

const HEX_PATTERN = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const GREY_CHROMA = 1e-4;
const GAMUT_EPSILON = 1e-6;
const PARSE_CACHE_SIZE = 512;

export function isColorHex(value: string): value is ColorHex {
  return HEX_PATTERN.test(value.trim());
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function normalizeHue(hue: number): number {
  const wrapped = hue % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

function parseHex(hex: string): Rgba {
  let digits = hex.slice(1);
  if (digits.length <= 4) {
    digits = [...digits].map((digit) => digit + digit).join('');
  }
  const channel = (index: number) =>
    Number.parseInt(digits.slice(index, index + 2), 16) / 255;
  return {
    r: channel(0),
    g: channel(2),
    b: channel(4),
    alpha: digits.length === 8 ? channel(6) : 1,
  };
}

const PARSE_CACHE = new Map<string, Rgba | null>();

/**
 * Any CSS colour colorjs.io understands (hex, rgb(), hsl(), oklch(), lab(),
 * named colours), mapped into the sRGB gamut. `null` for `var()`,
 * `color-mix()` and anything that is not a colour.
 */
export function parseColor(value: string): Rgba | null {
  const text = value.trim().toLowerCase();
  if (HEX_PATTERN.test(text)) return parseHex(text);

  const cached = PARSE_CACHE.get(text);
  if (cached !== undefined) return cached;

  let parsed: Rgba | null = null;
  if (text && !text.includes('var(')) {
    try {
      const color = new Color(text);
      const srgb = color.to('srgb');
      if (srgb.inGamut()) {
        const [r, g, b] = srgb.coords;
        parsed = {
          r: clamp01(r ?? 0),
          g: clamp01(g ?? 0),
          b: clamp01(b ?? 0),
          alpha: color.alpha ?? 1,
        };
      } else {
        const [l, c, h] = color.to('oklch').coords;
        parsed = oklchToRgba({
          l: l ?? 0,
          c: c ?? 0,
          h: h === null || Number.isNaN(h) ? 0 : h,
          alpha: color.alpha ?? 1,
        });
      }
    } catch {
      parsed = null;
    }
  }

  if (PARSE_CACHE.size >= PARSE_CACHE_SIZE) {
    const oldest = PARSE_CACHE.keys().next().value;
    if (oldest !== undefined) PARSE_CACHE.delete(oldest);
  }
  PARSE_CACHE.set(text, parsed);
  return parsed;
}

/** Like `parseColor`, for values the caller already knows are colours. */
export function rgbaOf(value: string): Rgba {
  const parsed = parseColor(value);
  if (!parsed) throw new Error(`[branding] not a colour: ${value}`);
  return parsed;
}

function channelHex(value: number): string {
  return Math.round(clamp01(value) * 255)
    .toString(16)
    .padStart(2, '0');
}

/** `#rrggbb`, or `#rrggbbaa` when the colour is translucent. */
export function formatHex(color: Rgba): ColorHex {
  const rgb = `#${channelHex(color.r)}${channelHex(color.g)}${channelHex(color.b)}`;
  const alpha = Math.round(clamp01(color.alpha) * 255);
  if (alpha >= 255) return rgb as ColorHex;
  return `${rgb}${alpha.toString(16).padStart(2, '0')}` as ColorHex;
}

/** Normalises any CSS colour to `#rrggbb(aa)`; `null` when it is not one. */
export function toHex(value: string): ColorHex | null {
  const parsed = parseColor(value);
  return parsed ? formatHex(parsed) : null;
}

// OKLab ↔ linear sRGB (Björn Ottosson's matrices, as in CSS Color 4).
// The contrast search and the scales convert at every step; colorjs.io's
// gamut mapping costs about 90 µs per call there, this about 1 µs. Parsing
// arbitrary CSS still goes through colorjs.io above.

function linearize(channel: number): number {
  const abs = Math.abs(channel);
  const linear = abs <= 0.04045 ? abs / 12.92 : ((abs + 0.055) / 1.055) ** 2.4;
  return channel < 0 ? -linear : linear;
}

function gammaEncode(channel: number): number {
  const abs = Math.abs(channel);
  const encoded =
    abs <= 0.0031308 ? abs * 12.92 : 1.055 * abs ** (1 / 2.4) - 0.055;
  return channel < 0 ? -encoded : encoded;
}

function oklabToLinearSrgb(
  lightness: number,
  a: number,
  b: number
): [number, number, number] {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function linearOf(color: Oklch, chroma: number): [number, number, number] {
  const radians = (color.h * Math.PI) / 180;
  return oklabToLinearSrgb(
    color.l,
    chroma * Math.cos(radians),
    chroma * Math.sin(radians)
  );
}

function inGamut([r, g, b]: [number, number, number]): boolean {
  return (
    r >= -GAMUT_EPSILON &&
    r <= 1 + GAMUT_EPSILON &&
    g >= -GAMUT_EPSILON &&
    g <= 1 + GAMUT_EPSILON &&
    b >= -GAMUT_EPSILON &&
    b <= 1 + GAMUT_EPSILON
  );
}

/**
 * The sRGB colour for an OKLCH value. Out-of-gamut colours keep their
 * lightness and hue and lose chroma (binary search), like CSS gamut mapping.
 */
export function oklchToRgba(color: Oklch): Rgba {
  const lightness = clamp01(color.l);
  const target = { ...color, l: lightness };
  let linear = linearOf(target, Math.max(0, color.c));

  if (!inGamut(linear)) {
    let low = 0;
    let high = Math.max(0, color.c);
    for (let step = 0; step < 24; step++) {
      const mid = (low + high) / 2;
      if (inGamut(linearOf(target, mid))) low = mid;
      else high = mid;
    }
    linear = linearOf(target, low);
  }

  return {
    r: clamp01(gammaEncode(linear[0])),
    g: clamp01(gammaEncode(linear[1])),
    b: clamp01(gammaEncode(linear[2])),
    alpha: clamp01(color.alpha),
  };
}

export function oklchToHex(color: Oklch): ColorHex {
  return formatHex(oklchToRgba(color));
}

export function rgbaToOklch(color: Rgba): Oklch {
  const r = linearize(color.r);
  const g = linearize(color.g);
  const b = linearize(color.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bAxis = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.hypot(a, bAxis);

  return {
    l: lightness,
    c: chroma < GREY_CHROMA ? 0 : chroma,
    h:
      chroma < GREY_CHROMA
        ? 0
        : normalizeHue((Math.atan2(bAxis, a) * 180) / Math.PI),
    alpha: color.alpha,
  };
}

export function toOklch(value: string): Oklch {
  return rgbaToOklch(rgbaOf(value));
}

/** Source-over compositing of a translucent colour on an opaque one, in sRGB as browsers paint it. */
export function composite(foreground: Rgba, background: Rgba): Rgba {
  const alpha = foreground.alpha;
  const under =
    background.alpha < 1 ? composite(background, WHITE) : background;
  return {
    r: foreground.r * alpha + under.r * (1 - alpha),
    g: foreground.g * alpha + under.g * (1 - alpha),
    b: foreground.b * alpha + under.b * (1 - alpha),
    alpha: 1,
  };
}

export const WHITE: Rgba = { r: 1, g: 1, b: 1, alpha: 1 };
export const BLACK: Rgba = { r: 0, g: 0, b: 0, alpha: 1 };

/** `color` with its alpha replaced, as hex. */
export function withAlpha(value: string, alpha: number): ColorHex {
  return formatHex({ ...rgbaOf(value), alpha });
}

/** Linear interpolation in OKLCH (shorter hue arc); `amount` 0 → `from`, 1 → `to`. */
export function mixOklch(from: string, to: string, amount: number): ColorHex {
  const a = toOklch(from);
  const b = toOklch(to);
  let hueA = a.h;
  let hueB = b.h;
  if (a.c === 0) hueA = hueB;
  if (b.c === 0) hueB = hueA;
  let delta = hueB - hueA;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return oklchToHex({
    l: a.l + (b.l - a.l) * amount,
    c: a.c + (b.c - a.c) * amount,
    h: normalizeHue(hueA + delta * amount),
    alpha: a.alpha + (b.alpha - a.alpha) * amount,
  });
}

/** CSS `oklch()` text for a hex colour, for tokens and exports. */
export function formatOklchCss(value: string): string {
  const { l, c, h, alpha } = toOklch(value);
  const round = (number: number, digits: number) =>
    Number(number.toFixed(digits));
  const body = `${round(l * 100, 2)}% ${round(c, 4)} ${round(h, 2)}`;
  return alpha < 1 ? `oklch(${body} / ${round(alpha, 3)})` : `oklch(${body})`;
}
