/**
 * The desk toolbar's logic, pure: which windows the dock shows and in what
 * order, what a press on one does, which window tools can run now (and why
 * one cannot), how arrow keys move through the toolbar, and what a typed
 * command means. The component (`toolbar.tsx`) draws it; the shell sends the
 * window ops. Nothing here touches the desk or reads the page.
 */
import type { VariantWindowInfo } from '../frame-messages';
import { WINDOW_SOFT_CAP } from '../kit/desk-layout';
import { type Plan, planForPrompt } from './pilot-plans';
import { normalizeText } from './text';

/** The window tools after the dock's rule. */
export type ToolId = 'overview' | 'desktop' | 'left' | 'right' | 'tidy';

export const TOOL_IDS: readonly ToolId[] = [
  'overview',
  'desktop',
  'left',
  'right',
  'tidy',
];

/** Why a tool cannot run: it needs a window, a wider desk, or the desk itself. */
export type ToolBlock = 'window' | 'wide' | 'desk';

export type ToolState = { enabled: true } | { enabled: false; why: ToolBlock };

export type ToolContext = {
  /** Macro's panes float as windows (not a phone). */
  desk: boolean;
  /** One of the kit's own views covers the desk. */
  covered: boolean;
  /** The frame's windows, back to front. */
  windows: readonly VariantWindowInfo[];
  /** Whether the desk holds two windows side by side (`canHalves`). */
  halves: boolean;
  /** The frame shows its overview. */
  overview: boolean;
  /** The frame has every window put away. */
  desktop: boolean;
};

/** The window in front: the active one that shows, else the topmost that shows. */
export function frontWindow(
  windows: readonly VariantWindowInfo[]
): VariantWindowInfo | undefined {
  return (
    windows.find((win) => win.active && win.state !== 'min') ??
    [...windows].reverse().find((win) => win.state !== 'min')
  );
}

/** What each tool can do now, and for a tool that cannot, the reason. */
export function toolStates(context: ToolContext): Record<ToolId, ToolState> {
  const blocked = (why: ToolBlock): ToolState => ({ enabled: false, why });
  const ready: ToolState = { enabled: true };
  if (!context.desk || context.covered) {
    return {
      overview: blocked('desk'),
      desktop: blocked('desk'),
      left: blocked('desk'),
      right: blocked('desk'),
      tidy: blocked('desk'),
    };
  }
  const any = context.windows.length > 0;
  const away = context.overview || context.desktop;
  const shown = context.windows.filter((win) => win.state !== 'min').length;
  const half: ToolState =
    away || frontWindow(context.windows) === undefined
      ? blocked('window')
      : context.halves
        ? ready
        : blocked('wide');
  return {
    // Leaving a mode is always possible; entering one needs a window.
    overview: context.overview || any ? ready : blocked('window'),
    desktop: context.desktop || any ? ready : blocked('window'),
    left: half,
    right: half,
    tidy: !away && shown >= 2 ? ready : blocked('window'),
  };
}

/** One window of the dock. */
export type DockItem = {
  pane: string;
  /** The Macro module it shows, for its icon. */
  id?: string;
  title: string;
  /** `front` is the active window, `min` one put away. */
  state: 'front' | 'open' | 'min';
};

/**
 * The dock's order: the windows it knew keep their places, a new window
 * joins at the end, a closed one leaves. The same array comes back when
 * nothing changed, so a signal holding it does not fire.
 */
export function mergeOrder(
  order: readonly string[],
  windows: readonly VariantWindowInfo[]
): readonly string[] {
  const present = new Set(windows.map((win) => win.pane));
  const kept = order.filter((pane) => present.has(pane));
  const added = windows
    .map((win) => win.pane)
    .filter((pane) => !kept.includes(pane));
  const next = [...kept, ...added];
  const same =
    next.length === order.length &&
    next.every((pane, at) => pane === order[at]);
  return same ? order : next;
}

/**
 * The dock's items in `order`, at most `cap`; the window in front is always
 * among them (it takes the last place when the cap would leave it out).
 */
export function dockItems(
  order: readonly string[],
  windows: readonly VariantWindowInfo[],
  cap: number = WINDOW_SOFT_CAP
): DockItem[] {
  const byPane = new Map(windows.map((win) => [win.pane, win]));
  const front = frontWindow(windows)?.pane;
  const items = order.flatMap((pane): DockItem[] => {
    const win = byPane.get(pane);
    if (!win) return [];
    return [
      {
        pane,
        id: win.viewId ?? win.native,
        title: win.title,
        state: win.state === 'min' ? 'min' : pane === front ? 'front' : 'open',
      },
    ];
  });
  if (items.length <= cap) return items;
  const kept = items.slice(0, cap);
  const frontItem = items.find((item) => item.state === 'front');
  if (frontItem && !kept.includes(frontItem)) kept[cap - 1] = frontItem;
  return kept;
}

