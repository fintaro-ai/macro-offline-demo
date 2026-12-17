import { interfaceLanguage, Language } from '@app/lib/i18n';

/**
 * A dashboard text of the demo extension that has no message in the locales
 * yet: German in the German interface, English in every other one.
 */
export function tr(de: string, en: string): string {
  return interfaceLanguage() === Language.de ? de : en;
}
