/**
 * Finds English interface text on German pages.
 *
 * Two detectors, both on the text a page shows (visible text nodes,
 * placeholders, `aria-label`, `title`, `alt`):
 *
 * - `catalog`: the text is an English message of the catalog
 *   (`src/lib/i18n/locales/en`), exactly or as a template with its
 *   parameters filled in, and no German message reads the same.
 * - `sentence`: four or more words with at least two English function words
 *   and no German one. This catches text the catalog never had (hardcoded
 *   strings). The German world's content is German, so it does not trip it.
 *
 * What may stay English is listed in `i18n-allow-list.ts`, each entry with
 * its reason, and in `production-english.json`, each text with the file of
 * the release that hardcodes it.
 */
import type { PartialDictionary } from '../../../src/lib/i18n/dictionary';
import de from '../../../src/lib/i18n/locales/de';
import en from '../../../src/lib/i18n/locales/en';
import { I18N_ALLOW_LIST } from './i18n-allow-list';
import { productionEnglishSource } from './production-english';

export type EnglishFinding = {
  text: string;
  detector: 'catalog' | 'sentence';
  /** The catalog key that reads like this, when one does. */
  key?: string;
};

type Leaf = { key: string; text: string };

const GERMAN: PartialDictionary = de;

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function leaves(dictionary: Record<string, unknown>): Leaf[] {
  const found: Leaf[] = [];
  for (const [namespace, messages] of Object.entries(dictionary)) {
    if (!messages || typeof messages !== 'object') continue;
    for (const [name, message] of Object.entries(messages)) {
      const key = `${namespace}.${name}`;
      if (typeof message === 'string') {
        found.push({ key, text: normalize(message) });
      } else if (message && typeof message === 'object') {
        for (const form of Object.values(message)) {
          if (typeof form === 'string')
            found.push({ key, text: normalize(form) });
        }
      }
    }
  }
  return found;
}

const ENGLISH_LEAVES = leaves(en as Record<string, unknown>);
const GERMAN_LEAVES = leaves(GERMAN as Record<string, unknown>);

const PLACEHOLDER = /\{\{\s*\w+\s*\}\}/;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function templateRegExp(template: string): RegExp {
  const parts = template.split(/\{\{\s*\w+\s*\}\}/).map(escapeRegExp);
  return new RegExp(`^${parts.join('(.+?)')}$`);
}

/** Letters outside the placeholders: too few, and a template matches anything. */
function staticLetters(template: string): number {
  return template.replace(/\{\{\s*\w+\s*\}\}/g, '').replace(/[^\p{L}]/gu, '')
    .length;
}

const GERMAN_TEXTS = new Set(
  GERMAN_LEAVES.filter((leaf) => !PLACEHOLDER.test(leaf.text)).map(
    (leaf) => leaf.text
  )
);
const GERMAN_BY_KEY = new Map<string, string[]>();
for (const leaf of GERMAN_LEAVES) {
  GERMAN_BY_KEY.set(leaf.key, [
    ...(GERMAN_BY_KEY.get(leaf.key) ?? []),
    leaf.text,
  ]);
}
const GERMAN_TEMPLATES = GERMAN_LEAVES.filter(
  (leaf) => PLACEHOLDER.test(leaf.text) && staticLetters(leaf.text) >= 6
).map((leaf) => templateRegExp(leaf.text));

const ENGLISH_TEXTS = new Map<string, string>();
const ENGLISH_TEMPLATES: { key: string; pattern: RegExp }[] = [];
for (const leaf of ENGLISH_LEAVES) {
  // A message German words the same way (`Team`, `Name`) is not English text.
  if (GERMAN_BY_KEY.get(leaf.key)?.includes(leaf.text)) continue;
  if (PLACEHOLDER.test(leaf.text)) {
    if (staticLetters(leaf.text) >= 8) {
      ENGLISH_TEMPLATES.push({
        key: leaf.key,
        pattern: templateRegExp(leaf.text),
      });
    }
  } else if (!ENGLISH_TEXTS.has(leaf.text)) {
    ENGLISH_TEXTS.set(leaf.text, leaf.key);
  }
}

const ENGLISH_WORDS = new Set(
  'the and you your with this that for from have has will are is was were not can could would should our their there here what when where which who how all any some more most other into over after before about just only also than then them they these those its it of to in on at by an as be or if no yes do does did been being we us my me'.split(
    ' '
  )
);
const GERMAN_WORDS = new Set(
  'der die das und ist nicht mit für ein eine einen einem einer eines zu von den dem des im auf sie wird werden wurde wurden sind war waren kann können könnte soll sollen ihr ihre ihren ihrem ihrer wir uns ich mich du dich er es als auch noch nur oder aber wenn dann dass weil bei nach vor über unter zum zur aus bis durch gegen ohne um am beim vom ins hat haben hatte kein keine keinen mehr sehr hier dort heute morgen gestern bitte danke alle allen dieser diese dieses diesem diesen jetzt schon noch immer wie was wer wo warum'.split(
    ' '
  )
);

