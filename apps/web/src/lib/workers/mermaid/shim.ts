/**
 * @file A DOM for the render worker: linkedom's document and SVG classes, plus
 * the layout calls the renderer makes (`getBBox`, `getComputedTextLength`,
 * `getTotalLength`, `getComputedStyle`) answered from the SVG's attributes and
 * canvas text metrics. A worker has no DOM, so the renderer cannot run in one
 * without this; it exists only inside the worker and must not be imported by
 * main-thread code.
 */
import { parseHTML } from 'linkedom';
import {
  type Box,
  IDENTITY,
  type Matrix,
  multiply,
  type Point,
  parseTransform,
  pathPoints,
  pointsBox,
  polylineLength,
  polylinePointAt,
  transformBox,
  unionBox,
} from './geometry';

/** The slice of a DOM element the geometry reads. */
type SvgNode = {
  tagName?: string;
  nodeType: number;
  textContent: string | null;
  childNodes?: Iterable<SvgNode>;
  parentNode?: SvgNode | null;
  style?: { getPropertyValue?: (name: string) => string };
  getAttribute?: (name: string) => string | null;
};

const DEFAULT_FONT_SIZE = 16;
/** Average glyph width as a share of the font size, when no canvas can measure. */
const FALLBACK_GLYPH_RATIO = 0.6;
const LINE_HEIGHT = 1.2;
const ELEMENT_NODE = 1;

type Measurer = (font: string, text: string) => number | undefined;

function canvasMeasurer(): Measurer | undefined {
  try {
    if (typeof OffscreenCanvas === 'undefined') return undefined;
    const context = new OffscreenCanvas(1, 1).getContext('2d');
    if (!context) return undefined;
    return (font, text) => {
      context.font = font;
      return context.measureText(text).width;
    };
  } catch {
    return undefined;
  }
}

function attribute(node: SvgNode, name: string): string | null {
  return (
    node.style?.getPropertyValue?.(name) || node.getAttribute?.(name) || null
  );
}

function number(node: SvgNode, name: string): number {
  return Number.parseFloat(attribute(node, name) ?? '') || 0;
}

function elementChildren(node: SvgNode): SvgNode[] {
  return [...(node.childNodes ?? [])].filter(
    (n) => n.nodeType === ELEMENT_NODE
  );
}

/** The first value of a font property on the node or its nearest ancestor. */
function inherited(node: SvgNode, name: string): string | null {
  for (let n: SvgNode | null | undefined = node; n?.getAttribute; ) {
    const value = attribute(n, name);
    if (value) return value;
    n = n.parentNode;
  }
  return null;
}

export function createGeometry(measureWidth: Measurer | undefined) {
  function textLines(node: SvgNode): string[] {
    const spans = elementChildren(node).filter(
      (n) => n.tagName?.toLowerCase() === 'tspan'
    );
    if (spans.length > 0) return spans.map((s) => s.textContent ?? '');
    return (node.textContent ?? '').split('\n');
  }

  function measureText(node: SvgNode): {
    width: number;
    height: number;
    fontSize: number;
  } {
    const fontSize =
      Number.parseFloat(inherited(node, 'font-size') ?? '') ||
      DEFAULT_FONT_SIZE;
    const family = inherited(node, 'font-family') ?? 'sans-serif';
    const weight = inherited(node, 'font-weight') ?? '';
    const font = `${weight} ${fontSize}px ${family}`.trim();
    const lines = textLines(node);
    let width = 0;
    for (const line of lines) {
      width = Math.max(
        width,
        measureWidth?.(font, line) ??
          line.length * fontSize * FALLBACK_GLYPH_RATIO
      );
    }
    return {
      width,
      height: fontSize * LINE_HEIGHT * Math.max(1, lines.length),
      fontSize,
    };
  }

  /** A `dy` offset in pixels; `em` is a multiple of the font size. */
  function lineOffset(value: string | null, fontSize: number): number {
    const amount = Number.parseFloat(value ?? '') || 0;
    return value?.trim().endsWith('em') ? amount * fontSize : amount;
  }

  /**
   * Where a text's box lies: its baseline is `y` plus the first line's `dy`
   * (the renderer stacks lines as `<tspan dy="1.1em">`), with the glyphs
   * rising above it and a descent below the last line.
   */
  function textBox(node: SvgNode): Box {
    const { width, height, fontSize } = measureText(node);
    const spans = elementChildren(node).filter(
      (n) => n.tagName?.toLowerCase() === 'tspan'
    );
    const offsets = spans.map((s) =>
      lineOffset(s.getAttribute?.('dy') ?? null, fontSize)
    );
    const first = offsets[0] ?? 0;
    const stacked = offsets.slice(1).reduce((sum, dy) => sum + dy, 0);
    const baseline = number(node, 'y') + first;
    const ascent = fontSize * 0.9;
    const top = baseline - ascent;
    const anchor = attribute(node, 'text-anchor');
    const x = number(node, 'x');
    return {
      x: anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x,
      y: top,
      width,
      height: spans.length > 0 ? ascent + stacked + fontSize * 0.3 : height,
    };
  }

  /** The box a node draws on its own, in its own coordinates, if it draws. */
  function ownBox(node: SvgNode): Box | null {
    switch (node.tagName?.toLowerCase()) {
      case 'rect':
      case 'foreignobject':
      case 'image':
      case 'use':
        return {
          x: number(node, 'x'),
          y: number(node, 'y'),
          width: number(node, 'width'),
          height: number(node, 'height'),
        };
      case 'circle': {
        const r = number(node, 'r');
        return {
          x: number(node, 'cx') - r,
          y: number(node, 'cy') - r,
          width: 2 * r,
          height: 2 * r,
        };
      }
      case 'ellipse': {
        const [rx, ry] = [number(node, 'rx'), number(node, 'ry')];
        return {
          x: number(node, 'cx') - rx,
          y: number(node, 'cy') - ry,
          width: 2 * rx,
          height: 2 * ry,
        };
      }
      case 'line':
        return pointsBox([
          { x: number(node, 'x1'), y: number(node, 'y1') },
          { x: number(node, 'x2'), y: number(node, 'y2') },
        ]);
      case 'path':
        return pointsBox(pathPoints(node.getAttribute?.('d') ?? ''));
      case 'polygon':
      case 'polyline': {
        const values = (node.getAttribute?.('points') ?? '')
          .split(/[\s,]+/)
          .map(Number)
          .filter((v) => !Number.isNaN(v));
        const points: Point[] = [];
        for (let i = 0; i + 1 < values.length; i += 2) {
          points.push({ x: values[i] as number, y: values[i + 1] as number });
        }
        return pointsBox(points);
      }
      case 'text':
      case 'tspan':
        return textBox(node);
      default:
        return null;
    }
  }

  const SKIPPED = new Set(['defs', 'style', 'marker', 'title', 'desc']);

  /** The box of a node and its children, in the node's own coordinates. */
  function bbox(node: SvgNode, matrix: Matrix = IDENTITY): Box | null {
    const tag = node.tagName?.toLowerCase() ?? '';
    if (SKIPPED.has(tag)) return null;
    let box = ownBox(node);
    if (box) box = transformBox(box, matrix);
    if (tag === 'text') return box;
    for (const child of elementChildren(node)) {
      const childMatrix = multiply(
        matrix,
        parseTransform(child.getAttribute?.('transform'))
      );
      box = unionBox(box, bbox(child, childMatrix));
    }
    return box;
  }

  return {
    getBBox(node: SvgNode): Box {
      return bbox(node) ?? { x: 0, y: 0, width: 0, height: 0 };
    },
    textLength(node: SvgNode): number {
      return measureText(node).width;
    },
    pathLength(node: SvgNode): number {
      return polylineLength(pathPoints(node.getAttribute?.('d') ?? ''));
    },
    pathPointAt(node: SvgNode, distance: number): Point {
      return polylinePointAt(
        pathPoints(node.getAttribute?.('d') ?? ''),
        distance
      );
    },
  };
}

