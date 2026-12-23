import { interfaceLanguage } from '@app/lib/i18n';

/** A property's name within a phrase: lowercase, but German keeps its nouns. */
export function propertyNameInPhrase(name: string): string {
  return interfaceLanguage() === 'de' ? name : name.toLowerCase();
}