function looksLikeEnglishSentence(text: string): boolean {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}']+/u)
    .filter(Boolean);
  if (words.length < 4) return false;
  let english = 0;
  const seen = new Set<string>();
  for (const word of words) {
    if (GERMAN_WORDS.has(word) && !ENGLISH_WORDS.has(word)) return false;
    if (/[äöüß]/.test(word)) return false;
    if (ENGLISH_WORDS.has(word) && !GERMAN_WORDS.has(word) && !seen.has(word)) {
      seen.add(word);
      english += 1;
    }
  }
  return english >= 2;
}

function allowed(text: string): boolean {
  return I18N_ALLOW_LIST.some((entry) =>
    typeof entry.match === 'string'
      ? entry.match === text
      : entry.match.test(text)
  );
}

const VERDICTS = new Map<string, EnglishFinding | null>();

/**
 * The product name is shown as the applied brand's (`Kira Workspace`); the
 * catalog says `Macro`.
 */
function variants(text: string, brandName: string | undefined): string[] {
  if (!brandName || brandName === 'Macro' || !text.includes(brandName))
    return [text];
  return [text, text.replaceAll(brandName, 'Macro')];
}

function judge(
  text: string,
  brandName: string | undefined
): EnglishFinding | null {
  if (text.length < 3 || !/\p{L}{2}/u.test(text)) return null;
  if (allowed(text)) return null;
  for (const candidate of variants(text, brandName)) {
    if (GERMAN_TEXTS.has(candidate)) return null;
    // Written in English in the release's own components.
    if (productionEnglishSource(candidate)) return null;
    const exact = ENGLISH_TEXTS.get(candidate);
    if (exact) return { text, detector: 'catalog', key: exact };
  }
  // Longer texts may be a filled-in template.
  if (text.length >= 12 && text.length <= 240) {
    for (const candidate of variants(text, brandName)) {
      if (GERMAN_TEMPLATES.some((pattern) => pattern.test(candidate)))
        return null;
      const template = ENGLISH_TEMPLATES.find(({ pattern }) =>
        pattern.test(candidate)
      );
      if (template) {
        // A template's words must be English ones too: `{{name}} · {{count}}`
        // style separators match anything.
        if (
          looksLikeEnglishSentence(candidate) ||
          /\b(the|your|you|and|of|to|is|are|for)\b/i.test(candidate)
        )
          return { text, detector: 'catalog', key: template.key };
      }
    }
  }
  if (text.length <= 300 && looksLikeEnglishSentence(text))
    return { text, detector: 'sentence' };
  return null;
}

/** The English interface texts among what a German page shows. */
export function findEnglish(
  texts: readonly string[],
  brandName?: string
): EnglishFinding[] {
  const findings: EnglishFinding[] = [];
  for (const raw of texts) {
    const text = normalize(raw);
    let verdict = VERDICTS.get(text);
    if (verdict === undefined) {
      verdict = judge(text, brandName);
      VERDICTS.set(text, verdict);
    }
    if (verdict) findings.push(verdict);
  }
  return findings;
}

/** A message in `locale`, as `t()` shows it apart from the brand name. */
export function message(
  locale: 'de' | 'en',
  key: string,
  params: Record<string, string | number> = {}
): string {
  const [namespace, name] = key.split('.') as [string, string];
  const pick = (dictionary: Record<string, unknown>) =>
    (dictionary[namespace] as Record<string, unknown> | undefined)?.[name];
  const value =
    (locale === 'de' ? pick(GERMAN as Record<string, unknown>) : undefined) ??
    pick(en as Record<string, unknown>);
  const template =
    typeof value === 'string'
      ? value
      : (value as { other?: string } | undefined)?.other;
  if (!template) throw new Error(`No message ${key}`);
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, param: string) =>
    String(params[param] ?? `{{${param}}}`)
  );
}

/**
 * Texts that mean a view failed to load, in both languages: every catalog
 * message whose key says so. A page showing one of them fails.
 */
export function failureTexts(): string[] {
  const keyPattern =
    /\.(?:[a-z]\w*)?(?:loadFailed|LoadFailed|loadError|LoadError|failedToLoad|FailedToLoad|couldNotLoad|CouldNotLoad|couldntLoad|CouldntLoad|errorTitle|ErrorTitle|somethingWentWrong|SomethingWentWrong|pageLoadFailed|sectionUnavailable)$/;
  const texts = new Set<string>([
    'Something went terribly wrong',
    "Whoops! It doesn't look like a file exists at this link.",
  ]);
  for (const leaf of [...ENGLISH_LEAVES, ...GERMAN_LEAVES]) {
    if (
      keyPattern.test(leaf.key) &&
      !PLACEHOLDER.test(leaf.text) &&
      leaf.text.length >= 12
    )
      texts.add(leaf.text);
  }
  return [...texts];
}
