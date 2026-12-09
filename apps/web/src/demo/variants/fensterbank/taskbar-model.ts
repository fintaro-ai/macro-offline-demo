/**
 * Fensterbank's taskbar and start menu logic, pure: which windows get a
 * button and in what order, what a press on one does, the pinned and recent
 * lists, the start menu's filter, the tray's unread total, and which
 * modules the plain desktop offers as tiles.
 */
import type { VariantNavUnread, VariantWindowInfo } from '../frame-messages';

export type TaskState = 'front' | 'open' | 'min';

/** One window's button on the taskbar. */
export type TaskItem = {
  /** Macro's pane id, as the frame reports it. */
  pane: string;
  /** The Macro module the window shows, if it names one. */
  id?: string;
  title: string;
  state: TaskState;
};

/**
 * The buttons' order: a window keeps its place while it lives (raising or
 * minimizing never shuffles the bar), and a new one joins at the end, the
 * windows that appeared together in stacking order.
 */
export function taskOrder(
  previous: readonly string[],
  windows: readonly VariantWindowInfo[]
): string[] {
  const present = new Set(windows.map((win) => win.pane));
  const kept = previous.filter((pane) => present.has(pane));
  const fresh = windows
    .filter((win) => !kept.includes(win.pane))
    .sort((a, b) => a.z - b.z)
    .map((win) => win.pane);
  return [...kept, ...fresh];
}

/** The window in front: the active one, unless it is minimized. */
export function frontWindow(
  windows: readonly VariantWindowInfo[]
): VariantWindowInfo | undefined {
  return windows.find((win) => win.active && win.state !== 'min');
}

/** A path without its query, hash or trailing slash. */
function pathOf(href: string): string {
  const path = href.split(/[?#]/)[0] ?? '';
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

/**
 * What a window is called on the taskbar and in the switcher. A window on
 * its module's home route takes the module's own name, which follows the
 * interface language (Macro's split name does not always); a window deeper
 * in (a document, a thread) keeps the title Macro reports for it.
 */
export function windowLabel(
  win: Pick<VariantWindowInfo, 'href' | 'title'>,
  module: { href?: string; label: () => string } | undefined
): string {
  if (module?.href !== undefined && pathOf(win.href) === pathOf(module.href))
    return module.label();
  return win.title || module?.label() || '';
}

/**
 * The taskbar's buttons, in `order`; `labelOf` names a window (its reported
 * title when left out). While "show desktop" has every window put away none
 * is in front.
 */
export function taskItems(
  windows: readonly VariantWindowInfo[],
  order: readonly string[],
  desktop = false,
  labelOf: (win: VariantWindowInfo) => string = (win) => win.title
): TaskItem[] {
  const front = desktop ? undefined : frontWindow(windows)?.pane;
  const items: TaskItem[] = [];
  for (const pane of order) {
    const win = windows.find((each) => each.pane === pane);
    if (!win) continue;
    let state: TaskState = 'open';
    if (pane === front) state = 'front';
    else if (win.state === 'min') state = 'min';
    items.push({ pane, id: win.viewId, title: labelOf(win), state });
  }
  return items;
}

/** What a press on a window's button asks of the frame. */
export type TaskAction = 'minimize' | 'restore' | 'focus';

/**
 * A press on the window in front puts it away; on a minimized one brings
 * it back; on one behind raises it. While "show desktop" has everything put
 * away, every press brings its window back.
 */
export function taskAction(item: TaskItem, desktop: boolean): TaskAction {
  if (desktop) return item.state === 'min' ? 'restore' : 'focus';
  if (item.state === 'front') return 'minimize';
  return item.state === 'min' ? 'restore' : 'focus';
}

/** Whether the desk shows no window: none open, all minimized, or put away. */
export function deskIsEmpty(
  windows: readonly VariantWindowInfo[],
  desktop: boolean
): boolean {
  return desktop || windows.every((win) => win.state === 'min');
}

/** `recent` with `id` at the front, each once, at most `limit`. */
export function pushRecent(
  recent: readonly string[],
  id: string,
  limit: number
): string[] {
  return [id, ...recent.filter((each) => each !== id)].slice(0, limit);
}

/** Whether another module may be pinned. */
export function canPin(pinned: readonly string[], limit: number): boolean {
  return pinned.length < limit;
}

/**
 * `pinned` with `id` taken off, or added at the end while there is room;
 * unchanged (the same array) when it is full.
 */
export function togglePin(
  pinned: readonly string[],
  id: string,
  limit: number
): string[] {
  if (pinned.includes(id)) return pinned.filter((each) => each !== id);
  if (!canPin(pinned, limit)) return [...pinned];
  return [...pinned, id];
}

/** The pinned modules the frame lists, in the pinned order. */
export function shownPinned(
  pinned: readonly string[],
  live: readonly string[]
): string[] {
  return pinned.filter((id) => live.includes(id));
}

/**
 * The start menu's matches for a typed `query`: names that start with it
 * first, then names that contain it, each group in launcher order.
 */
export function filterEntries(
  ids: readonly string[],
  labelOf: (id: string) => string,
  query: string
): string[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return [...ids];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const id of ids) {
    const label = labelOf(id).toLocaleLowerCase();
    if (label.startsWith(needle)) starts.push(id);
    else if (label.includes(needle)) contains.push(id);
  }
  return [...starts, ...contains];
}

/** A module's unread number, or 0 when it only has a dot. */
function countOf(unread: VariantNavUnread | undefined): number {
  return unread?.count ?? 0;
}

/** The modules with something unread, in launcher order, with their number. */
export function unreadEntries(
  unread: Record<string, VariantNavUnread> | undefined,
  order: readonly string[]
): Array<{ id: string; count: number }> {
  if (!unread) return [];
  return order
    .filter((id) => unread[id]?.has || countOf(unread[id]) > 0)
    .map((id) => ({ id, count: countOf(unread[id]) }));
}

/** The tray's badge: the unread numbers added up. */
export function totalUnread(entries: ReadonlyArray<{ count: number }>): number {
  return entries.reduce((sum, entry) => sum + entry.count, 0);
}

/**
 * The plain desktop's shortcut tiles: the preferred modules the frame lists,
 * in the preferred order, at most `limit`; short of those, the frame's own
 * order fills up.
 */
export function desktopTiles(
  live: readonly string[],
  preferred: readonly string[],
  limit: number
): string[] {
  const wanted = preferred.filter((id) => live.includes(id));
  const rest = live.filter((id) => !wanted.includes(id) && id !== 'home');
  return [...wanted, ...rest].slice(0, limit);
}

/** The index `step` places on from `index` among `count`, wrapping around. */
export function stepIndex(index: number, step: 1 | -1, count: number): number {
  if (count <= 0) return 0;
  return (((index + step) % count) + count) % count;
}
