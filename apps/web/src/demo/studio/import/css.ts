// A tolerant CSS scanner for the brand importer: style rules (with @media /
// @supports / @layer conditions and CSS nesting resolved), @font-face blocks
// and @import URLs. It never evaluates CSS; the importer only needs which
// selectors set which values.

export type CssDeclaration = {
  /** Lower-case, except custom properties, which are case-sensitive. */
  property: string;
  value: string;
  important: boolean;
};

export type CssRule = {
  selectors: readonly string[];
  declarations: readonly CssDeclaration[];
  /** Enclosing conditional at-rules, e.g. `@media (prefers-color-scheme: dark)`. */
  conditions: readonly string[];
};

export type CssFontFace = {
  family: string;
  sources: readonly string[];
  weight?: string;
  style?: string;
};

export type CssSheet = {
  rules: CssRule[];
  fontFaces: CssFontFace[];
  imports: string[];
};

// Grouping at-rules whose blocks hold more rules; any other block at-rule
// (@keyframes, @property, @page, …) is skipped.
const GROUPING_AT_RULES = new Set([
  'media',
  'supports',
  'layer',
  'container',
  'document',
  '-moz-document',
  'scope',
  'starting-style',
]);

function skipString(text: string, index: number, end: number): number {
  const quote = text[index];
  let i = index + 1;
  while (i < end) {
    const char = text[i];
    if (char === '\\') {
      i += 2;
      continue;
    }
    if (char === quote || char === '\n') return i + 1;
    i++;
  }
  return end;
}

/** Index of the first stop character outside strings, parens and brackets. */
function scanTo(
  text: string,
  index: number,
  end: number,
  stops: string
): number {
  let depth = 0;
  let i = index;
  while (i < end) {
    const char = text[i];
    if (char === '\\') {
      i += 2;
      continue;
    }
    if (char === '"' || char === "'") {
      i = skipString(text, i, end);
      continue;
    }
    if (char === '(' || char === '[') {
      depth++;
    } else if (char === ')' || char === ']') {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && stops.includes(char)) {
      return i;
    }
    i++;
  }
  return end;
}

/** Index of the `}` matching the `{` at `open`. */
function matchBrace(text: string, open: number, end: number): number {
  let depth = 0;
  let i = open;
  while (i < end) {
    const char = text[i];
    if (char === '\\') {
      i += 2;
      continue;
    }
    if (char === '"' || char === "'") {
      i = skipString(text, i, end);
      continue;
    }
    if (char === '{') {
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return end;
}

function stripComments(css: string): string {
  if (!css.includes('/*')) return css;

  let result = '';
  let i = 0;
  while (i < css.length) {
    const char = css[i];
    if (char === '"' || char === "'") {
      const close = skipString(css, i, css.length);
      result += css.slice(i, close);
      i = close;
      continue;
    }
    if (char === '/' && css[i + 1] === '*') {
      const close = css.indexOf('*/', i + 2);
      i = close === -1 ? css.length : close + 2;
      result += ' ';
      continue;
    }
    result += char;
    i++;
  }
  return result;
}

/** Splits a comma-separated list (selectors, font stacks) outside parens and strings. */
export function splitTopLevel(text: string, separator = ','): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start <= text.length) {
    const stop = scanTo(text, start, text.length, separator);
    const part = text.slice(start, stop).trim();
    if (part) parts.push(part);
    start = stop + 1;
  }
  return parts;
}

function parseDeclaration(text: string): CssDeclaration | undefined {
  const colon = scanTo(text, 0, text.length, ':');
  if (colon >= text.length) return undefined;

  const rawProperty = text.slice(0, colon).trim();
  if (!rawProperty || /[\s{}]/.test(rawProperty)) return undefined;

  let value = text.slice(colon + 1).trim();
  const important = /!\s*important\s*$/i.test(value);
  if (important) value = value.replace(/!\s*important\s*$/i, '').trim();

  const property = rawProperty.startsWith('--')
    ? rawProperty
    : rawProperty.toLowerCase();
  return { property, value, important };
}

/** Parses `prop: value; prop: value` (a style attribute or a declaration block). */
export function parseDeclarationList(text: string): CssDeclaration[] {
  const declarations: CssDeclaration[] = [];
  for (const part of splitTopLevel(text, ';')) {
    const declaration = parseDeclaration(part);
    if (declaration) declarations.push(declaration);
  }
  return declarations;
}

/** Resolves CSS nesting: `&` takes each parent selector, otherwise a descendant. */
function nestSelectors(
  parents: readonly string[] | undefined,
  selectors: readonly string[]
): string[] {
  if (!parents || parents.length === 0) return [...selectors];

  const nested: string[] = [];
  for (const parent of parents) {
    for (const selector of selectors) {
      nested.push(
        selector.includes('&')
          ? selector.replaceAll('&', parent)
          : `${parent} ${selector}`
      );
    }
  }
  return nested;
}

