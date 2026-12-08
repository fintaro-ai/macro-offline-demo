/**
 * The contract every UI kit keeps, checked for each registered variant and
 * its kit folder (`variants/<kit>/`), plus the shared `kit/` folder: a
 * shell, its texts in English and German, a README with the required
 * sections, styles scoped under the kit's root, nothing loaded from
 * outside the page, no raster files and no imports from another kit.
 * `kit-check.ts` is the browser half.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import { describe, expect, it } from 'vitest';
import { KIT_README_HEADINGS } from './kit/contract';
import { VARIANTS } from './registry';
import { SHELLS, shellOf } from './shells';

const VARIANTS_DIR = resolve(__dirname);
const SHARED_DIR = join(VARIANTS_DIR, 'kit');

/**
 * The selectors a kit's styles hang under. A kit scopes its page styles
 * under `[data-kit='<kit>']` (`KitRoot` sets it) and its window chrome in
 * the frame under `[data-kit-float][data-kit='<kit>']`. Warmthunder, the
 * first kit, keeps its own root attributes.
 */
const SCOPE_EXCEPTIONS: Readonly<Record<string, readonly string[]>> = {
  warmthunder: ['[data-wt-root]', '[data-wt-native-window]'],
};

function scopeRoots(kit: string): readonly string[] {
  return (
    SCOPE_EXCEPTIONS[kit] ?? [`[data-kit='${kit}']`, `[data-kit="${kit}"]`]
  );
}

const SHARED_ROOTS = ['[data-kit-float]'];

const RASTER = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.bmp',
  '.ico',
]);

/** Hosts a source may name: the demo's placeholder domain, SVG's namespace. */
const ALLOWED_HOSTS = ['demo.invalid', 'www.w3.org'];

const KITS = [...new Set(Object.values(SHELLS).map((shell) => shell.kit))];

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });
}

function isTest(path: string): boolean {
  return /\.(test|spec)\.tsx?$/.test(path);
}

