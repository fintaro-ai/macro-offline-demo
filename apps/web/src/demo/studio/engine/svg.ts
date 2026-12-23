/**
 * Logo SVGs come from presets, uploads and imported websites, and the app
 * renders them inline (so `currentColor` follows the text colour). Before any
 * of them reaches the DOM it goes through this allowlist: shapes, text,
 * gradients, masks and clip paths survive; scripts, event handlers,
 * `foreignObject`, external references and stylesheets do not. Simple class
 * rules (`.cls-1 { fill: #123 }`, as design tools export) are inlined as
 * attributes first, so such logos keep their colours.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const ALLOWED_ELEMENTS = new Set([
  'svg',
  'g',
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
  'defs',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'mask',
  'pattern',
  'symbol',
  'use',
  'image',
  'title',
  'desc',
]);

const ALLOWED_ATTRIBUTES = new Set([
  'id',
  'class',
  'viewBox',
  'width',
  'height',
  'x',
  'y',
  'x1',
  'x2',
  'y1',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'fx',
  'fy',
  'd',
  'points',
  'transform',
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'clip-path',
  'clipPathUnits',
  'mask',
  'maskUnits',
  'maskContentUnits',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'spreadMethod',
  'patternUnits',
  'patternContentUnits',
  'patternTransform',
  'preserveAspectRatio',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'text-anchor',
  'dominant-baseline',
  'display',
  'visibility',
  'style',
  'href',
  'xlink:href',
  'xmlns',
  'xmlns:xlink',
  'version',
]);

const STYLE_PROPERTIES = new Set([
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-dasharray',
  'opacity',
  'stop-color',
  'stop-opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'display',
  'visibility',
  'isolation',
  'mix-blend-mode',
]);

const LOCAL_REFERENCE = /^#[\w.:-]+$/;
const SAFE_IMAGE = /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const URL_FUNCTION = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;

function safeValue(value: string): boolean {
  const lower = value.toLowerCase();
  if (lower.includes('javascript:') || lower.includes('expression('))
    return false;
  for (const match of value.matchAll(URL_FUNCTION)) {
    if (!LOCAL_REFERENCE.test(match[2] ?? '')) return false;
  }
  return true;
}

function sanitizeStyle(style: string): string {
  return style
    .split(';')
    .map((declaration) => declaration.trim())
    .filter((declaration) => {
      const [property, ...rest] = declaration.split(':');
      const value = rest.join(':').trim();
      return (
        property !== undefined &&
        STYLE_PROPERTIES.has(property.trim().toLowerCase()) &&
        value.length > 0 &&
        safeValue(value)
      );
    })
    .join('; ');
}

/** `.a, .b { fill: red }` rules of a `<style>` element, applied to the elements carrying those classes. */
function inlineClassRules(root: Element): void {
  const rules: { classes: string[]; style: string }[] = [];
  for (const style of Array.from(root.getElementsByTagName('style'))) {
    const text = (style.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selectors = (match[1] ?? '').split(',').map((part) => part.trim());
      if (!selectors.every((selector) => /^\.[\w-]+$/.test(selector))) continue;
      rules.push({
        classes: selectors.map((selector) => selector.slice(1)),
        style: sanitizeStyle(match[2] ?? ''),
      });
    }
  }

  for (const element of Array.from(root.querySelectorAll('[class]'))) {
    const classes = (element.getAttribute('class') ?? '').split(/\s+/);
    const inherited = rules
      .filter((rule) => rule.classes.some((name) => classes.includes(name)))
      .map((rule) => rule.style)
      .filter(Boolean);
    if (inherited.length === 0) continue;
    const own = element.getAttribute('style');
    element.setAttribute(
      'style',
      [...inherited, own ?? ''].filter(Boolean).join('; ')
    );
  }
}

