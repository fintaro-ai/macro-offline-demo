/**
 * The words of the translated command keywords (`demoAgentCommands.*`): a
 * request is matched against the message in the interface language, in
 * English and in German, so a visitor can always fall back to either. The
 * German messages load with the agent; until then English and the interface
 * language answer.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import {
  lookupMessage,
  type PartialDictionary,
} from '@app/lib/i18n/dictionary';
import en from '@app/lib/i18n/locales/en';
import type { PhraseLookup } from '../core/matcher';

/** The synonyms of one message, split at `|`, without empty ones. */
export function splitPhrases(message: string | undefined): string[] {
  if (!message) return [];
  return message
    .split('|')
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase.length > 0);
}

/**
 * Looks a keyword up in each of `dictionaries` (the interface language's
 * first) and joins their synonyms. Pure, for tests and the runtime alike.
 */
export function phraseLookup(
  dictionaries: readonly (PartialDictionary | undefined)[]
): PhraseLookup {
  return (key) => {
    const phrases = new Set<string>();
    for (const dictionary of dictionaries) {
      if (!dictionary) continue;
      const message = lookupMessage(dictionary, key);
      if (typeof message === 'string') {
        for (const phrase of splitPhrases(message)) phrases.add(phrase);
      }
    }
    return [...phrases];
  };
}

let german: PartialDictionary | undefined;
let loadingGerman: Promise<void> | undefined;

/** Loads the German keywords once; the agent starts it when it is created. */
export function loadGermanPhrases(): Promise<void> {
  loadingGerman ??= (async () => {
    try {
      german = (await import('@app/lib/i18n/locales/de')).default;
    } catch (error) {
      // Without them requests match in English and the interface language.
      console.warn('[demo] the German command words did not load', error);
      loadingGerman = undefined;
    }
  })();
  return loadingGerman;
}

/** The phrases of `key` right now: interface language, English, German. */
export const commandPhrases: PhraseLookup = (key: TranslationKey) => {
  const fallback = phraseLookup([en, german])(key);
  const current = splitPhrases(t(key));
  return [...new Set([...current, ...fallback])];
};
