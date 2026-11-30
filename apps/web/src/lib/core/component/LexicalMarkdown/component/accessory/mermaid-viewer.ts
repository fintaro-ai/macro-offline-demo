/**
 * @file The pure part of the diagram viewer: zoom and pan arithmetic, the keys
 * that drive it, and the picture's alternative text. The component
 * (`MermaidImage`) only reads sizes and pointers and calls these.
 *
 * The picture sits centered in its box and is moved with
 * `translate(x, y)` at a layout size of its fit size times `scale`, so `x` and `y` are offsets of its center from
 * the box's center.
 */

export type MermaidView = { scale: number; x: number; y: number };
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

export const INITIAL_VIEW: MermaidView = { scale: 1, x: 0, y: 0 };
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 8;
/** What one press of a zoom button or key multiplies the scale by. */
export const ZOOM_STEP = 1.25;
/** How far one arrow key press moves a zoomed picture, in pixels. */
export const KEY_PAN_STEP = 40;

const CENTER: Point = { x: 0, y: 0 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Keeps a view valid: the scale within its limits, and the picture's edges
 * never pulled in past the box's. A picture at its fit size or smaller has no
 * room to move, so it stays centered.
 */
export function clampView(
  view: MermaidView,
  container: Size,
  content: Size
): MermaidView {
  const scale = clamp(view.scale, MIN_SCALE, MAX_SCALE);
  if (scale <= 1) return { scale, x: 0, y: 0 };
  const maxX = Math.max(0, (content.width * scale - container.width) / 2);
  const maxY = Math.max(0, (content.height * scale - container.height) / 2);
  return {
    scale,
    x: clamp(view.x, -maxX, maxX),
    y: clamp(view.y, -maxY, maxY),
  };
}

/** Multiplies the scale by `factor`, keeping the point `origin` (relative to the box's center) still. */
export function zoomView(
  view: MermaidView,
  factor: number,
  container: Size,
  content: Size,
  origin: Point = CENTER
): MermaidView {
  const scale = clamp(view.scale * factor, MIN_SCALE, MAX_SCALE);
  const ratio = scale / view.scale;
  return clampView(
    {
      scale,
      x: origin.x - (origin.x - view.x) * ratio,
      y: origin.y - (origin.y - view.y) * ratio,
    },
    container,
    content
  );
}

export function panView(
  view: MermaidView,
  dx: number,
  dy: number,
  container: Size,
  content: Size
): MermaidView {
  return clampView(
    { scale: view.scale, x: view.x + dx, y: view.y + dy },
    container,
    content
  );
}

/**
 * The view after a key press, or `undefined` when the key is not the viewer's
 * to take: the page keeps it. Arrow keys only pan a zoomed picture, so an
 * unzoomed one lets them scroll the page.
 */
export function viewAfterKey(
  view: MermaidView,
  key: string,
  container: Size,
  content: Size
): MermaidView | undefined {
  switch (key) {
    case '+':
    case '=':
      return zoomView(view, ZOOM_STEP, container, content);
    case '-':
    case '_':
      return zoomView(view, 1 / ZOOM_STEP, container, content);
    case '0':
      return INITIAL_VIEW;
  }
  if (view.scale <= 1) return undefined;
  switch (key) {
    case 'ArrowLeft':
      return panView(view, KEY_PAN_STEP, 0, container, content);
    case 'ArrowRight':
      return panView(view, -KEY_PAN_STEP, 0, container, content);
    case 'ArrowUp':
      return panView(view, 0, KEY_PAN_STEP, container, content);
    case 'ArrowDown':
      return panView(view, 0, -KEY_PAN_STEP, container, content);
  }
  return undefined;
}

/**
 * The size the picture has at scale 1: its own size, shrunk to fit the box and
 * never enlarged. Zoom lays the picture out at this size times the scale, so
 * the browser draws the SVG at the zoomed size instead of stretching a bitmap.
 */
export function fitSize(content: Size, container: Size): Size {
  if (!(content.width > 0 && content.height > 0)) return content;
  if (!(container.width > 0 && container.height > 0)) return content;
  const factor = Math.min(
    1,
    container.width / content.width,
    container.height / content.height
  );
  return { width: content.width * factor, height: content.height * factor };
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * The picture's alternative text: the diagram's own `accTitle` and `accDescr`
 * when its source has them (Mermaid's accessibility statements, one line or an
 * `accDescr { … }` block), else `fallback`.
 */
export function mermaidAltText(source: string, fallback: string): string {
  const title = /^[ \t]*accTitle[ \t]*:[ \t]*(.+)$/m.exec(source)?.[1];
  const description =
    /^[ \t]*accDescr[ \t]*\{([^}]*)\}/m.exec(source)?.[1] ??
    /^[ \t]*accDescr[ \t]*:[ \t]*(.+)$/m.exec(source)?.[1];
  const parts = [title, description]
    .map((part) => collapse(part ?? ''))
    .filter(Boolean);
  return parts.length ? parts.join(': ') : fallback;
}
