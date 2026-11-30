import {
  composite,
  formatHex,
  type Oklch,
  oklchToRgba,
  type Rgba,
  rgbaOf,
  rgbaToOklch,
  WHITE,
} from './color';
import type { ColorHex, ContrastResult } from './types';

/** WCAG 2.2 success criterion thresholds (1.4.3, 1.4.6, 1.4.11). */
export const WCAG = {
  aaNormal: 4.5,
  aaLarge: 3,
  aaaNormal: 7,
  aaaLarge: 4.5,
  uiComponent: 3,
} as const;

/** How a colour pair is used, which decides the threshold it must meet. */
export type ContrastUsage = 'text' | 'large-text' | 'ui' | 'decorative';

/** The WCAG ratio a pair of this usage needs for AA (and for AAA where defined). */
export const USAGE_TARGETS: Readonly<
  Record<ContrastUsage, { aa: number; aaa: number }>
> = {
  text: { aa: WCAG.aaNormal, aaa: WCAG.aaaNormal },
  'large-text': { aa: WCAG.aaLarge, aaa: WCAG.aaaLarge },
  ui: { aa: WCAG.uiComponent, aaa: WCAG.uiComponent },
  decorative: { aa: 1, aaa: 1 },
};

/** WCAG 2.2 relative luminance of an opaque sRGB colour. */
export function relativeLuminance(color: Rgba): number {
  const linear = (channel: number) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  return (
    0.2126 * linear(color.r) +
    0.7152 * linear(color.g) +
    0.0722 * linear(color.b)
  );
}

/** The opaque colours a foreground and background paint as. */
function paint(foreground: string, background: string): [Rgba, Rgba] {
  const backgroundRgba = rgbaOf(background);
  const under =
    backgroundRgba.alpha < 1
      ? composite(backgroundRgba, WHITE)
      : backgroundRgba;
  const foregroundRgba = rgbaOf(foreground);
  const over =
    foregroundRgba.alpha < 1
      ? composite(foregroundRgba, under)
      : foregroundRgba;
  return [over, under];
}

function ratioOf(foreground: Rgba, background: Rgba): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [lighter, darker] = a > b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * WCAG 2.2 contrast ratio, 1…21. A translucent foreground is painted over the
 * background first, a translucent background over white.
 */
export function contrastRatio(foreground: string, background: string): number {
  const [over, under] = paint(foreground, background);
  return ratioOf(over, under);
}

// APCA-W3 0.1.9 (SA98G constants, https://github.com/Myndex/apca-w3).
const APCA = {
  mainTRC: 2.4,
  sRco: 0.2126729,
  sGco: 0.7151522,
  sBco: 0.072175,
  normBG: 0.56,
  normTXT: 0.57,
  revTXT: 0.62,
  revBG: 0.65,
  blkThrs: 0.022,
  // biome-ignore lint/suspicious/noApproximativeNumericConstant: APCA's published clamp exponent, not √2.
  blkClmp: 1.414,
  scaleBoW: 1.14,
  scaleWoB: 1.14,
  loBoWoffset: 0.027,
  loWoBoffset: 0.027,
  deltaYmin: 0.0005,
  loClip: 0.1,
} as const;

/** APCA screen luminance: a plain 2.4 exponent per 8-bit channel, as `sRGBtoY` does. */
function apcaY(color: Rgba): number {
  const channel = (value: number) =>
    (Math.round(value * 255) / 255) ** APCA.mainTRC;
  return (
    APCA.sRco * channel(color.r) +
    APCA.sGco * channel(color.g) +
    APCA.sBco * channel(color.b)
  );
}

function softClampBlack(y: number): number {
  return y > APCA.blkThrs ? y : y + (APCA.blkThrs - y) ** APCA.blkClmp;
}

/** APCAcontrast(txtY, bgY) of APCA-W3 0.1.9, returned as Lc (×100). */
function apcaLcOf(textY: number, backgroundY: number): number {
  if (
    Number.isNaN(textY) ||
    Number.isNaN(backgroundY) ||
    Math.min(textY, backgroundY) < 0 ||
    Math.max(textY, backgroundY) > 1.1
  ) {
    return 0;
  }

  const text = softClampBlack(textY);
  const background = softClampBlack(backgroundY);
  if (Math.abs(background - text) < APCA.deltaYmin) return 0;

  // Dark text on a light background (BoW) is positive, light on dark negative.
  if (background > text) {
    const sapc =
      (background ** APCA.normBG - text ** APCA.normTXT) * APCA.scaleBoW;
    return sapc < APCA.loClip ? 0 : (sapc - APCA.loBoWoffset) * 100;
  }
  const sapc = (background ** APCA.revBG - text ** APCA.revTXT) * APCA.scaleWoB;
  return sapc > -APCA.loClip ? 0 : (sapc + APCA.loWoBoffset) * 100;
}

/** APCA-W3 0.1.9 lightness contrast Lc of `text` on `background` (signed, ≈ −108…106). */
export function apcaContrast(text: string, background: string): number {
  const [over, under] = paint(text, background);
  return apcaLcOf(apcaY(over), apcaY(under));
}

/** Both measures and the WCAG 2.2 pass flags for one pair. */
export function checkContrast(
  foreground: string,
  background: string
): ContrastResult {
  const ratio = contrastRatio(foreground, background);
  return {
    ratio,
    apcaLc: apcaContrast(foreground, background),
    aaNormal: ratio >= WCAG.aaNormal,
    aaLarge: ratio >= WCAG.aaLarge,
    aaaNormal: ratio >= WCAG.aaaNormal,
    aaaLarge: ratio >= WCAG.aaaLarge,
    uiComponent: ratio >= WCAG.uiComponent,
  };
}

