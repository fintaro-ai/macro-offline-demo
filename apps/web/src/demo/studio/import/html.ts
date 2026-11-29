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
  nbsp: '\u00a0',
  shy: '\u00ad',
  ndash: '\u2013',
  mdash: '\u2014',
  middot: '\u00b7',
  bull: '\u2022',
  hellip: '\u2026',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
  auml: '\u00e4',
  ouml: '\u00f6',
  uuml: '\u00fc',
  Auml: '\u00c4',
  Ouml: '\u00d6',
  Uuml: '\u00dc',
  szlig: '\u00df',
  eacute: '\u00e9',
  egrave: '\u00e8',
  laquo: '\u00ab',
  raquo: '\u00bb',
  bdquo: '\u201e',
  ldquo: '\u201c',
  rdquo: '\u201d',
  lsquo: '\u2018',
  rsquo: '\u2019',
  sbquo: '\u201a',
};

/** Decodes character references (`&amp;`, `&#39;`, `&#x2014;`, `&auml;`). */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;

  return text.replace(
    /&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi,
    (whole, body: string) => {
      if (body[0] === '#') {
        const isHex = body[1] === 'x' || body[1] === 'X';
        const code = Number.parseInt(
          body.slice(isHex ? 2 : 1),
          isHex ? 16 : 10
        );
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

/** An attribute value starting at `index` (quoted or bare), and the offset after it. */
function readAttributeValue(
  source: string,
  index: number
): { value: string; end: number } {
  const quote = source[index];
  if (quote === '"' || quote === "'") {
    const close = source.indexOf(quote, index + 1);
    const valueEnd = close === -1 ? source.length : close;
    return { value: source.slice(index + 1, valueEnd), end: valueEnd + 1 };
  }

  let i = index;
  while (i < source.length) {
    const code = source.charCodeAt(i);
    if (isSpace(code) || code === 62) break;
    i++;
  }
  return { value: source.slice(index, i), end: i };
}

function skipSpaces(source: string, index: number): number {
  let i = index;
  while (i < source.length && isSpace(source.charCodeAt(i))) i++;
  return i;
}

/** Reads the start tag whose name begins at `index` (just after `<`). */
function readStartTag(source: string, index: number): StartTag | undefined {
  let i = index;
  while (i < source.length && isNameChar(source.charCodeAt(i))) i++;
  if (i === index) return undefined;

  const name = source.slice(index, i).toLowerCase();
  const attrs: Record<string, string> = {};
  let selfClosing = false;

  while (i < source.length) {
    i = skipSpaces(source, i);
    const char = source[i];
    if (char === '>') return { name, attrs, selfClosing, end: i + 1 };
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

    i = skipSpaces(source, i);
    if (source[i] !== '=') {
      if (!(attrName in attrs)) attrs[attrName] = '';
      continue;
    }

    const read = readAttributeValue(source, skipSpaces(source, i + 1));
    i = read.end;
    if (!(attrName in attrs)) attrs[attrName] = decodeEntities(read.value);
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

/** Pops open elements down to `depth`, ending them at the given offsets. */
function closeTo(
  stack: HtmlElement[],
  depth: number,
  at: number,
  endOffset: number
): void {
  while (stack.length > depth) {
    const open = stack.pop();
    if (!open) break;
    open.contentEnd = at;
    open.end = endOffset;
  }
}

/** Offset after a comment, doctype, CDATA or processing instruction at `lt`, if one starts there. */
function skipNonElement(source: string, lt: number): number | undefined {
  if (source.startsWith('<!--', lt)) {
    const close = source.indexOf('-->', lt + 4);
    return close === -1 ? source.length : close + 3;
  }
  if (source[lt + 1] === '!' || source[lt + 1] === '?') {
    const close = source.indexOf('>', lt + 2);
    return close === -1 ? source.length : close + 1;
  }
  return undefined;
}

/**
 * Handles the end tag at `lt`: closes the nearest open element of that name
 * and everything inside it (a stray end tag is ignored, as browsers do).
 * Returns the offset after the tag.
 */
function readEndTag(source: string, lt: number, stack: HtmlElement[]): number {
  const nameStart = lt + 2;
  let nameEnd = nameStart;
  while (nameEnd < source.length && isNameChar(source.charCodeAt(nameEnd)))
    nameEnd++;
  const name = source.slice(nameStart, nameEnd).toLowerCase();
  const close = source.indexOf('>', nameEnd);
  const after = close === -1 ? source.length : close + 1;

  for (let depth = stack.length - 1; depth > 0; depth--) {
    if (stack[depth].tag === name) {
      closeTo(stack, depth, lt, after);
      break;
    }
  }
  return after;
}

/** Ends a raw-text element (script, style, title) at its end tag; returns the offset after it. */
function readRawText(source: string, element: HtmlElement): number {
  const close = findRawTextEnd(source, element.tag, element.contentStart);
  const endTag = close === -1 ? -1 : source.indexOf('>', close);
  element.contentEnd = close === -1 ? source.length : close;
  element.end = endTag === -1 ? source.length : endTag + 1;
  return element.end;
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

  while (i < source.length) {
    const lt = source.indexOf('<', i);
    if (lt === -1) break;

    const skipped = skipNonElement(source, lt);
    if (skipped !== undefined) {
      i = skipped;
      continue;
    }
    if (source[lt + 1] === '/') {
      i = readEndTag(source, lt, stack);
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
      i = readRawText(source, element);
      continue;
    }
    if (!VOID_ELEMENTS.has(tag.name) && !tag.selfClosing) stack.push(element);
    i = tag.end;
  }

  closeTo(stack, 1, source.length, source.length);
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
