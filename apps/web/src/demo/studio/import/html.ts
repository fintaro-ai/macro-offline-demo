// A small, tolerant HTML scanner for the brand importer. It runs in the
// browser and in bun (no DOMParser), builds just enough of a tree to answer
// "is this image inside the header's home link?", and keeps source offsets so
// inline <svg> markup can be copied out verbatim.

export type HtmlElement = {
  /** Lower-case tag name; `#document` for the root. */
  tag: string;
  attrs: Readonly<Record<string, string>>;
  parent: HtmlElement | undefined;
  children: HtmlElement[];
  /** Offset of the start tag's `<` in the source. */
  start: number;
  /** Offset just after the element's end tag (or start tag for void elements). */
  end: number;
  /** Offset just after the start tag, where the content begins. */
  contentStart: number;
  /** Offset where the content ends (the end tag's `<`). */
  contentEnd: number;
  /** Position in document order. */
  order: number;
};

export type HtmlDocument = {
  source: string;
  root: HtmlElement;
  /** Every element in document order. */
  elements: HtmlElement[];
};

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

// Their content is text, not markup: a `<` inside a script is no tag.
const RAW_TEXT_ELEMENTS = new Set([
  'script',
  'style',
  'textarea',
  'title',
  'noscript',
  'template',
]);

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  shy: '­',
  ndash: '–',
  mdash: '—',
  middot: '·',
  bull: '•',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  eacute: 'é',
  egrave: 'è',
  laquo: '«',
  raquo: '»',
  bdquo: '„',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
};

/** Decodes character references (`&amp;`, `&#39;`, `&#x2014;`, `&auml;`). */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;

  return text.replace(
    /&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi,
    (whole, body: string) => {
      if (body[0] === '#') {
        const isHex = body[1] === 'x' || body[1] === 'X';
        const code = Number.parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
        if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return whole;
        return String.fromCodePoint(code);
      }
      return NAMED_ENTITIES[body] ?? whole;
    }
  );
}

function isNameChar(code: number): boolean {
  // [A-Za-z0-9:_.-]
  return (
    (code >= 48 && code <= 58) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 45 ||
    code === 46 ||
    code === 95
  );
}

function isSpace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12;
}

type StartTag = {
  name: string;
  attrs: Record<string, string>;
  selfClosing: boolean;
  /** Offset after the closing `>`. */
  end: number;
};

/** Reads the start tag whose name begins at `index` (just after `<`). */
function readStartTag(source: string, index: number): StartTag | undefined {
  let i = index;
  while (i < source.length && isNameChar(source.charCodeAt(i))) i++;
  if (i === index) return undefined;

  const name = source.slice(index, i).toLowerCase();
  const attrs: Record<string, string> = {};
  let selfClosing = false;

  while (i < source.length) {
    while (i < source.length && isSpace(source.charCodeAt(i))) i++;
    const char = source[i];

    if (char === '>') {
      return { name, attrs, selfClosing, end: i + 1 };
    }
    if (char === '/') {
      selfClosing = source[i + 1] === '>';
      i++;
      continue;
    }

    // Attribute name: anything up to whitespace, `=`, `>` or `/`.
    const nameStart = i;
    while (i < source.length) {
      const code = source.charCodeAt(i);
      if (isSpace(code) || code === 61 || code === 62 || code === 47) break;
      i++;
    }
    if (i === nameStart) {
      i++;
      continue;
    }
    const attrName = source.slice(nameStart, i).toLowerCase();

    while (i < source.length && isSpace(source.charCodeAt(i))) i++;
    if (source[i] !== '=') {
      if (!(attrName in attrs)) attrs[attrName] = '';
      continue;
    }

    i++;
    while (i < source.length && isSpace(source.charCodeAt(i))) i++;
    const quote = source[i];
    let value: string;
    if (quote === '"' || quote === "'") {
      const close = source.indexOf(quote, i + 1);
      const valueEnd = close === -1 ? source.length : close;
      value = source.slice(i + 1, valueEnd);
      i = valueEnd + 1;
    } else {
      const valueStart = i;
      while (i < source.length) {
        const code = source.charCodeAt(i);
        if (isSpace(code) || code === 62) break;
        i++;
      }
      value = source.slice(valueStart, i);
    }
    if (!(attrName in attrs)) attrs[attrName] = decodeEntities(value);
  }

  return { name, attrs, selfClosing, end: source.length };
}

/**
 * Finds `</name` case-insensitively from `from`; -1 when the element never
 * closes. A regex on the original string keeps offsets exact (lower-casing
 * can change the length of some characters).
 */
