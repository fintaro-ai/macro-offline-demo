/**
 * The interface languages a request can name ("auf Französisch", "in
 * Japanese", "en español"): Macro's own list, each by its own name, its
 * English and German name and its name in the interface language. Pure:
 * the interface language is passed in.
 */
import { LANGUAGES, type Language } from '@app/lib/i18n/languages';
import type { Choice } from '../core/catalogue';

/** The language a variant is also called by alone ("Chinese", "Portuguese"). */
const BASE_LANGUAGE: Partial<Record<Language, string>> = {
  'zh-Hans': 'zh',
  'pt-PT': 'pt',
  nb: 'no',
};

/** Adjectives people use beside the names ("die deutsche Version"). */
const EXTRA_NAMES: Partial<Record<Language, readonly string[]>> = {
  de: ['deutsche'],
  en: ['englische'],
};

function displayName(code: string, inLanguage: string): string | undefined {
  try {
    return new Intl.DisplayNames([inLanguage], { type: 'language' }).of(code);
  } catch {
    return undefined;
  }
}

/** Every interface language, named every way a request may call it. */
export function languageChoices(interfaceLanguage: string): Choice[] {
  const namers = [...new Set(['en', 'de', interfaceLanguage])];
  return LANGUAGES.map(({ code, nativeName }) => {
    const base = BASE_LANGUAGE[code];
    const names = new Set<string>([nativeName, ...(EXTRA_NAMES[code] ?? [])]);
    for (const namer of namers) {
      for (const tag of base ? [code, base] : [code]) {
        const name = displayName(tag, namer);
        // An unknown tag comes back as itself; that is no name.
        if (name && name.toLowerCase() !== tag.toLowerCase()) names.add(name);
      }
    }
    return { id: code, label: nativeName, names: [...names] };
  });
}
