/**
 * The command bar and palette: local window commands matched by their
 * translated label and keywords, accents and case ignored. No AI, no
 * network: "duo", "übersicht" or a window's name.
 */
import type { IconName } from './icons';

export type WtCommand = {
  id: string;
  icon?: IconName;
  /** Read where it renders, so it follows the interface language. */
  label: () => string;
  hint?: () => string;
  /** Extra words that find it, in any language. */
  keywords: readonly string[];
  shortcut?: string;
  run: () => void;
};

/** Lower case, without accents or umlaut dots, single spaces. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function score(command: WtCommand, query: string): number {
  const label = normalize(command.label());
  if (label === query) return 100;
  if (label.startsWith(query)) return 80;
  const words = [label, ...command.keywords.map(normalize)];
  if (words.some((word) => word.startsWith(query))) return 60;
  if (words.some((word) => word.includes(query))) return 40;
  const terms = query.split(' ');
  const text = words.join(' ');
  return terms.every((term) => text.includes(term)) ? 20 : 0;
}

/** The commands that match, best first; all of them for an empty query. */
export function matchCommands(
  commands: readonly WtCommand[],
  query: string
): WtCommand[] {
  const q = normalize(query);
  if (!q) return [...commands];
  return commands
    .map((command, index) => ({ command, index, score: score(command, q) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.command);
}
