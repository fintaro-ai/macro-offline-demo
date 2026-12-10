/**
 * The language of the demo world the workspace shell runs in. The backend's
 * texts are German; the few places where the English interface would show
 * them (the dashboard's tiles and greeting, the team's status lines) are
 * given in English too, picked here.
 */
import { getDemoStore } from '../../../store/current';

/** Whether the loaded demo world is the English one. */
export function englisch(): boolean {
  try {
    return getDemoStore().locale === 'en';
  } catch {
    // Without a store (a unit test of a pure function) the texts stay German.
    return false;
  }
}

/** `de` in the German world, `en` in the English one. */
export function sprache(de: string, en: string): string {
  return englisch() ? en : de;
}

/**
 * `text` with each German phrase of `woerter` that stands alone between
 * double quotes (a dashboard program's titles) in English, in the English
 * world; the text itself in the German one.
 */
export function inEnglisch(
  text: string,
  woerter: Readonly<Record<string, string>>
): string {
  if (!englisch()) return text;
  return text.replace(/"((?:[^"\\]|\\.)*)"/g, (whole, inner: string) => {
    const hit = woerter[inner];
    if (hit !== undefined) return JSON.stringify(hit);
    const prefix = /^(Übersicht) (.*)$/.exec(inner);
    return prefix ? JSON.stringify(`Overview ${prefix[2]}`) : whole;
  });
}
