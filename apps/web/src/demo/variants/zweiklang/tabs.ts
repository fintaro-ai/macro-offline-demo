/**
 * The right pane's tabs, as pure functions: opening, closing, reordering and
 * pinning a list of tabs, and what a number key selects. A tab is a Macro
 * module (shown in the one live frame) or one of the kit's own views; there is
 * at most one tab per id. Pinned tabs always stand first.
 */
import { TODAY_VIEW } from './catalog';

/** How many tabs the pane holds; opening one more asks to close one. */
export const MAX_TABS = 12;

export type TabEntry = { id: string; pinned: boolean };

/** A tab id as a saved state or a link could carry it. */
const TAB_ID = /^[a-z][a-z0-9-]{0,47}$/;

/** What a fresh browser opens: Today (pinned), then three Macro modules. */
export function defaultTabs(): TabEntry[] {
  return [
    { id: TODAY_VIEW, pinned: true },
    { id: 'mail', pinned: false },
    { id: 'tasks', pinned: false },
    { id: 'calendar', pinned: false },
  ];
}

/** The tabs with the pinned ones first, each group in its own order. */
export function pinnedFirst(tabs: readonly TabEntry[]): TabEntry[] {
  return [
    ...tabs.filter((tab) => tab.pinned),
    ...tabs.filter((tab) => !tab.pinned),
  ];
}

/** Whether `id` is open. */
export function hasTab(tabs: readonly TabEntry[], id: string): boolean {
  return tabs.some((tab) => tab.id === id);
}

/**
 * The tabs with `id` opened at the end; the same list when it is open
 * already, and undefined when the pane is full.
 */
export function openTab(
  tabs: readonly TabEntry[],
  id: string,
  max: number = MAX_TABS
): TabEntry[] | undefined {
  if (hasTab(tabs, id)) return [...tabs];
  if (tabs.length >= max) return undefined;
  return [...tabs, { id, pinned: false }];
}

/**
 * Makes room for `id` in a full pane by replacing one tab with it, in the
 * same place: the tab in front when it is not pinned (its module moved on
 * by itself), else the last tab that is not pinned. Undefined when every tab
 * is pinned, and the same list when `id` is open already.
 */
export function replaceTab(
  tabs: readonly TabEntry[],
  active: string,
  id: string
): Closed | undefined {
  if (hasTab(tabs, id)) return { tabs: [...tabs], active: id };
  const front = tabs.findIndex((tab) => tab.id === active && !tab.pinned);
  const index = front >= 0 ? front : tabs.findLastIndex((tab) => !tab.pinned);
  if (index < 0) return undefined;
  const replaced = [...tabs];
  replaced[index] = { id, pinned: false };
  return { tabs: replaced, active: id };
}

/** Which tabs remain, and which one shows, after closing `id`. */
export type Closed = { tabs: TabEntry[]; active: string };

/**
 * Closes `id`. A pinned tab and the last tab stay; closing the tab in front
 * shows its right neighbour, else its left one.
 */
export function closeTab(
  tabs: readonly TabEntry[],
  active: string,
  id: string
): Closed {
  const index = tabs.findIndex((tab) => tab.id === id);
  const tab = tabs[index];
  if (!tab || tab.pinned || tabs.length <= 1)
    return { tabs: [...tabs], active };
  const rest = tabs.filter((each) => each.id !== id);
  if (active !== id) return { tabs: rest, active };
  const next = rest[Math.min(index, rest.length - 1)];
  return { tabs: rest, active: next.id };
}

/**
 * Moves `id` so it stands at index `to` of the other tabs, kept inside its
 * own group: a pinned tab among the pinned ones, any other among the rest.
 */
export function moveTab(
  tabs: readonly TabEntry[],
  id: string,
  to: number
): TabEntry[] {
  const from = tabs.findIndex((tab) => tab.id === id);
  const tab = tabs[from];
  if (!tab) return [...tabs];
  const rest = tabs.filter((each) => each.id !== id);
  const pinnedCount = rest.filter((each) => each.pinned).length;
  const low = tab.pinned ? 0 : pinnedCount;
  const high = tab.pinned ? pinnedCount : rest.length;
  const at = Math.min(high, Math.max(low, to));
  const moved = [...rest];
  moved.splice(at, 0, tab);
  return moved;
}

/** Pins or unpins `id`: it joins the end of the pinned tabs or leaves them. */
export function togglePin(tabs: readonly TabEntry[], id: string): TabEntry[] {
  const tab = tabs.find((each) => each.id === id);
  if (!tab) return [...tabs];
  const rest = tabs.filter((each) => each.id !== id);
  const pinnedCount = rest.filter((each) => each.pinned).length;
  const toggled = [...rest];
  toggled.splice(pinnedCount, 0, { id, pinned: !tab.pinned });
  return toggled;
}

/** The tab Alt+`n` (or Ctrl+`n`) selects, counting from 1. */
export function tabIdAt(
  tabs: readonly TabEntry[],
  n: number
): string | undefined {
  return n >= 1 ? tabs[n - 1]?.id : undefined;
}

/** The 1-based number of `id`'s tab, or 0 past nine or when not open. */
export function tabNumber(tabs: readonly TabEntry[], id: string): number {
  const index = tabs.findIndex((tab) => tab.id === id);
  return index >= 0 && index < 9 ? index + 1 : 0;
}

/**
 * The tab `step` places from `id`, wrapping around: what the arrow keys of
 * the tab strip focus.
 */
export function stepTab(
  tabs: readonly TabEntry[],
  id: string,
  step: 1 | -1
): string | undefined {
  if (tabs.length === 0) return undefined;
  const index = tabs.findIndex((tab) => tab.id === id);
  return tabs[(index + step + tabs.length) % tabs.length].id;
}

/**
 * Tabs read from a saved value: ids that fit, each once, at most
 * `MAX_TABS`, pinned first. Nothing usable gives the default tabs.
 */
export function validTabs(value: unknown): TabEntry[] {
  if (!Array.isArray(value)) return defaultTabs();
  const seen = new Set<string>();
  const tabs: TabEntry[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const { id, pinned } = item as { id?: unknown; pinned?: unknown };
    if (typeof id !== 'string' || !TAB_ID.test(id) || seen.has(id)) continue;
    seen.add(id);
    tabs.push({ id, pinned: pinned === true });
  }
  return tabs.length > 0 ? pinnedFirst(tabs.slice(0, MAX_TABS)) : defaultTabs();
}

/**
 * Drops the Macro modules the frame does not list (an account or the demo
 * settings hide them) once it has reported; the pane keeps at least one tab
 * and shows the first when the one in front is gone.
 */
export function pruneTabs(
  tabs: readonly TabEntry[],
  active: string,
  keep: (id: string) => boolean
): Closed {
  const kept = tabs.filter((tab) => keep(tab.id));
  if (kept.length === tabs.length) return { tabs: [...tabs], active };
  if (kept.length === 0) return { tabs: defaultTabs(), active: TODAY_VIEW };
  return {
    tabs: kept,
    active: kept.some((tab) => tab.id === active) ? active : kept[0].id,
  };
}
