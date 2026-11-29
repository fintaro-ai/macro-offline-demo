import { findColorLiterals, type ParsedColor, parseColor } from './color';
import { parseDeclarationList } from './css';
import {
  decodeEntities,
  descendants,
  type HtmlDocument,
  type HtmlElement,
  parseHtml,
} from './html';

// Logos come from foreign pages and end up in the app's DOM, so they are
// rebuilt from an allowlist instead of being cleaned with regexes: anything
// not listed (scripts, foreignObject, animation that can rewrite links, event
// handlers, remote references) never makes it into the output.

// Lower-case name (as the scanner reports it) → the case SVG requires. XML
// (an SVG file or data URL) is case-sensitive: `viewbox` does nothing there.
const ELEMENTS: Readonly<Record<string, string>> = Object.fromEntries(
  [
    'svg',
    'g',
    'defs',
    'symbol',
    'use',
    'path',
    'rect',
    'circle',
    'ellipse',
    'line',
    'polyline',
    'polygon',
    'text',
    'tspan',
    'textPath',
    'title',
    'desc',
    'linearGradient',
    'radialGradient',
    'stop',
    'clipPath',
    'mask',
    'pattern',
    'marker',
    'style',
    'image',
    'filter',
    'feGaussianBlur',
    'feOffset',
    'feBlend',
    'feColorMatrix',
    'feComposite',
    'feFlood',
    'feMerge',
    'feMergeNode',
    'feMorphology',
    'feTurbulence',
    'feDisplacementMap',
    'feComponentTransfer',
    'feFuncR',
    'feFuncG',
    'feFuncB',
    'feFuncA',
    'feDropShadow',
    'feTile',
    'feConvolveMatrix',
    'feDiffuseLighting',
    'feSpecularLighting',
    'feDistantLight',
    'fePointLight',
    'feSpotLight',
  ].map((name) => [name.toLowerCase(), name])
);

// Wrappers whose children are kept but which are dropped themselves.
const UNWRAPPED_ELEMENTS = new Set(['a', 'switch']);

const ATTRIBUTES: Readonly<Record<string, string>> = Object.fromEntries(
  [
    'id',
    'class',
    'x',
    'y',
    'x1',
    'y1',
    'x2',
    'y2',
    'cx',
    'cy',
    'r',
    'rx',
    'ry',
    'fx',
    'fy',
    'fr',
    'width',
    'height',
    'd',
    'points',
    'pathLength',
    'viewBox',
    'preserveAspectRatio',
    'transform',
    'offset',
    'version',
    'href',
    'xlink:href',
    'xml:space',
    'gradientUnits',
    'gradientTransform',
    'spreadMethod',
    'patternUnits',
    'patternContentUnits',
    'patternTransform',
    'clipPathUnits',
    'maskUnits',
    'maskContentUnits',
    'filterUnits',
    'primitiveUnits',
    'fill',
    'fill-opacity',
    'fill-rule',
    'clip-rule',
    'clip-path',
    'mask',
    'filter',
    'stroke',
    'stroke-width',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-miterlimit',
    'stroke-dasharray',
    'stroke-dashoffset',
    'stroke-opacity',
    'opacity',
    'stop-color',
    'stop-opacity',
    'color',
    'display',
    'visibility',
    'overflow',
    'paint-order',
    'vector-effect',
    'shape-rendering',
    'color-interpolation',
    'color-interpolation-filters',
    'mix-blend-mode',
    'isolation',
    'style',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'font-variant',
    'font-stretch',
    'letter-spacing',
    'word-spacing',
    'text-anchor',
    'dominant-baseline',
    'alignment-baseline',
    'baseline-shift',
    'text-decoration',
    'writing-mode',
    'direction',
    'textLength',
    'lengthAdjust',
    'dx',
    'dy',
    'rotate',
    'startOffset',
    'method',
    'spacing',
    'side',
    'markerWidth',
    'markerHeight',
    'refX',
    'refY',
    'orient',
    'markerUnits',
    'marker-start',
    'marker-mid',
    'marker-end',
    'in',
    'in2',
    'result',
    'stdDeviation',
    'mode',
    'operator',
    'k1',
    'k2',
    'k3',
    'k4',
    'values',
    'type',
    'tableValues',
    'slope',
    'intercept',
    'amplitude',
    'exponent',
    'flood-color',
    'flood-opacity',
    'lighting-color',
    'baseFrequency',
    'numOctaves',
    'seed',
    'stitchTiles',
    'scale',
    'xChannelSelector',
    'yChannelSelector',
    'radius',
    'order',
    'kernelMatrix',
    'divisor',
    'bias',
    'targetX',
    'targetY',
    'edgeMode',
    'preserveAlpha',
    'surfaceScale',
    'diffuseConstant',
    'specularConstant',
    'specularExponent',
    'azimuth',
    'elevation',
    'z',
    'pointsAtX',
    'pointsAtY',
    'pointsAtZ',
    'limitingConeAngle',
    'kernelUnitLength',
    'role',
    'aria-label',
    'aria-hidden',
  ].map((name) => [name.toLowerCase(), name])
);