/** Globals the renderer and its sanitizer read from `window`. */
const BORROWED = [
  'document',
  'Element',
  'HTMLElement',
  'SVGElement',
  'Node',
  'NodeFilter',
  'DOMParser',
  'XMLSerializer',
  'DocumentFragment',
  'HTMLTemplateElement',
  'Text',
  'Comment',
  'Attr',
  'NamedNodeMap',
  'HTMLFormElement',
  'CharacterData',
  'Document',
  'MutationObserver',
] as const;

/**
 * Gives `scope` (the worker's global) a document and the SVG layout calls. The
 * worker's own `Event` and `CustomEvent` stay.
 */
export function installDomShim(scope: object): void {
  const target = scope as Record<string, unknown>;
  const { window, document } = parseHTML(
    '<!doctype html><html><head></head><body></body></html>'
  );
  const win = window as unknown as Record<string, unknown> & {
    Element: { prototype: Record<string, unknown> };
  };
  const geometry = createGeometry(canvasMeasurer());

  const proto = win.Element.prototype;
  proto.getBBox = function (this: SvgNode) {
    return geometry.getBBox(this);
  };
  proto.getComputedTextLength = function (this: SvgNode) {
    return geometry.textLength(this);
  };
  proto.getSubStringLength = function (this: SvgNode) {
    return geometry.textLength(this);
  };
  proto.getTotalLength = function (this: SvgNode) {
    return geometry.pathLength(this);
  };
  proto.getPointAtLength = function (this: SvgNode, distance: number) {
    return geometry.pathPointAt(this, distance);
  };
  proto.getBoundingClientRect = function (this: SvgNode) {
    const b = geometry.getBBox(this);
    return {
      x: b.x,
      y: b.y,
      left: b.x,
      top: b.y,
      width: b.width,
      height: b.height,
      right: b.x + b.width,
      bottom: b.y + b.height,
    };
  };

  const computedStyle = (node: SvgNode) => {
    const style = node.style as Record<string, unknown> | undefined;
    return new Proxy(style ?? {}, {
      get(base, key) {
        if (key === 'getPropertyValue') {
          return (name: string) => attribute(node, name) ?? '';
        }
        return Reflect.get(base, key) ?? '';
      },
    });
  };
  target.getComputedStyle = computedStyle;
  win.getComputedStyle = computedStyle;

  // The renderer reads `window.x` for every global it uses.
  target.window = scope;
  for (const name of BORROWED) {
    if (win[name]) {
      try {
        target[name] = win[name];
      } catch {
        // A read-only global of this engine; the renderer copes without it.
      }
    }
  }
  target.document = document;
  target.navigator ??= win.navigator;
  target.CSSStyleSheet = class {
    cssRules: { cssText: string }[] = [];
    insertRule(text: string, index = this.cssRules.length) {
      this.cssRules.splice(index, 0, { cssText: text });
      return index;
    }
  };
}
