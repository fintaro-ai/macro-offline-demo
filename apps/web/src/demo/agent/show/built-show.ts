/**
 * A show in German and English with the app's own texts, for its tests: over
 * an empty store and without a page (`core/quality.ts` reads it).
 */
import {
  formatMessage,
  lookupMessage,
  type TranslationParams,
} from '../../../lib/i18n/dictionary';
import de from '../../../lib/i18n/locales/de';
import en from '../../../lib/i18n/locales/en';
import { DemoStore } from '../../store/store';
import type { ScriptContext } from '../core/script';
import { FINTARO_PERSONA } from '../persona/persona';
import type { BuiltShow } from './core/quality';
import { buildShow, type Localized, type Show } from './define';
import { buildLesson } from './practice/lesson';
import { spokenLines } from './spoken-lines';

function contextIn(language: keyof Localized): ScriptContext {
  const dictionary = { de, en }[language];
  const t: ScriptContext['t'] = (key, params?: TranslationParams) => {
    const message = lookupMessage(dictionary, key);
    return formatMessage(typeof message === 'string' ? message : key, params);
  };
  return {
    locale: language,
    language,
    touch: false,
    t,
    worldT: t,
    text: (choice) => choice[language],
    store: new DemoStore(language),
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(2026, 11, 17, 9, 5),
    persona: FINTARO_PERSONA,
  };
}

/** What a voice sheet of the show has to hold. */
export function linesOf(show: Show, language: keyof Localized) {
  return spokenLines(contextIn(language), show);
}

export function builtShow(show: Show): BuiltShow {
  const inLanguage = (language: keyof Localized) => ({
    played: buildShow(contextIn(language), show),
    lesson: buildLesson(contextIn(language), show),
  });
  return { show, de: inLanguage('de'), en: inLanguage('en') };
}