/** The level a pair reaches for its usage. */
export function contrastLevel(
  result: ContrastResult,
  usage: ContrastUsage
): 'aaa' | 'aa' | 'fail' {
  const targets = USAGE_TARGETS[usage];
  if (result.ratio >= targets.aaa) return 'aaa';
  if (result.ratio >= targets.aa) return 'aa';
  return 'fail';
}

/** Ratio rounded down to two decimals, the way WCAG checkers report it (4.499 is not 4.5). */
export function formatRatio(ratio: number): string {
  return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
}

/** What `fixContrast` must reach: a WCAG ratio, an APCA |Lc|, or both. */
export type ContrastTarget = { ratio?: number; apca?: number };

export type ContrastFix = {
  color: ColorHex;
  /** The lowest ratio against the given backgrounds. */
  ratio: number;
  /** The smallest |Lc| against the given backgrounds. */
  apca: number;
  met: boolean;
  changed: boolean;
};

function weakest(
  foreground: Rgba,
  backgrounds: readonly Rgba[]
): { ratio: number; apca: number } {
  let ratio = Number.POSITIVE_INFINITY;
  let apca = Number.POSITIVE_INFINITY;
  const textY = apcaY(foreground);
  for (const background of backgrounds) {
    ratio = Math.min(ratio, ratioOf(foreground, background));
    apca = Math.min(apca, Math.abs(apcaLcOf(textY, apcaY(background))));
  }
  return { ratio, apca };
}

function meets(
  measured: { ratio: number; apca: number },
  target: ContrastTarget
): boolean {
  if (target.ratio !== undefined && measured.ratio < target.ratio) return false;
  if (target.apca !== undefined && measured.apca < target.apca) return false;
  return true;
}

/**
 * Shifts `foreground`'s OKLCH lightness, keeping its hue (and as much chroma
 * as sRGB allows), until it meets `target` against every background. Tries
 * darker and lighter and keeps whichever needs the smaller change; when
 * neither reaches the target it returns the best end (black or white side)
 * with `met: false`. A translucent foreground is solved as painted.
 */
export function fixContrast(
  foreground: string,
  backgrounds: string | readonly string[],
  target: ContrastTarget
): ContrastFix {
  const list = typeof backgrounds === 'string' ? [backgrounds] : backgrounds;
  const opaque = list.map((background) => {
    const rgba = rgbaOf(background);
    return rgba.alpha < 1 ? composite(rgba, WHITE) : rgba;
  });
  const source = rgbaOf(foreground);
  const start = rgbaToOklch(
    source.alpha < 1 && opaque[0] ? composite(source, opaque[0]) : source
  );
  const startRgba = oklchToRgba({ ...start, alpha: 1 });
  const initial = weakest(startRgba, opaque);

  if (meets(initial, target)) {
    return {
      color: formatHex(source),
      ...initial,
      met: true,
      changed: false,
    };
  }

  const at = (lightness: number): Rgba =>
    oklchToRgba({ ...start, l: lightness, alpha: 1 } satisfies Oklch);

  type Candidate = {
    lightness: number;
    color: Rgba;
    measured: ReturnType<typeof weakest>;
  };
  // Hex has 8 bits per channel: a colour exactly at the threshold can round
  // below it, so step on until the colour as written still passes.
  const settle = (lightness: number, end: 0 | 1): Candidate | undefined => {
    let current = lightness;
    for (let step = 0; step <= 60; step++) {
      const color = formatHex(at(current));
      const rgba = rgbaOf(color);
      const measured = weakest(rgba, opaque);
      if (meets(measured, target))
        return { lightness: current, color: rgba, measured };
      current =
        end === 0 ? Math.max(0, current - 0.002) : Math.min(1, current + 0.002);
    }
    return undefined;
  };

  const search = (end: 0 | 1): Candidate | undefined => {
    if (!meets(weakest(at(end), opaque), target)) return undefined;
    // The predicate flips once between the start and the end of the range.
    let failing = start.l;
    let passing: number = end;
    for (let step = 0; step < 28; step++) {
      const mid = (failing + passing) / 2;
      if (meets(weakest(at(mid), opaque), target)) passing = mid;
      else failing = mid;
    }
    return settle(passing, end);
  };

  const darker = search(0);
  const lighter = search(1);
  const best = [darker, lighter]
    .filter((candidate): candidate is Candidate => candidate !== undefined)
    .sort(
      (a, b) =>
        Math.abs(a.lightness - start.l) - Math.abs(b.lightness - start.l)
    )[0];

  if (best) {
    return {
      color: formatHex(best.color),
      ...best.measured,
      met: true,
      changed: true,
    };
  }

  // Unreachable target (e.g. 7:1 against mid grey): return the stronger end.
  const blackSide = weakest(at(0), opaque);
  const whiteSide = weakest(at(1), opaque);
  const useBlack = blackSide.ratio >= whiteSide.ratio;
  return {
    color: formatHex(at(useBlack ? 0 : 1)),
    ...(useBlack ? blackSide : whiteSide),
    met: false,
    changed: true,
  };
}

/** The candidate with the highest contrast against `background` (ties keep the earlier). */
export function bestContrast(
  candidates: readonly string[],
  background: string
): string {
  let best = candidates[0] ?? '#000000';
  let bestRatio = -1;
  for (const candidate of candidates) {
    const ratio = contrastRatio(candidate, background);
    if (ratio > bestRatio + 1e-9) {
      best = candidate;
      bestRatio = ratio;
    }
  }
  return best;
}