const STYLE_PROPERTIES = new Set([
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'opacity',
  'stop-color',
  'stop-opacity',
  'color',
  'display',
  'visibility',
  'mix-blend-mode',
  'isolation',
  'transform',
  'transform-origin',
  'transform-box',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'text-anchor',
  'dominant-baseline',
  'paint-order',
  'vector-effect',
  'shape-rendering',
  'clip-path',
  'mask',
  'filter',
  'flood-color',
  'flood-opacity',
]);

const MAX_SVG_LENGTH = 1_000_000;

export type SanitizeOptions = {
  /** Substitutes page variables (`fill="var(--navy)"`) before the value is checked. */
  resolve?: (value: string) => string;
  /**
   * Prefixes every id (and the references to it), so two logos inlined in
   * one document cannot take each other's gradients and clip paths.
   */
  idPrefix?: string;
  /**
   * Paint properties the page's stylesheet gives each element (a logo cut
   * out of a page loses its CSS). Replaces the element's own style attribute,
   * which the cascade already includes.
   */
  styleOf?: (element: HtmlElement) => Readonly<Record<string, string>>;
  /** Paint the page passes down to the root (`color` behind `currentColor`). */
  rootStyle?: Readonly<Record<string, string>>;
  /** Elements elsewhere in the document the drawing references (`<use href="#logo">`). */
  definitions?: readonly HtmlElement[];
};

