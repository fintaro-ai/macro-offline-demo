/**
 * The palette: local commands matched by their translated label and
 * keywords, accents and case ignored. No AI, no network: "split",
 * "fokus" or a tab's name.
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

/** What the window commands do; the shell sends them to the frame. */
export type WindowCommandActions = {
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  snap: (side: 'left' | 'right') => void;
  overview: () => void;
  desktop: () => void;
  arrange: (mode: 'cascade' | 'tile' | 'halves' | 'max') => void;
  undo: () => void;
  redo: () => void;
  next: () => void;
};

/**
 * The window desktop's commands for the palette: the window in front,
 * the overview and show desktop, the arrangements, and undo of the window
 * arrangement. Labels are read where they render.
 */
export function windowCommands(
  actions: WindowCommandActions,
  label: (key: WindowCommandLabel) => string
): WtCommand[] {
  return [
    {
      id: 'window-next',
      icon: 'window',
      label: () => label('next'),
      keywords: ['next', 'nächstes', 'fenster', 'window', 'switch', 'wechseln'],
      shortcut: 'Alt `',
      run: actions.next,
    },
    {
      id: 'window-overview',
      icon: 'layers',
      label: () => label('overview'),
      keywords: ['overview', 'übersicht', 'alle', 'all', 'fenster', 'windows'],
      shortcut: 'Alt O',
      run: actions.overview,
    },
    {
      id: 'window-desktop',
      icon: 'sun',
      label: () => label('desktop'),
      keywords: ['desktop', 'schreibtisch', 'show', 'zeigen', 'leer'],
      shortcut: 'Alt D',
      run: actions.desktop,
    },
    {
      id: 'window-minimize',
      icon: 'minus',
      label: () => label('minimize'),
      keywords: ['minimize', 'minimieren', 'fenster', 'window'],
      shortcut: 'Alt M',
      run: actions.minimize,
    },
    {
      id: 'window-maximize',
      icon: 'expand',
      label: () => label('maximize'),
      keywords: ['maximize', 'maximieren', 'groß', 'full'],
      shortcut: 'Alt ↑',
      run: actions.maximize,
    },
    {
      id: 'window-left',
      icon: 'left',
      label: () => label('left'),
      keywords: ['left', 'links', 'half', 'hälfte', 'snap', 'andocken'],
      shortcut: 'Alt ←',
      run: () => actions.snap('left'),
    },
    {
      id: 'window-right',
      icon: 'chevron',
      label: () => label('right'),
      keywords: ['right', 'rechts', 'half', 'hälfte', 'snap', 'andocken'],
      shortcut: 'Alt →',
      run: () => actions.snap('right'),
    },
    {
      id: 'window-close',
      icon: 'close',
      label: () => label('close'),
      keywords: ['close', 'schließen', 'fenster', 'window'],
      shortcut: 'Alt W',
      run: actions.close,
    },
    {
      id: 'arrange-cascade',
      icon: 'layers',
      label: () => label('cascade'),
      keywords: ['cascade', 'kaskade', 'stapeln', 'arrange', 'anordnen'],
      run: () => actions.arrange('cascade'),
    },
    {
      id: 'arrange-tile',
      icon: 'grid',
      label: () => label('tile'),
      keywords: ['tile', 'kacheln', 'nebeneinander', 'arrange', 'anordnen'],
      run: () => actions.arrange('tile'),
    },
    {
      id: 'arrange-halves',
      icon: 'split',
      label: () => label('halves'),
      keywords: ['halves', 'hälften', 'two', 'zwei', 'arrange', 'anordnen'],
      run: () => actions.arrange('halves'),
    },
    {
      id: 'arrange-max',
      icon: 'expand',
      label: () => label('maxAll'),
      keywords: ['maximize all', 'alle maximieren', 'arrange', 'anordnen'],
      run: () => actions.arrange('max'),
    },
    {
      id: 'window-undo',
      icon: 'undo',
      label: () => label('undo'),
      keywords: ['undo', 'rückgängig', 'anordnung', 'arrangement', 'fenster'],
      run: actions.undo,
    },
    {
      id: 'window-redo',
      icon: 'redo',
      label: () => label('redo'),
      keywords: ['redo', 'wiederholen', 'anordnung', 'arrangement', 'fenster'],
      run: actions.redo,
    },
  ];
}

export type WindowCommandLabel =
  | 'next'
  | 'overview'
  | 'desktop'
  | 'minimize'
  | 'maximize'
  | 'left'
  | 'right'
  | 'close'
  | 'cascade'
  | 'tile'
  | 'halves'
  | 'maxAll'
  | 'undo'
  | 'redo';