function cleanElement(element: Element): void {
  for (const child of Array.from(element.children)) {
    if (
      !ALLOWED_ELEMENTS.has(child.localName) ||
      child.namespaceURI !== SVG_NS
    ) {
      child.remove();
      continue;
    }
    cleanElement(child);
  }

  for (const attribute of Array.from(element.attributes)) {
    const name = attribute.name;
    const value = attribute.value;
    if (
      !ALLOWED_ATTRIBUTES.has(name) ||
      (name !== 'style' && !safeValue(value))
    ) {
      element.removeAttribute(name);
      continue;
    }
    if (name === 'style') {
      const style = sanitizeStyle(value);
      if (style) element.setAttribute('style', style);
      else element.removeAttribute('style');
      continue;
    }
    if (name === 'href' || name === 'xlink:href') {
      const reference = value.trim();
      const isImage = element.localName === 'image';
      const allowed = isImage
        ? SAFE_IMAGE.test(reference)
        : LOCAL_REFERENCE.test(reference);
      if (!allowed) element.removeAttribute(name);
    }
  }
}

/**
 * The SVG with everything outside the allowlist removed, or `null` when the
 * markup is not an SVG. Needs `DOMParser` (browsers, jsdom).
 */
export function sanitizeSvg(markup: string): string | null {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(markup.trim(), 'image/svg+xml');
  const root = doc.documentElement;
  if (
    !root ||
    root.localName !== 'svg' ||
    root.namespaceURI !== SVG_NS ||
    doc.getElementsByTagName('parsererror').length > 0
  ) {
    return null;
  }

  inlineClassRules(root);
  cleanElement(root);
  return new XMLSerializer().serializeToString(root);
}

export type SvgParts = {
  viewBox: string;
  /** Children of the root, sanitized, without the file's own name, ids prefixed to stay unique in the page. */
  inner: string;
  /** Presentation attributes of the root that its children inherit. */
  rootAttributes: Record<string, string>;
};

const INHERITED_ROOT_ATTRIBUTES = [
  'fill',
  'stroke',
  'stroke-width',
  'fill-rule',
  'clip-rule',
  'stroke-linecap',
  'stroke-linejoin',
  'style',
];

/**
 * The sanitized root's view box, inner markup and inheritable attributes, for
 * rendering a logo inside another `<svg>`. Ids (and their `url(#…)`/`#…`
 * references) get `idPrefix` so two copies on one page don't share masks. The
 * file's `<title>` and `<desc>` stay out: a browser shows them as a tooltip of
 * its own beside the app's, so the element around the logo names it instead.
 */
export function svgParts(markup: string, idPrefix: string): SvgParts | null {
  const clean = sanitizeSvg(markup);
  if (!clean) return null;
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
  const root = doc.documentElement;
  for (const name of Array.from(root.querySelectorAll('title, desc'))) {
    name.remove();
  }

  const width = Number.parseFloat(root.getAttribute('width') ?? '');
  const height = Number.parseFloat(root.getAttribute('height') ?? '');
  const viewBox =
    root.getAttribute('viewBox') ??
    (Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
      ? `0 0 ${width} ${height}`
      : '0 0 24 24');

  const ids = Array.from(root.querySelectorAll('[id]')).map(
    (element) => element.getAttribute('id') ?? ''
  );
  for (const element of Array.from(root.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      let value = attribute.value;
      for (const id of ids) {
        if (!id) continue;
        value = value
          .replaceAll(`url(#${id})`, `url(#${idPrefix}${id})`)
          .replaceAll(`url('#${id}')`, `url(#${idPrefix}${id})`)
          .replaceAll(`url("#${id}")`, `url(#${idPrefix}${id})`);
        if (
          (attribute.name === 'href' || attribute.name === 'xlink:href') &&
          value === `#${id}`
        ) {
          value = `#${idPrefix}${id}`;
        }
      }
      if (attribute.name === 'id') value = `${idPrefix}${value}`;
      if (value !== attribute.value)
        element.setAttribute(attribute.name, value);
    }
  }

  const serializer = new XMLSerializer();
  const inner = Array.from(root.childNodes)
    .map((node) => serializer.serializeToString(node))
    .join('')
    .replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');

  const rootAttributes: Record<string, string> = {};
  for (const name of INHERITED_ROOT_ATTRIBUTES) {
    const value = root.getAttribute(name);
    if (value) rootAttributes[name] = value;
  }
  return { viewBox, inner, rootAttributes };
}
