// Logo files in the browser: decode, find their colors, and make the
// variants a brand needs (square icon, one-color silhouettes, app icons).
// Canvas only; nothing leaves the page.
import { ResultAsync } from 'neverthrow';
import { formatHex, toOklch } from '../../engine/color';
import type { ColorHex } from '../../engine/types';

export type LoadedLogo = {
  /** What the kit stores: sanitized SVG markup, or a data: URL. */
  svg?: string;
  dataUrl: string;
  width: number;
  height: number;
};

async function decoded(image: HTMLImageElement): Promise<HTMLImageElement> {
  await image.decode();
  return image;
}

/** Decodes an image URL (data: or blob:) into an element the canvas can draw. */
export function decodeImage(
  src: string
): ResultAsync<HTMLImageElement, 'decode'> {
  const image = new Image();
  image.src = src;
  return ResultAsync.fromPromise(decoded(image), () => 'decode' as const);
}

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = Math.max(1, Math.round(width));
  element.height = Math.max(1, Math.round(height));
  const context = element.getContext('2d');
  if (!context) throw new Error('[branding] no 2D canvas');
  return { element, context };
}

type Rgb = [number, number, number];

function distance(a: Rgb, b: Rgb): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

/**
 * The image's main colors by area, k-means over its opaque pixels (sampled
 * at 64 px). Near-duplicates merge; pure white and black backgrounds are
 * kept, since some logos are exactly that.
 */
export function extractPalette(image: HTMLImageElement, count = 5): ColorHex[] {
  const size = 64;
  const scale =
    size / Math.max(image.naturalWidth || 1, image.naturalHeight || 1);
  const { context } = canvas(
    (image.naturalWidth || size) * scale,
    (image.naturalHeight || size) * scale
  );
  context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
  const { data } = context.getImageData(
    0,
    0,
    context.canvas.width,
    context.canvas.height
  );

  const pixels: Rgb[] = [];
  for (let index = 0; index < data.length; index += 4) {
    if ((data[index + 3] ?? 0) < 128) continue;
    pixels.push([data[index] ?? 0, data[index + 1] ?? 0, data[index + 2] ?? 0]);
  }
  if (pixels.length === 0) return [];

  // Seed with pixels spread through the list, then a few Lloyd rounds.
  const k = Math.min(count, pixels.length);
  let centers: Rgb[] = Array.from(
    { length: k },
    (_, index) => pixels[Math.floor((index * pixels.length) / k)] ?? [0, 0, 0]
  );
  let sizes = new Array<number>(k).fill(0);
  for (let round = 0; round < 8; round += 1) {
    const sums = centers.map(() => [0, 0, 0] as Rgb);
    sizes = new Array<number>(k).fill(0);
    for (const pixel of pixels) {
      let best = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      centers.forEach((center, index) => {
        const value = distance(pixel, center);
        if (value < bestDistance) {
          bestDistance = value;
          best = index;
        }
      });
      const sum = sums[best];
      if (!sum) continue;
      sum[0] += pixel[0];
      sum[1] += pixel[1];
      sum[2] += pixel[2];
      sizes[best] = (sizes[best] ?? 0) + 1;
    }
    centers = sums.map((sum, index) => {
      const size = sizes[index] ?? 0;
      return size > 0
        ? [sum[0] / size, sum[1] / size, sum[2] / size]
        : (centers[index] ?? [0, 0, 0]);
    });
  }

  const ranked = centers
    .map((center, index) => ({ center, size: sizes[index] ?? 0 }))
    .filter((entry) => entry.size > 0)
    .sort((a, b) => b.size - a.size);

  const colors: ColorHex[] = [];
  for (const { center } of ranked) {
    const hex = formatHex({
      r: center[0] / 255,
      g: center[1] / 255,
      b: center[2] / 255,
      alpha: 1,
    });
    const close = colors.some((existing) => {
      const a = toOklch(existing);
      const b = toOklch(hex);
      return Math.abs(a.l - b.l) < 0.04 && Math.abs(a.c - b.c) < 0.03;
    });
    if (!close) colors.push(hex);
  }
  return colors;
}

/** The colored brand colors first: the most chromatic swatch leads. */
export function brandColorsOf(colors: readonly ColorHex[]): ColorHex[] {
  return [...colors].sort((a, b) => toOklch(b).c - toOklch(a).c);
}

/** A square PNG of the image, centered with `padding` (0…0.4) around it. */
export function squareIcon(
  image: HTMLImageElement,
  size: number,
  options: { padding?: number; background?: string; filter?: string } = {}
): string {
  const { element, context } = canvas(size, size);
  if (options.background) {
    context.fillStyle = options.background;
    context.beginPath();
    context.roundRect(0, 0, size, size, size * 0.22);
    context.fill();
  }
  const inner = size * (1 - 2 * (options.padding ?? 0.1));
  const ratio = (image.naturalWidth || 1) / (image.naturalHeight || 1);
  const width = ratio >= 1 ? inner : inner * ratio;
  const height = ratio >= 1 ? inner / ratio : inner;
  if (options.filter) context.filter = options.filter;
  context.drawImage(
    image,
    (size - width) / 2,
    (size - height) / 2,
    width,
    height
  );
  return element.toDataURL('image/png');
}

/** The image in one color (black, or white for dark backgrounds), same size. */
export function silhouette(
  image: HTMLImageElement,
  color: 'black' | 'white'
): string {
  const width = image.naturalWidth || 256;
  const height = image.naturalHeight || 256;
  const { element, context } = canvas(width, height);
  context.drawImage(image, 0, 0, width, height);
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = color === 'black' ? '#000000' : '#ffffff';
  context.fillRect(0, 0, width, height);
  return element.toDataURL('image/png');
}

/** An SVG drawn in `currentColor` everywhere it paints, for mono logos. */
export function monoSvg(svg: string): string {
  return svg
    .replace(/(fill|stroke)="(?!none)[^"]*"/g, '$1="currentColor"')
    .replace(/(fill|stroke)\s*:\s*(?!none)[^;"]+/g, '$1:currentColor');
}

/** The bytes behind a canvas data: URL. */
export function pngBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}
