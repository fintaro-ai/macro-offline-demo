// The vector editor's document: layers on a 512 × 512 artboard, and their
// SVG. Pure functions; the editor component owns the state.
import type { ColorHex } from '../../engine/types';

export const ARTBOARD = 512;

export type LayerKind = 'rect' | 'ellipse' | 'text' | 'path' | 'svg';

export type Layer = {
  id: string;
  kind: LayerKind;
  /** Per-kind number for the layer's name ("Rectangle 2"). */
  n: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: ColorHex | 'none';
  stroke: ColorHex | 'none';
  strokeWidth: number;
  radius?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  /** Path points, absolute artboard coordinates. */
  points?: readonly (readonly [number, number])[];
  /** An imported drawing (sanitized), placed in the layer's box. */
  markup?: {
    viewBox: string;
    inner: string;
    attributes: Record<string, string>;
  };
};

export type Align = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** The box a path's points span. */
export function pathBox(points: readonly (readonly [number, number])[]) {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** The area a layer covers, for its selection frame. */
export function layerBox(layer: Layer): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (layer.points) return pathBox(layer.points);
  if (layer.kind === 'text') {
    const size = layer.fontSize ?? 64;
    return {
      x: layer.x,
      y: layer.y,
      width: Math.max(size, (layer.text ?? '').length * size * 0.58),
      height: size,
    };
  }
  return layer;
}

/** `layer` moved by (dx, dy); paths move their points too. */
export function moveLayer(layer: Layer, dx: number, dy: number): Layer {
  return {
    ...layer,
    x: layer.x + dx,
    y: layer.y + dy,
    points: layer.points?.map(([x, y]) => [x + dx, y + dy] as const),
  };
}

/** `layer` aligned to the artboard. */
export function alignLayer(layer: Layer, align: Align): Layer {
  const targets: Record<Align, () => [number, number]> = {
    left: () => [-layer.x, 0],
    center: () => [(ARTBOARD - layer.width) / 2 - layer.x, 0],
    right: () => [ARTBOARD - layer.width - layer.x, 0],
    top: () => [0, -layer.y],
    middle: () => [0, (ARTBOARD - layer.height) / 2 - layer.y],
    bottom: () => [0, ARTBOARD - layer.height - layer.y],
  };
  const [dx, dy] = targets[align]();
  return moveLayer(layer, dx, dy);
}

/** One layer as SVG markup. */
export function layerSvg(layer: Layer): string {
  const paint = `fill="${escapeXml(layer.fill)}" stroke="${escapeXml(layer.stroke)}" stroke-width="${layer.strokeWidth}"`;
  if (layer.kind === 'rect') {
    return `<rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${layer.radius ?? 0}" ${paint}/>`;
  }
  if (layer.kind === 'ellipse') {
    return `<ellipse cx="${layer.x + layer.width / 2}" cy="${layer.y + layer.height / 2}" rx="${layer.width / 2}" ry="${layer.height / 2}" ${paint}/>`;
  }
  if (layer.kind === 'text') {
    return `<text x="${layer.x}" y="${layer.y + (layer.fontSize ?? 64) * 0.8}" font-size="${layer.fontSize ?? 64}" font-family="${escapeXml(layer.fontFamily ?? 'sans-serif')}" font-weight="${layer.fontWeight ?? 700}" ${paint}>${escapeXml(layer.text ?? '')}</text>`;
  }
  if (layer.kind === 'path') {
    const points = (layer.points ?? []).map(([x, y]) => `${x},${y}`).join(' ');
    return `<polyline points="${points}" stroke-linecap="round" stroke-linejoin="round" ${paint}/>`;
  }
  const markup = layer.markup;
  if (!markup) return '';
  const attributes = Object.entries(markup.attributes)
    .map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
    .join('');
  return `<svg x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" viewBox="${escapeXml(markup.viewBox)}" preserveAspectRatio="xMidYMid meet" color="${escapeXml(layer.fill)}"${attributes}>${markup.inner}</svg>`;
}

/** The whole drawing as a standalone SVG file. */
export function drawingSvg(layers: readonly Layer[], fontCss = ''): string {
  const style = fontCss ? `<style>${fontCss}</style>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ARTBOARD} ${ARTBOARD}" width="${ARTBOARD}" height="${ARTBOARD}">${style}${layers.map(layerSvg).join('')}</svg>`;
}

/** The smallest view box around the drawing (with a margin), for wordmarks. */
export function croppedSvg(layers: readonly Layer[], fontCss = ''): string {
  if (layers.length === 0) return drawingSvg(layers, fontCss);
  const boxes = layers.map(layerBox);
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const margin = 8;
  const viewBox = `${left - margin} ${top - margin} ${right - left + margin * 2} ${bottom - top + margin * 2}`;
  const style = fontCss ? `<style>${fontCss}</style>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${style}${layers.map(layerSvg).join('')}</svg>`;
}
