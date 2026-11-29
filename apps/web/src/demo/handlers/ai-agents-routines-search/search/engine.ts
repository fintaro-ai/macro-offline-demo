/**
 * Full-text search over the demo workspace: the DSS `/search` endpoints, the
 * agent's ContentSearch tool and the AI answers' retrieval all use it, so a
 * result the person finds is the one the agent cites.
 *
 * Matching: every term must occur in the name or the text (umlauts folded,
 * `partial` matches word prefixes, `exact` whole words, quoted phrases stay
 * together). Score: name hits beat text hits, newer beats older.
 */
import type { DemoStore } from '../../../store/store';
import {
  type CorpusEntry,
  type CorpusKind,
  corpus,
  fold,
} from '../shared/corpus';

export type MatchType = 'exact' | 'partial' | 'regexp' | 'query';
export type SearchOn = 'name' | 'content' | 'name_content';

export type SearchOptions = {
  query: string;
  kinds?: readonly CorpusKind[];
  matchType?: MatchType;
  searchOn?: SearchOn;
  /** Keep only these ids (per kind group); the NIL id excludes a kind. */
  idsByKind?: Partial<Record<CorpusKind, readonly string[]>>;
  owners?: readonly string[];
  projectIds?: readonly string[];
  fileTypes?: readonly string[];
  subTypes?: readonly string[];
  limit?: number;
};

export type SearchHit = {
  entry: CorpusEntry;
  score: number;
  /** Highlighted snippets (`<macro_em>…</macro_em>`) from the text. */
  snippets: string[];
  /** The name with its matches highlighted, when the name matched. */
  nameHighlight?: string;
};

export const NIL_UUID = '00000000-0000-0000-0000-000000000000';

const OPERATOR = /\b(?:from|to|in|type|status|priority|assignee|author|tag|inbox|after|before|newer_than|older_than|is|has|label):(?:"[^"]*"|\S+)/gi;

const STOP_WORDS = new Set([
  'der', 'die', 'das', 'und', 'oder', 'ein', 'eine', 'einen', 'zu', 'zum', 'zur',
  'von', 'vom', 'mit', 'im', 'in', 'am', 'an', 'auf', 'für', 'fuer', 'ist', 'sind',
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'for', 'on', 'at', 'is', 'are', 'with',
]);

export type ParsedQuery = { terms: string[]; phrases: string[] };

export function parseQuery(query: string): ParsedQuery {
  const phrases: string[] = [];
  const rest = query
    .replace(OPERATOR, ' ')
    .replace(/"([^"]+)"/g, (_match, phrase: string) => {
      phrases.push(fold(phrase.trim()));
      return ' ';
    });
  const terms = fold(rest)
    .split(/[^\p{L}\p{N}@.\-_]+/u)
    .map((term) => term.replace(/^[.\-_]+|[.\-_]+$/g, ''))
    .filter((term) => term.length > 0 && !STOP_WORDS.has(term));
  return { terms, phrases: phrases.filter(Boolean) };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Folding keeps lengths for most text; positions map back approximately. */