/** The URL of `url(x)`, `url("x")` or a bare string, without quotes. */
export function unwrapUrl(text: string): string | undefined {
  const trimmed = text.trim();
  const url = trimmed.match(/^url\(\s*(['"]?)(.*?)\1\s*\)/i);
  if (url) return url[2];

  const quoted = trimmed.match(/^(['"])(.*?)\1/);
  return quoted ? quoted[2] : undefined;
}

/** Every `url(...)` inside a value. */
export function findUrls(value: string): string[] {
  const urls: string[] = [];
  for (const match of value.matchAll(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi)) {
    if (match[2]) urls.push(match[2]);
  }
  return urls;
}

function readFontFace(block: string): CssFontFace | undefined {
  const declarations = parseDeclarationList(block);
  const family = declarations.find((d) => d.property === 'font-family');
  if (!family) return undefined;

  const src = declarations.find((d) => d.property === 'src');
  return {
    family: family.value.replace(/^['"]|['"]$/g, '').trim(),
    sources: src ? findUrls(src.value) : [],
    weight: declarations.find((d) => d.property === 'font-weight')?.value,
    style: declarations.find((d) => d.property === 'font-style')?.value,
  };
}

type ParseContext = {
  text: string;
  sheet: CssSheet;
};

/** Parses the statements between `start` and `end` (a sheet or a grouping block). */
function parseStatements(
  context: ParseContext,
  start: number,
  end: number,
  conditions: readonly string[]
): void {
  const { text } = context;
  let i = start;

  while (i < end) {
    while (i < end && (/\s/.test(text[i]) || text[i] === ';')) i++;
    if (i >= end) break;

    if (text[i] === '@') {
      i = parseAtRule(context, i, end, conditions, undefined);
      continue;
    }

    const open = scanTo(text, i, end, '{;}');
    if (open >= end || text[open] !== '{') {
      // Stray text or a declaration outside any rule.
      i = open + 1;
      continue;
    }

    const close = matchBrace(text, open, end);
    const selectors = splitTopLevel(text.slice(i, open));
    parseRuleBody(context, open + 1, close, selectors, conditions);
    i = close + 1;
  }
}

function parseAtRule(
  context: ParseContext,
  index: number,
  end: number,
  conditions: readonly string[],
  parents: readonly string[] | undefined
): number {
  const { text, sheet } = context;
  const name =
    text
      .slice(index + 1)
      .match(/^[\w-]+/)?.[0]
      .toLowerCase() ?? '';
  const preludeStart = index + 1 + name.length;
  const stop = scanTo(text, preludeStart, end, '{;');
  const prelude = text.slice(preludeStart, stop).trim();

  if (stop >= end || text[stop] === ';') {
    if (name === 'import') {
      const url = unwrapUrl(prelude);
      if (url) sheet.imports.push(url);
    }
    return stop + 1;
  }

  const close = matchBrace(text, stop, end);
  if (GROUPING_AT_RULES.has(name)) {
    const nestedConditions = [...conditions, `@${name} ${prelude}`];
    // Inside a style rule, a grouping block's declarations belong to that
    // rule's selectors (`.a { @media (…) { color: red } }`).
    if (parents) {
      parseRuleBody(context, stop + 1, close, parents, nestedConditions);
    } else {
      parseStatements(context, stop + 1, close, nestedConditions);
    }
  } else if (name === 'font-face') {
    const face = readFontFace(text.slice(stop + 1, close));
    if (face) sheet.fontFaces.push(face);
  }
  return close + 1;
}

/** A rule's block: declarations, plus nested rules and at-rules. */
function parseRuleBody(
  context: ParseContext,
  start: number,
  end: number,
  selectors: readonly string[],
  conditions: readonly string[]
): void {
  const { text, sheet } = context;
  const declarations: CssDeclaration[] = [];
  let i = start;

  while (i < end) {
    while (i < end && (/\s/.test(text[i]) || text[i] === ';')) i++;
    if (i >= end) break;

    if (text[i] === '@') {
      i = parseAtRule(context, i, end, conditions, selectors);
      continue;
    }

    const stop = scanTo(text, i, end, ';{');
    if (stop < end && text[stop] === '{') {
      const close = matchBrace(text, stop, end);
      const nested = nestSelectors(
        selectors,
        splitTopLevel(text.slice(i, stop))
      );
      parseRuleBody(context, stop + 1, close, nested, conditions);
      i = close + 1;
      continue;
    }

    const declaration = parseDeclaration(text.slice(i, stop));
    if (declaration) declarations.push(declaration);
    i = stop + 1;
  }

  if (declarations.length > 0) {
    sheet.rules.push({ selectors, declarations, conditions });
  }
}

export function parseCss(css: string): CssSheet {
  const text = stripComments(css);
  const sheet: CssSheet = { rules: [], fontFaces: [], imports: [] };
  parseStatements({ text, sheet }, 0, text.length, []);
  return sheet;
}
