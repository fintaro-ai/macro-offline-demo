/**
 * Shorthand in the seeded Markdown, expanded when a document's content is
 * built: `@lena` (a person mention), `[[doc:roadmap-2027]]` (a document
 * mention), `{{date:+3}}` (a date chip, days from now) and `{{d:-2}}` (a
 * plain date in the locale's format).
 */
import type { DemoLocale } from '../../store/types';
import { DEMO_PEOPLE } from '../world';

export type MarkupContext = {
  locale: DemoLocale;
  now: Date;
  /** A seeded document's id and name by its key. */
  document(key: string): { id: string; name: string; blockName: string } | undefined;
  /** An image document (`doc:<key>`) and the URL its bytes load from. */
  image?(key: string): { id: string; url: string } | undefined;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function dayOffset(now: Date, days: number): Date {
  const date = new Date(now.getTime() + days * DAY_MS);
  // Weekend dates move to the Monday after, as plans would.
  const weekday = date.getDay();
  if (weekday === 6) return new Date(date.getTime() + 2 * DAY_MS);
  if (weekday === 0) return new Date(date.getTime() + DAY_MS);
  return date;
}

function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatDay(locale: DemoLocale, date: Date): string {
  return new Intl.DateTimeFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function shortDay(locale: DemoLocale, date: Date): string {
  return new Intl.DateTimeFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function personMention(key: string): string {
  const person = DEMO_PEOPLE.find((candidate) => candidate.key === key);
  if (!person) return `@${key}`;
  return `<m-user-mention>${JSON.stringify({
    userId: person.userId,
    email: person.email,
    displayName: person.name,
  })}</m-user-mention>`;
}

export function expandMarkup(markdown: string, context: MarkupContext): string {
  return markdown
    .replace(/\{\{date:([+-]?\d+)\}\}/g, (_match, offset: string) => {
      const date = dayOffset(context.now, Number(offset));
      return `<m-date-mention>${JSON.stringify({
        date: isoDay(date),
        displayFormat: formatDay(context.locale, date),
      })}</m-date-mention>`;
    })
    .replace(/\{\{mon:([+-]?\d+)\}\}/g, (_match, weeks: string) => {
      // The most recent Monday (today on a Monday), moved by whole weeks.
      const back = (context.now.getDay() + 6) % 7;
      const monday = new Date(
        context.now.getTime() - back * DAY_MS + Number(weeks) * 7 * DAY_MS
      );
      return formatDay(context.locale, monday);
    })
    .replace(/\{\{d:([+-]?\d+)\}\}/g, (_match, offset: string) =>
      shortDay(context.locale, dayOffset(context.now, Number(offset)))
    )
    .replace(/\{\{dl:([+-]?\d+)\}\}/g, (_match, offset: string) =>
      formatDay(context.locale, dayOffset(context.now, Number(offset)))
    )
    .replace(/\{\{img:([a-z0-9-]+)\|([^}]*)\}\}/g, (match, key: string, alt: string) => {
      const doc = context.image?.(key);
      if (!doc) return match;
      return `<m-image>${JSON.stringify({
        url: doc.url,
        alt,
        srcType: 'dss',
        id: doc.id,
        width: 1600,
        height: 1000,
        scale: 1,
      })}</m-image>`;
    })
    .replace(/\[\[doc:([a-z0-9-]+)\]\]/g, (match, key: string) => {
      const doc = context.document(key);
      if (!doc) return match;
      return `<m-document-mention>${JSON.stringify({
        documentId: doc.id,
        blockName: doc.blockName,
        documentName: doc.name,
      })}</m-document-mention>`;
    })
    .replace(/(^|[\s(„"])@([a-z]+)\b/g, (match, lead: string, key: string) =>
      DEMO_PEOPLE.some((person) => person.key === key)
        ? `${lead}${personMention(key)}`
        : match
    );
}
