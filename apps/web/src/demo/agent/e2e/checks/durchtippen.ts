/**
 * The check of the typing tour (`scripts/durchtippen.ts`): the pass ends at
 * the customer's page, with the note it typed last in the discussion. The
 * items of the other areas are asserted by the chapter's own steps.
 */
import {
  type ChapterCheck,
  type CheckGroup,
  type Locale,
  route,
  shows,
} from '../check';

const NOTE: Record<Locale, string> = {
  de: 'Liefertermin bestätigt, Unterlagen gehen morgen raus.',
  en: 'Delivery date confirmed, the documents go out tomorrow.',
};

const chapters: Record<string, ChapterCheck> = {
  durchtippen: async (page, locale) => {
    if (!/\/company\/[^/]+$/.test(route(page))) {
      return `the route is ${route(page)}`;
    }
    return (await shows(page, NOTE[locale]))
      ? undefined
      : 'the typed note at the customer is missing';
  },
};

export const checks: CheckGroup = { chapters };