function findRawTextEnd(source: string, name: string, from: number): number {
  const pattern = new RegExp(`</${name}(?![A-Za-z0-9:_.-])`, 'gi');
  pattern.lastIndex = from;
  const match = pattern.exec(source);
  return match ? match.index : -1;
}

export function parseHtml(source: string): HtmlDocument {
  const root: HtmlElement = {
    tag: '#document',
    attrs: {},
    parent: undefined,
    children: [],
    start: 0,
    end: source.length,
    contentStart: 0,
    contentEnd: source.length,
    order: -1,
  };
  const elements: HtmlElement[] = [];
  const stack: HtmlElement[] = [root];
  let i = 0;

  const closeTo = (depth: number, at: number, endOffset: number) => {
    while (stack.length > depth) {
      const open = stack.pop();
      if (!open) break;
      open.contentEnd = at;
      open.end = endOffset;
    }
  };

  while (i < source.length) {
    const lt = source.indexOf('<', i);
    if (lt === -1) break;

    // Comments, doctype, CDATA and processing instructions carry no elements.
    if (source.startsWith('<!--', lt)) {
      const close = source.indexOf('-->', lt + 4);
      i = close === -1 ? source.length : close + 3;
      continue;
    }
    if (source[lt + 1] === '!' || source[lt + 1] === '?') {
      const close = source.indexOf('>', lt + 2);
      i = close === -1 ? source.length : close + 1;
      continue;
    }

    if (source[lt + 1] === '/') {
      const nameStart = lt + 2;
      let nameEnd = nameStart;
      while (nameEnd < source.length && isNameChar(source.charCodeAt(nameEnd))) nameEnd++;
      const name = source.slice(nameStart, nameEnd).toLowerCase();
      const close = source.indexOf('>', nameEnd);
      const after = close === -1 ? source.length : close + 1;

      // Close the nearest open element of that name and everything inside it;
      // a stray end tag with no open match is ignored, as browsers do.
      for (let depth = stack.length - 1; depth > 0; depth--) {
        if (stack[depth].tag === name) {
          closeTo(depth, lt, after);
          break;
        }
      }
      i = after;
      continue;
    }

    const tag = readStartTag(source, lt + 1);
    if (!tag) {
      i = lt + 1;
      continue;
    }

    const parent = stack[stack.length - 1];
    const element: HtmlElement = {
      tag: tag.name,
      attrs: tag.attrs,
      parent,
      children: [],
      start: lt,
      end: tag.end,
      contentStart: tag.end,
      contentEnd: tag.end,
      order: elements.length,
    };
    parent.children.push(element);
    elements.push(element);

    if (RAW_TEXT_ELEMENTS.has(tag.name) && !tag.selfClosing) {
      const close = findRawTextEnd(source, tag.name, tag.end);
      const contentEnd = close === -1 ? source.length : close;
      const endTag = close === -1 ? -1 : source.indexOf('>', close);
      element.contentEnd = contentEnd;
      element.end = endTag === -1 ? source.length : endTag + 1;
      i = element.end;
      continue;
    }

    if (!VOID_ELEMENTS.has(tag.name) && !tag.selfClosing) {
      stack.push(element);
    }
    i = tag.end;
  }

  closeTo(1, source.length, source.length);
  return { source, root, elements };
}

/** The element's markup exactly as written in the source. */
export function outerHtml(doc: HtmlDocument, element: HtmlElement): string {
  return doc.source.slice(element.start, element.end);
}

/** The element's raw content (for `<style>`, `<title>`, `<script>`). */
export function innerSource(doc: HtmlDocument, element: HtmlElement): string {
  return doc.source.slice(element.contentStart, element.contentEnd);
}

/** Visible text of an element: tags dropped, entities decoded, space collapsed. */
export function textContent(doc: HtmlDocument, element: HtmlElement): string {
  const raw = innerSource(doc, element)
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ');
  return decodeEntities(raw).replace(/\s+/g, ' ').trim();
}

/** The nearest ancestor (or the element itself) that matches. */
export function closest(
  element: HtmlElement,
  predicate: (candidate: HtmlElement) => boolean,
  maxDepth = Number.POSITIVE_INFINITY
): HtmlElement | undefined {
  let current: HtmlElement | undefined = element;
  let depth = 0;
  while (current && current.tag !== '#document' && depth <= maxDepth) {
    if (predicate(current)) return current;
    current = current.parent;
    depth++;
  }
  return undefined;
}

/** All descendants of an element, in document order. */
export function descendants(element: HtmlElement): HtmlElement[] {
  const result: HtmlElement[] = [];
  const visit = (node: HtmlElement) => {
    for (const child of node.children) {
      result.push(child);
      visit(child);
    }
  };
  visit(element);
  return result;
}