function termMatcher(term: string, matchType: MatchType): RegExp {
  const body = escapeRegExp(term);
  if (matchType === 'exact') return new RegExp(`(^|[^\\p{L}\\p{N}])${body}(?=$|[^\\p{L}\\p{N}])`, 'u');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${body}`, 'u');
}

function matchesAll(
  haystack: string,
  parsed: ParsedQuery,
  matchType: MatchType
): boolean {
  return (
    parsed.terms.every((term) => termMatcher(term, matchType).test(haystack)) &&
    parsed.phrases.every((phrase) => haystack.includes(phrase))
  );
}

function countHits(haystack: string, parsed: ParsedQuery): number {
  let hits = 0;
  for (const term of [...parsed.terms, ...parsed.phrases]) {
    let from = 0;
    while (from < haystack.length) {
      const at = haystack.indexOf(term, from);
      if (at === -1) break;
      hits += 1;
      from = at + term.length;
      if (hits > 50) return hits;
    }
  }
  return hits;
}

/** Wraps the matched words of `text` in `<macro_em>`. */
export function highlight(text: string, parsed: ParsedQuery): string {
  const words = [...parsed.terms, ...parsed.phrases].filter(Boolean);
  if (words.length === 0) return text;
  // Match on the original text with umlaut-insensitive alternations.
  const patterns = words.map((word) =>
    escapeRegExp(word)
      .replace(/ae/g, '(?:ae|ä)')
      .replace(/oe/g, '(?:oe|ö)')
      .replace(/ue/g, '(?:ue|ü)')
      .replace(/ss/g, '(?:ss|ß)')
  );
  const pattern = new RegExp(`(${patterns.join('|')})`, 'giu');
  return text.replace(pattern, '<macro_em>$1</macro_em>');
}

function snippetsOf(text: string, parsed: ParsedQuery, max = 3): string[] {
  const folded = fold(text);
  const words = [...parsed.phrases, ...parsed.terms];
  const found: string[] = [];
  const used: number[] = [];
  for (const word of words) {
    let from = 0;
    while (found.length < max) {
      const at = folded.indexOf(word, from);
      if (at === -1) break;
      from = at + word.length;
      if (used.some((start) => Math.abs(start - at) < 120)) continue;
      used.push(at);
      const start = Math.max(0, text.lastIndexOf(' ', Math.max(0, at - 70)) + 1);
      const end = Math.min(text.length, at + word.length + 110);
      const cut = text.indexOf(' ', end);
      const piece =
        (start > 0 ? '… ' : '') +
        text.slice(start, cut === -1 ? text.length : cut).replace(/\s+/g, ' ').trim() +
        (cut !== -1 && cut < text.length ? ' …' : '');
      found.push(highlight(piece, parsed));
    }
    if (found.length >= max) break;
  }
  return found;
}

function allowedByFilters(entry: CorpusEntry, options: SearchOptions): boolean {
  if (options.kinds && !options.kinds.includes(entry.kind)) return false;
  const ids = options.idsByKind?.[entry.kind];
  if (ids && ids.length > 0) {
    if (ids.includes(NIL_UUID)) return false;
    if (!ids.includes(entry.id)) return false;
  }
  if (
    options.owners?.length &&
    (entry.kind === 'document' || entry.kind === 'task') &&
    !options.owners.includes(entry.ownerId)
  ) {
    return false;
  }
  if (
    options.projectIds?.length &&
    !options.projectIds.includes(entry.projectId ?? '')
  ) {
    return false;
  }
  if (
    options.fileTypes?.length &&
    (entry.kind === 'document' || entry.kind === 'task') &&
    !options.fileTypes.includes(entry.fileType ?? '')
  ) {
    return false;
  }
  if (options.subTypes?.length && (entry.kind === 'document' || entry.kind === 'task')) {
    const subType = (entry.subType ?? '').toLowerCase();
    if (!options.subTypes.map((value) => value.toLowerCase()).includes(subType)) {
      return false;
    }
  }
  return true;
}

export function search(
  store: DemoStore,
  viewerId: string,
  options: SearchOptions
): SearchHit[] {
  const parsed = parseQuery(options.query);
  const matchType = options.matchType ?? 'partial';
  const searchOn = options.searchOn ?? 'name_content';
  const now = Date.now();
  const hits: SearchHit[] = [];

  for (const entry of corpus(store, viewerId)) {
    if (!allowedByFilters(entry, options)) continue;
    const name = fold(entry.name);
    const text = fold(entry.text);
    const empty = parsed.terms.length === 0 && parsed.phrases.length === 0;
    const nameMatch = !empty && matchesAll(name, parsed, matchType);
    const textMatch =
      !empty && searchOn !== 'name' && matchesAll(`${name} ${text}`, parsed, matchType);
    if (!empty && !nameMatch && !(searchOn !== 'name' && textMatch)) continue;
    if (searchOn === 'content' && !textMatch) continue;

    const ageDays = Math.max(0, (now - Date.parse(entry.updatedAt || '')) / 86_400_000) || 30;
    const recency = 10 / (1 + ageDays / 7);
    const score =
      (nameMatch ? 40 : 0) +
      (name === fold(options.query.trim()) ? 30 : 0) +
      Math.min(25, countHits(text, parsed) * 2) +
      recency;

    hits.push({
      entry,
      score,
      snippets: empty || searchOn === 'name' ? [] : snippetsOf(entry.text, parsed),
      ...(nameMatch ? { nameHighlight: highlight(entry.name, parsed) } : {}),
    });
  }

  hits.sort((a, b) => b.score - a.score);
  return options.limit ? hits.slice(0, options.limit) : hits;
}