type SerializeContext = SanitizeOptions & {
  /** The ids defined inside the SVG being rebuilt. */
  ids: ReadonlySet<string>;
};

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Only same-document references (`url(#gradient)`) may appear in paint values. */
function isSafeValue(value: string): boolean {
  if (/javascript:|expression\(|behavior:|-moz-binding|@import/i.test(value))
    return false;
  for (const match of value.matchAll(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi)) {
    if (!match[2].startsWith('#')) return false;
  }
  return true;
}

function sanitizeStyleText(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/url\(\s*(['"]?)(?!#)[^)]*\)/gi, 'none')
    .replace(/expression\(|javascript:|behavior:|-moz-binding/gi, '');
}

function sanitizeStyleAttribute(value: string): string | undefined {
  const kept = parseDeclarationList(value)
    .filter(
      (declaration) =>
        STYLE_PROPERTIES.has(declaration.property) &&
        isSafeValue(declaration.value)
    )
    .map((declaration) => `${declaration.property}:${declaration.value}`);
  return kept.length > 0 ? kept.join(';') : undefined;
}

function isSafeImageHref(value: string): boolean {
  return /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(
    value
  );
}

/** Rewrites `#id` and `url(#id)` references to the prefixed ids. */
function prefixReferences(value: string, context: SerializeContext): string {
  const { idPrefix, ids } = context;
  if (!idPrefix || ids.size === 0) return value;

  return value
    .replace(
      /url\(\s*(['"]?)#([^'")]+)\1\s*\)/g,
      (whole, _quote: string, id: string) =>
        ids.has(id) ? `url(#${idPrefix}${id})` : whole
    )
    .replace(/^#(.+)$/, (whole, id: string) =>
      ids.has(id) ? `#${idPrefix}${id}` : whole
    );
}

function sanitizeAttribute(
  tag: string,
  name: string,
  rawValue: string,
  context: SerializeContext
): [string, string] | undefined {
  // Unknown attributes (event handlers, data-*, xmlns, which the root
  // gets back) are dropped.
  const canonical = ATTRIBUTES[name];
  if (!canonical) return undefined;

  const resolved =
    context.resolve && rawValue.includes('var(')
      ? context.resolve(rawValue)
      : rawValue;
  const value = prefixReferences(resolved, context);

  if (canonical === 'id') {
    return ['id', context.idPrefix ? `${context.idPrefix}${value}` : value];
  }
  if (canonical === 'href' || canonical === 'xlink:href') {
    if (value.startsWith('#')) return [canonical, value];
    if (tag === 'image' && isSafeImageHref(value)) return [canonical, value];
    return undefined;
  }
  if (canonical === 'style') {
    const style = sanitizeStyleAttribute(value);
    return style ? ['style', style] : undefined;
  }
  if (!isSafeValue(value) || value.includes('var(')) return undefined;
  return [canonical, value];
}

/** Text between child elements, with comments and CDATA markers removed. */
function textBetween(doc: HtmlDocument, from: number, to: number): string {
  const raw = doc.source
    .slice(from, to)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[|\]\]>/g, '');
  return escapeText(decodeEntities(raw));
}

function serializeChildren(
  doc: HtmlDocument,
  element: HtmlElement,
  context: SerializeContext
): string {
  let output = '';
  let cursor = element.contentStart;
  for (const child of element.children) {
    output += textBetween(doc, cursor, child.start);
    output += serializeElement(doc, child, context);
    cursor = child.end;
  }
  output += textBetween(doc, cursor, element.contentEnd);
  return output;
}

function serializeElement(
  doc: HtmlDocument,
  element: HtmlElement,
  context: SerializeContext
): string {
  if (UNWRAPPED_ELEMENTS.has(element.tag))
    return serializeChildren(doc, element, context);

  const tag = ELEMENTS[element.tag];
  if (!tag) return '';

  if (tag === 'image') {
    const href = element.attrs.href ?? element.attrs['xlink:href'] ?? '';
    if (!isSafeImageHref(href)) return '';
  }

  const attributes: string[] = [];
  for (const [name, value] of Object.entries(element.attrs)) {
    if (name === 'style' && context.styleOf) continue;
    const kept = sanitizeAttribute(element.tag, name, value, context);
    if (kept) attributes.push(`${kept[0]}="${escapeAttribute(kept[1])}"`);
  }
  if (context.styleOf) {
    const style = styleText(context.styleOf(element));
    const kept = style
      ? sanitizeAttribute(element.tag, 'style', style, context)
      : undefined;
    if (kept) attributes.push(`${kept[0]}="${escapeAttribute(kept[1])}"`);
  }
  const open =
    attributes.length > 0 ? `<${tag} ${attributes.join(' ')}` : `<${tag}`;

  if (tag === 'style') {
    const css = sanitizeStyleText(
      doc.source.slice(element.contentStart, element.contentEnd)
    );
    const text = escapeText(
      prefixReferences(css.replace(/<!\[CDATA\[|\]\]>/g, ''), context)
    );
    return `${open}>${text}</${tag}>`;
  }
  if (tag === 'title' || tag === 'desc') {
    return `${open}>${textBetween(doc, element.contentStart, element.contentEnd)}</${tag}>`;
  }

  const content = serializeChildren(doc, element, context);
  return content.trim() === '' && element.children.length === 0
    ? `${open}/>`
    : `${open}>${content}</${tag}>`;
}

function styleText(style: Readonly<Record<string, string>>): string {
  return Object.entries(style)
    .map(([property, value]) => `${property}:${value}`)
    .join(';');
}

function numericLength(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const match = value.trim().match(/^(\d*\.?\d+)(px)?$/i);
  return match ? Number.parseFloat(match[1]) : undefined;
}

/**
 * Rebuilds the `<svg>` element `root` of a parsed document from an allowlist
 * of elements and attributes. `undefined` when nothing drawable remains.
 */
export function sanitizeSvgTree(
  doc: HtmlDocument,
  root: HtmlElement,
  options: SanitizeOptions = {}
): string | undefined {
  const definitions = options.definitions ?? [];
  const ids = new Set(
    [root, ...definitions]
      .flatMap((element) => [element, ...descendants(element)])
      .map((element) => element.attrs.id)
      .filter((id): id is string => Boolean(id))
  );
  const context: SerializeContext = { ...options, ids };

  // The root's size, class and style belong to the page it came from; its
  // paint (what the page passes down plus its own rules) is kept.
  const width = numericLength(root.attrs.width);
  const height = numericLength(root.attrs.height);
  const attributes = Object.entries(root.attrs)
    .filter(
      ([name]) =>
        name !== 'width' &&
        name !== 'height' &&
        name !== 'class' &&
        name !== 'style'
    )
    .map(([name, value]) => sanitizeAttribute('svg', name, value, context))
    .filter((entry): entry is [string, string] => Boolean(entry));

  const rootPaint = {
    ...options.rootStyle,
    ...(options.styleOf ? options.styleOf(root) : {}),
  };
  const rootStyle = styleText(rootPaint);
  const keptStyle = rootStyle
    ? sanitizeAttribute('svg', 'style', rootStyle, context)
    : undefined;
  if (keptStyle) attributes.push(keptStyle);

  if (!root.attrs.viewbox && width && height) {
    attributes.push(['viewBox', `0 0 ${width} ${height}`]);
  }
  if (width) attributes.push(['width', String(width)]);
  if (height) attributes.push(['height', String(height)]);

  const defs = definitions
    .map((element) => serializeElement(doc, element, context))
    .join('');
  const content = `${defs ? `<defs>${defs}</defs>` : ''}${serializeChildren(doc, root, context)}`;
  const usesXlink = content.includes('xlink:href');
  const head = [
    'xmlns="http://www.w3.org/2000/svg"',
    ...(usesXlink ? ['xmlns:xlink="http://www.w3.org/1999/xlink"'] : []),
    ...attributes.map(([name, value]) => `${name}="${escapeAttribute(value)}"`),
  ].join(' ');

  if (
    !/<(?:path|rect|circle|ellipse|line|polyline|polygon|text|use|image)\b/.test(
      content
    )
  ) {
    return undefined;
  }
  return `<svg ${head}>${content}</svg>`;
}

/**
 * Rebuilds SVG markup from an allowlist of elements and attributes.
 * `undefined` when the input has no `<svg>` root or is unreasonably large.
 */
export function sanitizeSvg(
  markup: string,
  options: SanitizeOptions = {}
): string | undefined {
  if (markup.length > MAX_SVG_LENGTH) return undefined;

  const doc = parseHtml(markup);
  const root = doc.elements.find((element) => element.tag === 'svg');
  if (!root) return undefined;
  return sanitizeSvgTree(doc, root, options);
}

/** The `width / height` of an SVG from its viewBox or size attributes. */
export function svgAspect(svg: string): number | undefined {
  const root = parseHtml(svg).elements.find((element) => element.tag === 'svg');
  if (!root) return undefined;

  const viewBox = root.attrs.viewbox
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (viewBox && viewBox.length === 4 && viewBox[2] > 0 && viewBox[3] > 0) {
    return viewBox[2] / viewBox[3];
  }
  const width = numericLength(root.attrs.width);
  const height = numericLength(root.attrs.height);
  return width && height ? width / height : undefined;
}

/** True when the drawing takes its colour from the surrounding text. */
export function svgUsesCurrentColor(svg: string): boolean {
  return /currentcolor/i.test(svg);
}

/** The paint colours an SVG uses (attributes, style attributes, `<style>` rules). */
export function svgColors(svg: string): ParsedColor[] {
  const doc = parseHtml(svg);
  const values: string[] = [];

  for (const element of doc.elements) {
    for (const name of [
      'fill',
      'stroke',
      'stop-color',
      'color',
      'flood-color',
    ] as const) {
      const value = element.attrs[name];
      if (value) values.push(value);
    }
    if (element.attrs.style) values.push(element.attrs.style);
    if (element.tag === 'style') {
      values.push(doc.source.slice(element.contentStart, element.contentEnd));
    }
  }

  const colors = new Map<string, ParsedColor>();
  for (const value of values) {
    for (const literal of findColorLiterals(value)) {
      const color = parseColor(literal);
      if (color && color.alpha >= 0.2) colors.set(color.hex, color);
    }
  }
  return [...colors.values()];
}

/** A `data:` URL for SVG markup (percent-encoded, readable, no base64 bloat). */
export function svgDataUrl(svg: string): string {
  const encoded = svg
    .replace(/[\r\n]+/g, ' ')
    .replace(/"/g, "'")
    .replace(/%/g, '%25')
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E');
  return `data:image/svg+xml,${encoded}`;
}

/** Base64 of raw bytes, in chunks small enough for `String.fromCharCode`. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

/** A `data:` URL for an image file's bytes. */
export function imageDataUrl(mimeType: string, bytes: Uint8Array): string {
  return `data:${mimeType};base64,${bytesToBase64(bytes)}`;
}