function sources(dir: string): string[] {
  return filesIn(dir).filter(
    (path) => /\.(tsx?|css)$/.test(path) && !isTest(path)
  );
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Splits a selector list at the commas outside parentheses. */
function splitSelectors(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of list) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/**
 * The selectors of a style sheet's style rules, at the top level and inside
 * `@media`, `@supports`, `@container`, `@layer` and `@scope`; rules nested in
 * a style rule inherit its scope, and `@keyframes` and `@font-face` hold no
 * selectors.
 */
function cssSelectors(css: string): string[] {
  const selectors: string[] = [];
  const stack: Array<'group' | 'style' | 'skip'> = [];
  let prelude = '';
  for (const char of stripComments(css)) {
    if (char === '{') {
      const text = prelude.trim();
      const parent = stack.at(-1);
      if (parent === 'style' || parent === 'skip') {
        stack.push('skip');
      } else if (text.startsWith('@')) {
        stack.push(
          /^@(media|supports|container|layer|scope)\b/.test(text)
            ? 'group'
            : 'skip'
        );
      } else {
        stack.push('style');
        selectors.push(...splitSelectors(text));
      }
      prelude = '';
    } else if (char === '}') {
      stack.pop();
      prelude = '';
    } else if (char === ';') {
      prelude = '';
    } else {
      prelude += char;
    }
  }
  return selectors;
}

/**
 * A selector with the arguments of its `:not()` and `:has()` emptied: a root
 * named there does not scope the rule (`.x:not([data-a])` styles the page).
 */
function withoutNegations(selector: string): string {
  let out = '';
  let index = 0;
  while (index < selector.length) {
    const match = /^:(not|has)\(/.exec(selector.slice(index));
    if (!match) {
      out += selector[index];
      index += 1;
      continue;
    }
    out += `:${match[1]}()`;
    index += match[0].length;
    let depth = 1;
    while (index < selector.length && depth > 0) {
      if (selector[index] === '(') depth += 1;
      if (selector[index] === ')') depth -= 1;
      index += 1;
    }
  }
  return out;
}

/** The compounds of a selector, split at its combinators, outside brackets. */
function compounds(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of selector) {
    if (char === '(' || char === '[') depth += 1;
    if (char === ')' || char === ']') depth -= 1;
    if (depth === 0 && /[\s>+~]/.test(char)) {
      if (current) parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Whether `selector` hangs under `root`: the root sits, outside `:not()` and
 * `:has()`, in a compound that is the subject or an ancestor of it (only
 * descendant and child combinators follow it). The root's attribute is
 * matched whole, so `[data-a]` is not `[data-a-x]`; a root without a value
 * also scopes `[data-a='b']`.
 */
function scopedUnder(selector: string, root: string): boolean {
  const valueless = /^\[[\w-]+\]$/.test(root);
  const pattern = valueless
    ? new RegExp(`${escapeRegExp(root.slice(0, -1))}(?=[\\]=~|^$*\\s])`)
    : new RegExp(escapeRegExp(root));
  const bare = withoutNegations(selector);
  const parts = compounds(bare);
  const at = parts.findIndex((part) => pattern.test(part));
  if (at < 0) return false;
  let tail = bare;
  for (const part of parts.slice(0, at + 1))
    tail = tail.slice(tail.indexOf(part) + part.length);
  // The combinator right after the root's compound: a sibling one points
  // past the root; later ones join elements inside it.
  return !/^\s*[+~]/.test(tail);
}

function unscoped(css: string, roots: readonly string[]): string[] {
  return cssSelectors(css).filter(
    (selector) => !roots.some((root) => scopedUnder(selector, root))
  );
}

/** What a style sheet would load from outside the page. */
function remoteCss(css: string): string[] {
  const text = stripComments(css);
  const found: string[] = [];
  for (const match of text.matchAll(/@import\b[^;]*/g)) found.push(match[0]);
  const rules = text.replace(/@import\b[^;]*;?/g, '');
  for (const match of rules.matchAll(/url\(\s*(['"]?)([^'")]*)\1\s*\)/g)) {
    const target = match[2];
    if (!target.startsWith('data:') && !target.startsWith('#'))
      found.push(match[0]);
  }
  return found;
}

function externalUrls(source: string): string[] {
  return [...source.matchAll(/https?:\/\/([^/\s'"`)]+)[^\s'"`)]*/g)]
    .filter((match) => !ALLOWED_HOSTS.includes(match[1]))
    .map((match) => match[0]);
}

/** The relative modules a source imports, resolved to paths. */
function relativeImports(path: string, source: string): string[] {
  const specifiers = [
    ...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g),
    ...source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g),
    ...source.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm),
  ].map((match) => match[1]);
  return specifiers
    .filter((specifier) => specifier.startsWith('.'))
    .map((specifier) => resolve(dirname(path), specifier));
}

function inside(path: string, dir: string): boolean {
  return path === dir || path.startsWith(dir + sep);
}

/** Imports from a kit folder other than `own`, as `file → target`. */
function foreignKitImports(dir: string, own: string | undefined): string[] {
  const others = KITS.filter((kit) => kit !== own).map((kit) =>
    join(VARIANTS_DIR, kit)
  );
  return sources(dir)
    .filter((path) => /\.tsx?$/.test(path))
    .flatMap((path) =>
      relativeImports(path, readFileSync(path, 'utf8'))
        .filter((target) => others.some((other) => inside(target, other)))
        .map(
          (target) =>
            `${relative(VARIANTS_DIR, path)} → ${relative(VARIANTS_DIR, target)}`
        )
    );
}

function messageAt(
  dictionary: unknown,
  key: string
): string | object | undefined {
  let node: unknown = dictionary;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' || (node && typeof node === 'object')
    ? (node as string | object)
    : undefined;
}

/** The message namespaces (`demoVariants`, `demo`, `nav`, …). */
const NAMESPACES = new Set(Object.keys(en));

/** A file name that reads like a key (`'tabs.ts'`), which names no text. */
const SOURCE_FILE = /^(tsx?|css|md|json)$/;

/**
 * The message keys a folder names in full, as string literals: any
 * `<namespace>.<key>` whose namespace is one of `en`'s, less file names.
 */
function keysUsed(dir: string): string[] {
  const keys = new Set<string>();
  for (const path of sources(dir)) {
    const source = readFileSync(path, 'utf8');
    for (const match of source.matchAll(
      /['"`]([A-Za-z][A-Za-z0-9]*)\.([A-Za-z0-9_.]+)['"`]/g
    ))
      if (NAMESPACES.has(match[1]) && !SOURCE_FILE.test(match[2]))
        keys.add(`${match[1]}.${match[2]}`);
  }
  return [...keys].sort();
}

function missingTexts(dir: string): string[] {
  return keysUsed(dir).flatMap((key) => [
    ...(messageAt(en, key) === undefined ? [`en ${key}`] : []),
    ...(messageAt(de, key) === undefined ? [`de ${key}`] : []),
  ]);
}

/** The `##` headings of a README, in order. */
function headings(readme: string): string[] {
  return [...readme.matchAll(/^## (.+)$/gm)].map((match) =>
    match[1].replace(/\s*\(.*\)\s*$/, '').trim()
  );
}

describe('the CSS selector reader', () => {
  it('reads style rules at the top and in groups, not in keyframes or nesting', () => {
    const css = `
      /* a { } */
      @import url('x.css');
      [data-a] .b, [data-a]:is(.c, .d) > e { color: red; }
      @media (max-width: 700px) { [data-a] .f { top: 0; } }
      @keyframes spin { from { opacity: 0; } to { opacity: 1; } }
      @font-face { font-family: X; src: url(data:font/woff2;base64,AA); }
      [data-a] .g { & .h { color: blue; } }
      .loose { color: green; }
    `;
    expect(cssSelectors(css)).toEqual([
      '[data-a] .b',
      '[data-a]:is(.c, .d) > e',
      '[data-a] .f',
      '[data-a] .g',
      '.loose',
    ]);
    expect(unscoped(css, ['[data-a]'])).toEqual(['.loose']);
    expect(
      unscoped(
        `
          .x:not([data-a]) { color: red; }
          body:has([data-a]) .y { color: red; }
          [data-a-x] .z { color: red; }
          [data-a] + .sibling, [data-a] ~ .later { color: red; }
          [data-a='on'] .w, [data-b] [data-a] > .v { color: red; }
          [data-a] li:nth-child(2n+1), [data-a] .row + .row { color: red; }
        `,
        ['[data-a]']
      )
    ).toEqual([
      '.x:not([data-a])',
      'body:has([data-a]) .y',
      '[data-a-x] .z',
      '[data-a] + .sibling',
      '[data-a] ~ .later',
    ]);
    expect(
      unscoped("[data-kit='x'] .a, [data-kit='xy'] .b { top: 0; }", [
        "[data-kit='x']",
      ])
    ).toEqual(["[data-kit='xy'] .b"]);
    expect(remoteCss(css)).toEqual(["@import url('x.css')"]);
  });
});

describe('UI kit variants', () => {
  it('have ids a link can carry and one entry each', () => {
    const ids = VARIANTS.map((variant) => variant.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]{2,23}$/);
  });

  for (const variant of VARIANTS) {
    describe(variant.id, () => {
      it('has a shell, kit and layout, and its kit has a folder', () => {
        const shell = shellOf(variant.id);
        expect(shell, `shells.ts has no entry for ${variant.id}`).toBeDefined();
        expect(existsSync(join(VARIANTS_DIR, shell?.kit ?? ''))).toBe(true);
      });

      it('names itself in English and German', () => {
        for (const key of [variant.nameKey, variant.hintKey]) {
          expect(messageAt(en, key), `en ${key}`).toBeTypeOf('string');
          expect(messageAt(de, key), `de ${key}`).toBeTypeOf('string');
        }
      });
    });
  }
});

describe('UI kit folders', () => {
  for (const kit of KITS) {
    const dir = join(VARIANTS_DIR, kit);

    describe(kit, () => {
      it('has a README with every required section and no TODO left', () => {
        const readme = readFileSync(join(dir, 'README.md'), 'utf8');
        const found = headings(readme);
        const required = KIT_README_HEADINGS.filter((heading) =>
          found.includes(heading)
        );
        expect(required).toEqual([...KIT_README_HEADINGS]);
        // In the contract's order.
        expect(
          found.filter((heading) =>
            (KIT_README_HEADINGS as readonly string[]).includes(heading)
          )
        ).toEqual([...KIT_README_HEADINGS]);
        expect(readme).not.toContain('TODO(kit)');
      });

      it('has every text it names in English and German', () => {
        expect(keysUsed(dir).length).toBeGreaterThan(0);
        expect(missingTexts(dir)).toEqual([]);
      });

      it('scopes its styles under its root and loads nothing remote', () => {
        for (const path of sources(dir).filter((file) =>
          file.endsWith('.css')
        )) {
          const css = readFileSync(path, 'utf8');
          expect(unscoped(css, scopeRoots(kit)), path).toEqual([]);
          expect(remoteCss(css), path).toEqual([]);
        }
      });

      it('names no host outside the page and ships no raster file', () => {
        for (const path of sources(dir))
          expect(externalUrls(readFileSync(path, 'utf8')), path).toEqual([]);
        expect(
          filesIn(dir).filter((path) => RASTER.has(extname(path).toLowerCase()))
        ).toEqual([]);
      });

      it('imports nothing from another kit', () => {
        expect(foreignKitImports(dir, kit)).toEqual([]);
      });
    });
  }
});

describe('the shared kit folder', () => {
  it('has every text it names in English and German', () => {
    expect(keysUsed(SHARED_DIR).length).toBeGreaterThan(0);
    expect(missingTexts(SHARED_DIR)).toEqual([]);
  });

  it('imports from no kit', () => {
    expect(foreignKitImports(SHARED_DIR, undefined)).toEqual([]);
  });

  it('scopes its styles, names no outside host and ships no raster file', () => {
    for (const path of sources(SHARED_DIR)) {
      const source = readFileSync(path, 'utf8');
      expect(externalUrls(source), path).toEqual([]);
      if (path.endsWith('.css')) {
        expect(unscoped(source, SHARED_ROOTS), path).toEqual([]);
        expect(remoteCss(source), path).toEqual([]);
      }
    }
    expect(
      filesIn(SHARED_DIR).filter((path) =>
        RASTER.has(extname(path).toLowerCase())
      )
    ).toEqual([]);
  });
});
