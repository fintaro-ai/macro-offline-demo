/**
 * Searching the icon names of the picker. Pure, so the ranking is tested
 * without loading a single icon.
 */
import { aliasWords } from './icon-aliases';

/** The words of a query, lower-cased; hyphens and spaces both separate. */
export function searchWords(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean);
}

/** A name's words: `chart-bar` is `chart`, `bar`. */
const nameWords = (name: string) => name.split('-');

/**
 * The names that contain every word of the query, best first: a name that
 * starts with the query, then one with a word that starts with a query word,
 * then the rest, each group in the catalog's order. An empty query is the
 * whole catalog.
 */
export function filterIconNames(
  names: readonly string[],
  query: string
): string[] {
  const words = searchWords(query);
  if (words.length === 0) return [...names];
  const flat = words.join('-');
  // Each typed word, with the English words a German one stands for.
  const candidates = words.map((word) => [word, ...aliasWords(word)]);
  const first = candidates[0] ?? [];
  const ranked: { name: string; rank: number; order: number }[] = [];
  names.forEach((name, order) => {
    if (
      !candidates.every((options) =>
        options.some((option) => name.includes(option))
      )
    )
      return;
    const rank = name.startsWith(flat)
      ? 0
      : nameWords(name).some((part) =>
            first.some((option) => part.startsWith(option))
          )
        ? 1
        : 2;
    ranked.push({ name, rank, order });
  });
  return ranked
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map((entry) => entry.name);
}

/** The name written for people: `chart-bar` is `chart bar`. */
export function iconDisplayName(name: string): string {
  return name.replace(/-/g, ' ');
}

/**
 * The next icon index in a grid of `columns` for an arrow key, staying inside
 * the grid; undefined for any other key. Home and End jump to the ends.
 */
export function gridMove(
  key: string,
  index: number,
  count: number,
  columns: number
): number | undefined {
  if (count === 0) return undefined;
  const last = count - 1;
  const clamp = (value: number) => Math.min(last, Math.max(0, value));
  switch (key) {
    case 'ArrowRight':
      return clamp(index + 1);
    case 'ArrowLeft':
      return clamp(index - 1);
    case 'ArrowDown':
      if (index + columns <= last) return index + columns;
      // The last row may be short: land on its last icon, don't skip it.
      return Math.floor(index / columns) < Math.floor(last / columns)
        ? last
        : index;
    case 'ArrowUp':
      return index - columns < 0 ? index : index - columns;
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return undefined;
  }
}
