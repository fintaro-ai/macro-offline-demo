/**
 * For tests: the command keywords in English and German, as a visitor with
 * either interface language gets them (`phrases.ts`).
 */
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import { phraseLookup } from './phrases';

export const TEST_PHRASES = phraseLookup([en, de]);
