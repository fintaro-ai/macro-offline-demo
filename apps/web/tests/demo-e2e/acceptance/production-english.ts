/**
 * English text the release itself hardcodes. The demo's main interface is
 * the production build unchanged, and that build passes only part of its
 * text through the message catalog; the rest is written in English in the
 * components, so no German can apply to it without patching the app.
 *
 * `production-english.json` lists each such text with the source file that
 * hardcodes it, which is its justification: the text is allowed on German
 * pages exactly as long as that file still contains it. Regenerate it from
 * the findings of a pages or crawl run:
 *
 *   bun tests/demo-e2e/acceptance/production-english.ts <out dir> [more…]
 *
 * A finding whose text is not in the app's source (composed at run time, or
 * from the demo's own data) is not added and keeps failing, to be fixed in
 * the demo or listed by hand in `i18n-allow-list.ts`.
 */
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';

const WEB_ROOT = resolve(import.meta.dir, '../../..');
const LIST_FILE = join(import.meta.dir, 'production-english.json');

export type ProductionEnglish = {
  /** The text as a page shows it, with `Macro` for the product name. */
  text: string;
  /** The file of the release that hardcodes it. */
  source: string;
};

function load(): ProductionEnglish[] {
  if (!existsSync(LIST_FILE)) return [];
  return JSON.parse(readFileSync(LIST_FILE, 'utf8')) as ProductionEnglish[];
}

const LISTED = new Map(load().map((entry) => [entry.text, entry.source]));

/** The file that hardcodes `text`, when the list has it. */
export function productionEnglishSource(text: string): string | undefined {
  return LISTED.get(text);
}

export function productionEnglishList(): ProductionEnglish[] {
  return [...LISTED].map(([text, source]) => ({ text, source }));
}

// --- Generator ----------------------------------------------------------------

/** Source the release ships, without the catalog, tests and the demo layer. */
function* sourceFiles(directory: string): Generator<string> {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    const local = relative(WEB_ROOT, path);
    if (
      name === 'node_modules' ||
      name === 'generated' ||
      local === 'src/demo' ||
      local === 'src/lib/i18n/locales' ||
      /(^|\/)(tests?|browser-test|__tests__|fixtures)$/.test(local)
    )
      continue;
    if (statSync(path).isDirectory()) yield* sourceFiles(path);
    else if (
      /\.(tsx?|json)$/.test(name) &&
      !/\.(test|spec|e2e|docs|stories)\./.test(name) &&
      !/^fixture/.test(name) &&
      !/(^|\/)(debug|internal)\//.test(local)
    )
      yield path;
  }
}

/** How a literal reads once JSX whitespace, entities and escapes are gone. */
function flatten(source: string): string {
  return source
    .replace(/\{' '\}|\{" "\}/g, ' ')
    .replace(/&apos;|&#39;|\\'/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * Whether a source file writes `text` as interface text. A long text only
 * has to be in the file; a short one (a word or two also turn up inside
 * identifiers and comments) has to be a whole string literal or JSX text.
 */
function holds(source: string, text: string): boolean {
  if (text.length >= 24) return source.includes(text);
  let from = source.indexOf(text);
  while (from >= 0) {
    const before = source.slice(Math.max(0, from - 2), from);
    const after = source.slice(from + text.length, from + text.length + 2);
    if (/['"`>]\s?$/.test(before) && /^\s?['"`<{]/.test(after)) return true;
    from = source.indexOf(text, from + 1);
  }
  return false;
}

/**
 * Home's section titles follow the clock (`home-date-buckets.ts`), so one
 * run meets only some of them. All are looked up in the source like any
 * finding, so the list does not depend on the hour of the run.
 */
const CLOCK_DEPENDENT = [
  'Last few minutes',
  'Last hour',
  'This evening',
  'This afternoon',
  'This morning',
  'Earlier today',
  'Yesterday',
  'Last 7 days',
  'Earlier this month',
  'Last month',
  'Older',
];

function readFindings(directories: string[]): Set<string> {
  const texts = new Set<string>();
  const add = (finding: { text?: string } | undefined) => {
    if (finding?.text) texts.add(finding.text);
  };
  for (const directory of directories) {
    for (const name of readdirSync(directory)) {
      if (!/^(pages|crawl)-.*-de\.jsonl$/.test(name)) continue;
      for (const line of readFileSync(join(directory, name), 'utf8').split(
        '\n'
      )) {
        if (!line.trim()) continue;
        try {
          const item = JSON.parse(line) as {
            english?: { text?: string }[];
            controls?: { english?: { text?: string }[] }[];
          };
          for (const finding of item.english ?? []) add(finding);
          for (const control of item.controls ?? [])
            for (const finding of control.english ?? []) add(finding);
        } catch {
          // A line cut off by a kill.
        }
      }
    }
  }
  return texts;
}

function generate(directories: string[], brandName: string): void {
  const found = readFindings(directories);
  // Entries whose file still has the text stay, also when this run did not
  // meet them (a run of one device or of a few pages).
  const wanted = new Set([...LISTED.keys(), ...CLOCK_DEPENDENT, ...found]);
  const files = [...sourceFiles(join(WEB_ROOT, 'src'))].map((path) => ({
    path: relative(WEB_ROOT, path),
    text: flatten(readFileSync(path, 'utf8')),
  }));
  const entries: ProductionEnglish[] = [];
  const missing: string[] = [];
  for (const shown of [...wanted].sort()) {
    const text = shown.replaceAll(brandName, 'Macro');
    const variants = [
      text,
      text.replaceAll('’', "'"),
      text.replaceAll("'", '’'),
      text.replace(/…$/, '...'),
    ];
    const known = LISTED.get(text);
    const candidates = known
      ? [
          ...files.filter((file) => file.path === known),
          ...files.filter((file) => file.path !== known),
        ]
      : files;
    const file = candidates.find((candidate) =>
      variants.some((variant) => holds(candidate.text, variant))
    );
    if (file) entries.push({ text, source: file.path });
    else if (found.has(shown)) missing.push(shown);
  }
  const unique = [
    ...new Map(entries.map((entry) => [entry.text, entry])).values(),
  ];
  writeFileSync(LIST_FILE, `${JSON.stringify(unique, null, 2)}\n`);
  console.log(
    `${unique.length} texts hardcoded by the release (${unique.length - LISTED.size} new), ${missing.length} findings not in the source:`
  );
  for (const text of missing) console.log(`  ${text}`);
}

if (import.meta.main) {
  const directories = process.argv
    .slice(2)
    .filter((arg) => !arg.startsWith('--'));
  if (!directories.length) {
    console.error(
      'usage: bun tests/demo-e2e/acceptance/production-english.ts <out dir> [more…] [--brand=Kira]'
    );
    process.exit(2);
  }
  const brand =
    process.argv
      .find((arg) => arg.startsWith('--brand='))
      ?.slice('--brand='.length) ?? 'Kira';
  generate(directories, brand);
}
