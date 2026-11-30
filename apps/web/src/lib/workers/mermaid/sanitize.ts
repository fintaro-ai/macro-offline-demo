/**
 * @file Strips from a drawn diagram everything that could load a resource or
 * run code when the SVG leaves the preview: the picture is also saved as a
 * `.svg` file, which a browser opens as a document of its own, where an
 * `<image href>` is fetched and an `onclick` runs. Works on the parsed document
 * (the worker's DOM stand-in), never on the text.
 */

/** Elements that load or embed something, or run code. */
const REMOVED_ELEMENTS = new Set([
  'image',
  'foreignobject',
  'script',
  'iframe',
  'object',
  'embed',
  'animate',
  'set',
]);

const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink';
const CSS_ESCAPE = /\\(?:([0-9a-f]{1,6})(?:\r\n|[ \t\n\r\f])?|(\r\n|[\s\S]))/gi;
const LOCAL_CSS_URL = /url\s*\(\s*(['"]?)#[\w:.-]+\1\s*\)/gi;
const CSS_RESOURCE =
  /(?:^|[^\w-])(?:url|src|(?:-webkit-)?image-set)\s*\(|@import(?![\w-])/i;

function hasCssResource(value: string): boolean {
  // Mermaid uses fragment-only URLs for arrowheads and other local SVG defs.
  const decoded = value
    .replace(LOCAL_CSS_URL, ' ')
    .replace(CSS_ESCAPE, (_match, hex: string | undefined, literal: string) => {
      if (hex === undefined) {
        return /[\n\r\f]/.test(literal) ? '' : literal;
      }
      const code = Number.parseInt(hex, 16);
      if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        return '\uFFFD';
      }
      return String.fromCodePoint(code);
    });
  return CSS_RESOURCE.test(decoded);
}

function isHref(element: Element, attr: Attr): boolean {
  const [prefix, localName] = attr.localName.split(':');
  if (localName === undefined) {
    return (
      prefix?.toLowerCase() === 'href' &&
      (!attr.namespaceURI || attr.namespaceURI === XLINK_NAMESPACE)
    );
  }
  if (localName.toLowerCase() !== 'href') return false;

  // The worker's LinkeDOM stores the qualified name and xmlns attributes
  // verbatim rather than resolving attribute namespaces when parsing XML.
  const declaration = `xmlns:${prefix}`;
  for (
    let scope: Element | null = element;
    scope;
    scope = scope.parentElement
  ) {
    const namespace = scope.getAttribute(declaration);
    if (namespace !== null) return namespace === XLINK_NAMESPACE;
  }
  return false;
}

/**
 * Declare the renderer's XLink prefix when needed so its fragment references
 * work in the parsed SVG and the standalone image.
 */
function declareXlink(svg: string): string {
  if (!svg.includes('xlink:') || svg.includes('xmlns:xlink')) return svg;
  return svg.replace(/^(\s*<svg\b)/, `$1 xmlns:xlink="${XLINK_NAMESPACE}"`);
}

export type SvgSanitizeResult =
  | { ok: true; svg: string }
  | { ok: false; reason: 'unreadable' };

/**
 * Strip loading and scripting elements, event handlers and external links
 * or CSS resources. Preserve the original markup when no cleanup is needed.
 */
export function sanitizeMermaidSvg(svg: string): SvgSanitizeResult {
  try {
    const text = declareXlink(svg);
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.localName?.toLowerCase() !== 'svg') {
      return { ok: false, reason: 'unreadable' };
    }
    let changed = false;
    for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
      const tag = element.localName.toLowerCase().split(':').at(-1) ?? '';
      if (
        REMOVED_ELEMENTS.has(tag) ||
        (tag === 'style' && hasCssResource(element.textContent ?? ''))
      ) {
        element.remove();
        changed = true;
        continue;
      }
      for (const attr of Array.from(element.attributes)) {
        if (
          attr.localName.toLowerCase().startsWith('on') ||
          (isHref(element, attr) && !attr.value.trim().startsWith('#')) ||
          hasCssResource(attr.value)
        ) {
          element.removeAttribute(attr.name);
          changed = true;
        }
      }
    }
    if (!changed) return { ok: true, svg: text };
    // The worker's DOM serializes an element as XML through `outerHTML`.
    const markup = root.outerHTML;
    return typeof markup === 'string' && markup.startsWith('<svg')
      ? { ok: true, svg: markup }
      : { ok: false, reason: 'unreadable' };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
