/**
 * The text a tool answers with: a first line that says what was found, then
 * one line per item as `label: value` pairs. Agents read it as it is; Chrome
 * asks for about 1.5K characters per answer, so long values are cut. Pure.
 */
import {
  isoDate,
  utcToLocal,
} from '../handlers/calendar-contacts-crm/shared/time';

/** One item: its pairs in reading order; empty values are left out. */
export type Fields = readonly (readonly [
  label: string,
  value: string | number | boolean | null | undefined,
])[];

const ELLIPSIS = '…';

/** One line, at most `max` characters. */
export function clip(value: string | null | undefined, max: number): string {
  const flat = (value ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}${ELLIPSIS}` : flat;
}

/** Several lines kept as lines, at most `max` characters. */
export function clipBlock(
  value: string | null | undefined,
  max: number
): string {
  const text = (value ?? '').replace(/\n{3,}/g, '\n\n').trim();
  return text.length > max ? `${text.slice(0, max - 1)}${ELLIPSIS}` : text;
}

export function line(fields: Fields): string {
  const parts = fields.flatMap(([label, value]) =>
    value === null || value === undefined || value === ''
      ? []
      : [`${label}: ${String(value)}`]
  );
  return `- ${parts.join(' | ')}`;
}

/** The header, the items, and what the agent can do next. */
export function listing(
  header: string,
  items: readonly Fields[],
  hint?: string
): string {
  const lines = [header, ...items.map(line)];
  if (hint) lines.push(hint);
  return lines.join('\n');
}

const MENTION = /<m-([a-z-]+)>(\{[^<]*\})<\/m-[a-z-]+>/g;
const MENTION_TEXT_FIELDS = [
  'displayName',
  'documentName',
  'displayFormat',
  'alt',
  'name',
];

/**
 * Markdown with the app's inline chips (`<m-user-mention>{…}</m-…>`) written
 * as the words they show: a person's name, a document's name, a date.
 */
export function chipsToText(markdown: string): string {
  return markdown.replace(MENTION, (_all, kind: string, json: string) => {
    let chip: Record<string, unknown>;
    try {
      chip = JSON.parse(json);
    } catch {
      return '';
    }
    const field = MENTION_TEXT_FIELDS.find(
      (name) => typeof chip[name] === 'string' && chip[name]
    );
    const text = field ? String(chip[field]) : '';
    return kind === 'user-mention' ? `@${text}` : text;
  });
}

/** An instant as the demo team's wall clock: `2026-12-04 09:30`. */
export function localMinute(iso: string | null | undefined): string {
  const ms = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(ms)) return '';
  const { day, time } = utcToLocal(ms);
  return `${isoDate(day)} ${time}`;
}

/** An instant's day in the demo team's zone: `2026-12-04`. */
export function localDay(iso: string | null | undefined): string {
  return localMinute(iso).slice(0, 10);
}

/** Lowercased with umlauts and accents folded, for matching names. */
export function foldName(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whether every word of `query` occurs in `text`. */
export function matchesWords(text: string, query: string | undefined): boolean {
  if (!query) return true;
  const folded = foldName(text);
  return foldName(query)
    .split(' ')
    .every((word) => folded.includes(word));
}

/** What an agent's name for an item matched. */
export type Named<T> = { found?: T; similar: T[] };

/**
 * The item an agent named: by id, else by exact name, else the only one
 * whose name contains every word. Several partial matches come back as
 * `similar`, so the answer can list them.
 */
export function pickNamed<T>(
  items: readonly T[],
  wanted: string,
  idOf: (item: T) => string,
  namesOf: (item: T) => readonly string[]
): Named<T> {
  const byId = items.find((item) => idOf(item) === wanted);
  if (byId) return { found: byId, similar: [] };

  const folded = foldName(wanted);
  const exact = items.find((item) =>
    namesOf(item).some((name) => foldName(name) === folded)
  );
  if (exact) return { found: exact, similar: [] };

  const partial = items.filter((item) =>
    namesOf(item).some((name) => matchesWords(name, wanted))
  );
  return partial.length === 1
    ? { found: partial[0], similar: [] }
    : { similar: partial };
}