/**
 * What a press on a dock item does, as a task bar does it: a put-away window
 * comes back, the one in front goes away, any other comes to the front.
 */
export function dockAction(
  state: DockItem['state']
): 'restore' | 'minimize' | 'focus' {
  if (state === 'min') return 'restore';
  return state === 'front' ? 'minimize' : 'focus';
}

/**
 * The id the arrow keys move to inside the toolbar: Left and Right step (and
 * wrap), Home and End jump. Undefined for any other key, or no items.
 */
export function roveTarget(
  ids: readonly string[],
  current: string | undefined,
  key: string
): string | undefined {
  if (ids.length === 0) return undefined;
  const at = current === undefined ? -1 : ids.indexOf(current);
  if (key === 'Home') return ids[0];
  if (key === 'End') return ids[ids.length - 1];
  if (key === 'ArrowRight') return ids[(at + 1) % ids.length];
  if (key === 'ArrowLeft') return ids[(at <= 0 ? ids.length : at) - 1];
  return undefined;
}

/** The one id that takes Tab: `current` while it is there, else the first. */
export function roveStop(
  ids: readonly string[],
  current: string | undefined
): string | undefined {
  return current !== undefined && ids.includes(current) ? current : ids[0];
}

/** A launcher entry a typed command can name. */
export type CommandEntry = {
  id: string;
  /** Its names as they read in the interface language. */
  labels: readonly string[];
};

/** What a typed command means. */
export type Command =
  | { kind: 'none' }
  | { kind: 'open'; id: string }
  | { kind: 'tool'; tool: ToolId }
  | { kind: 'pilot' }
  | { kind: 'plan'; plan: Plan }
  | { kind: 'search'; text: string };

/**
 * Whole phrases (normal form, English and German) that name a tool or the
 * pilot panel. A command is one phrase, so "left" is a tool and "left
 * behind" is not.
 */
const PHRASES: ReadonlyArray<readonly [ToolId | 'pilot', readonly string[]]> = [
  ['overview', ['overview', 'all windows', 'uebersicht', 'alle fenster']],
  [
    'desktop',
    ['desktop', 'show desktop', 'schreibtisch', 'schreibtisch zeigen'],
  ],
  [
    'left',
    [
      'left',
      'snap left',
      'left half',
      'links',
      'links andocken',
      'linke haelfte',
    ],
  ],
  [
    'right',
    [
      'right',
      'snap right',
      'right half',
      'rechts',
      'rechts andocken',
      'rechte haelfte',
    ],
  ],
  [
    'tidy',
    [
      'tidy',
      'tidy windows',
      'tile',
      'arrange',
      'ordnen',
      'fenster ordnen',
      'anordnen',
      'kacheln',
    ],
  ],
  ['pilot', ['pilot', 'assistant', 'assistent', 'ki']],
];

/** The shortest start of a name a command may use to mean it. */
const PREFIX_MIN = 3;

/**
 * What `text` asks for, whatever its case, umlauts or language
 * (`normalizeText`): a launcher entry by its name or id (the name beats a
 * plan, so "mail" opens Mail), a tool or the pilot panel by phrase, one of
 * the pilot's plans, an entry by the start of its name, else the search.
 */
export function resolveCommand(
  text: string,
  entries: readonly CommandEntry[]
): Command {
  const normal = normalizeText(text);
  if (normal === '') return { kind: 'none' };
  const named = entries.find(
    (entry) =>
      entry.id === normal ||
      entry.labels.some((label) => normalizeText(label) === normal)
  );
  if (named) return { kind: 'open', id: named.id };
  for (const [what, phrases] of PHRASES) {
    if (!phrases.includes(normal)) continue;
    return what === 'pilot' ? { kind: 'pilot' } : { kind: 'tool', tool: what };
  }
  const plan = planForPrompt(text);
  if (plan) return { kind: 'plan', plan };
  if (normal.length >= PREFIX_MIN) {
    const starts = entries.filter((entry) =>
      entry.labels.some((label) => normalizeText(label).startsWith(normal))
    );
    if (starts.length === 1 && starts[0]) {
      return { kind: 'open', id: starts[0].id };
    }
  }
  return { kind: 'search', text: text.trim() };
}
