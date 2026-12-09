/**
 * Text matching for what a person types into the kit (the pilot's task
 * field, the toolbar's command field): one normal form for English and
 * German, so case, umlauts and punctuation never decide a match. Pure.
 */

/** Umlauts and ß in their two-letter spelling, so both spellings meet. */
const TRANSLITERATION: Readonly<Record<string, string>> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  ß: 'ss',
};

/**
 * `text` in its normal form: lower case, umlauts written out (ä is ae), other
 * accents dropped, every run of other characters one space, trimmed.
 * "Posteingang aufräumen" and "posteingang  AUFRAEUMEN!" are the same text.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[äöüß]/g, (letter) => TRANSLITERATION[letter] ?? letter)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The words of `text` in its normal form. */
export function wordsOf(text: string): string[] {
  const normal = normalizeText(text);
  return normal === '' ? [] : normal.split(' ');
}

/**
 * Whether the words of a text hold `pattern` (already in normal form): a
 * word that is the pattern, or, for a pattern ending in `*`, one that starts
 * with it ("woche*" meets "wochenplan"). A pattern of several words
 * ("inbox zero") meets the same words in a row.
 */
export function holdsPattern(
  words: readonly string[],
  pattern: string
): boolean {
  const prefix = pattern.endsWith('*');
  const parts = (prefix ? pattern.slice(0, -1) : pattern).split(' ');
  const last = parts.length - 1;
  for (let at = 0; at + last < words.length; at += 1) {
    const fits = parts.every((part, offset) => {
      const word = words[at + offset];
      if (word === undefined) return false;
      return offset === last && prefix ? word.startsWith(part) : word === part;
    });
    if (fits) return true;
  }
  return false;
}
