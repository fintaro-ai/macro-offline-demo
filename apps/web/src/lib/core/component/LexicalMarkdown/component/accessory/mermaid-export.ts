/**
 * @file Saves a drawn diagram as a file. The picture is the `data:image/svg+xml`
 * URL the renderer produced; an SVG file is that text, and a PNG is that
 * picture drawn on a canvas. Nothing here reads the diagram into the page.
 */

/** A PNG is drawn this many times larger than the diagram's own size. */
export const MERMAID_PNG_SCALE = 2;
const MAX_PNG_SIDE = 8192;
const MAX_PNG_PIXELS = 40_000_000;

const SVG_DATA_URL = /^data:image\/svg\+xml((?:;[^,;]*)*),/i;

/** The SVG text inside a `data:image/svg+xml` URL. Throws for any other URL. */
export function svgTextFromDataUrl(url: string): string {
  const match = SVG_DATA_URL.exec(url);
  if (!match) throw new Error('Not an SVG data URL');
  const body = url.slice(match[0].length);
  if (/;base64/i.test(match[1] ?? '')) {
    const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  return decodeURIComponent(body);
}

export function svgBlobFromDataUrl(url: string): Blob {
  return new Blob([svgTextFromDataUrl(url)], { type: 'image/svg+xml' });
}

/** The diagram's own size, from its view box, else its numeric width and height. */
export function svgSize(
  svg: string
): { width: number; height: number } | undefined {
  const tag = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const box = /\bviewBox\s*=\s*"([^"]*)"/i.exec(tag)?.[1];
  const parts = box
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts?.length === 4) {
    const [, , width, height] = parts as [number, number, number, number];
    if (width > 0 && height > 0) return { width, height };
  }
  const number = (name: string) =>
    Number(
      new RegExp(`\\b${name}\\s*=\\s*"([\\d.]+)(?:px)?"`, 'i').exec(tag)?.[1]
    );
  const width = number('width');
  const height = number('height');
  return width > 0 && height > 0 ? { width, height } : undefined;
}

type DrawableImage = CanvasImageSource & {
  naturalWidth: number;
  naturalHeight: number;
};
type PngCanvas = Pick<HTMLCanvasElement, 'width' | 'height' | 'toBlob'> & {
  getContext(
    id: '2d'
  ): Pick<
    CanvasRenderingContext2D,
    'fillStyle' | 'fillRect' | 'drawImage'
  > | null;
};

export type PngDeps = {
  loadImage: (url: string) => Promise<DrawableImage>;
  createCanvas: (width: number, height: number) => PngCanvas;
};

const browserDeps: PngDeps = {
  loadImage: (url) =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('The diagram could not be drawn'));
      image.src = url;
    }),
  createCanvas: (width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  },
};

/** The diagram as a PNG on a white background, at `MERMAID_PNG_SCALE` times its size. */
export async function renderPngBlob(
  url: string,
  deps: PngDeps = browserDeps
): Promise<Blob> {
  const size = svgSize(svgTextFromDataUrl(url));
  const image = await deps.loadImage(url);
  const width = size?.width ?? image.naturalWidth;
  const height = size?.height ?? image.naturalHeight;
  if (!(width > 0 && height > 0)) throw new Error('The diagram has no size');
  const scale = Math.min(
    MERMAID_PNG_SCALE,
    MAX_PNG_SIDE / Math.max(width, height),
    Math.sqrt(MAX_PNG_PIXELS / (width * height))
  );
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = deps.createCanvas(w, h);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas available');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, w, h);
  context.drawImage(image, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('The PNG could not be made');
  return blob;
}

/** The diagram's own size from its data URL, or `undefined` when it has none. */
export function svgSizeFromDataUrl(
  url: string
): { width: number; height: number } | undefined {
  try {
    return svgSize(svgTextFromDataUrl(url));
  } catch {
    return undefined;
  }
}
