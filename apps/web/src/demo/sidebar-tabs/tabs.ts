/**
 * The pure model of the demo's sidebar tabs: an HTML artifact (Agents ->
 * Artifacts) the person pinned as its own tab in the left sidebar, with an
 * icon and a name of their choosing. Nothing here touches the DOM, storage or
 * the router, so the store, the picker and the nav items share one set of
 * rules and the tests run without a browser.
 */
import { z } from 'zod';

/** A saved tab: the artifact's document id plus what the person picked. */
export type SidebarTab = {
  documentId: string;
  name: string;
  /** A name of `@icon/system/regular`, without extension (`chart-bar`). */
  icon: string;
};

/** Nav ids of tabs start with this; the rest is the document id. */
export const TAB_NAV_PREFIX = 'artifact-tab:';

/** The icon of a tab whose picked icon is missing or unknown. */
export const DEFAULT_TAB_ICON = 'chart-bar';

/** A tab's name stays short enough for the rail's tooltip and the sidebar row. */
export const MAX_TAB_NAME_LENGTH = 40;

/** A tab's nav id; the phone dock's id types list it beside the views'. */
export type TabNavId = `${typeof TAB_NAV_PREFIX}${string}`;

export function tabNavId(documentId: string): TabNavId {
  return `${TAB_NAV_PREFIX}${documentId}`;
}

export function isTabNavId(id: string): id is TabNavId {
  return id.startsWith(TAB_NAV_PREFIX) && id.length > TAB_NAV_PREFIX.length;
}

/** The document a tab nav id points at, undefined for any other id. */
export function tabDocumentId(navId: string): string | undefined {
  return isTabNavId(navId) ? navId.slice(TAB_NAV_PREFIX.length) : undefined;
}

/**
 * A tab's name as the person typed it: whitespace collapsed, at most
 * `MAX_TAB_NAME_LENGTH` characters. An empty result takes `fallback`'s
 * cleaned form, so a tab never has a blank label.
 */
export function cleanTabName(name: string, fallback = ''): string {
  const clean = (text: string) =>
    [...text.replace(/\s+/g, ' ').trim()]
      .slice(0, MAX_TAB_NAME_LENGTH)
      .join('');
  return clean(name) || clean(fallback);
}

const ICON_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const tabSchema = z.object({
  documentId: z.string().min(1),
  name: z.string(),
  icon: z.string().regex(ICON_NAME),
});

/**
 * Tabs from whatever was saved: entries that are not tabs are dropped, a
 * document keeps its first entry, names are cleaned and a blank name drops
 * the entry (it could not be told apart in the sidebar). Never throws.
 */
export function parseTabs(raw: unknown): SidebarTab[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const tabs: SidebarTab[] = [];
  for (const entry of raw) {
    const parsed = tabSchema.safeParse(entry);
    if (!parsed.success || seen.has(parsed.data.documentId)) continue;
    const name = cleanTabName(parsed.data.name);
    if (!name) continue;
    seen.add(parsed.data.documentId);
    tabs.push({ ...parsed.data, name });
  }
  return tabs;
}

/** The saved text as tabs; unreadable text is no tabs. */
export function parseStoredTabs(text: string | null): SidebarTab[] {
  if (!text) return [];
  try {
    return parseTabs(JSON.parse(text));
  } catch {
    return [];
  }
}

export function hasTab(
  tabs: readonly SidebarTab[],
  documentId: string
): boolean {
  return tabs.some((tab) => tab.documentId === documentId);
}

export function findTab(
  tabs: readonly SidebarTab[],
  documentId: string
): SidebarTab | undefined {
  return tabs.find((tab) => tab.documentId === documentId);
}

/**
 * Adds a tab at the end, or changes the icon and name of the one the document
 * already has, which keeps its place. A blank name falls back to the
 * document's own name.
 */
export function upsertTab(
  tabs: readonly SidebarTab[],
  tab: SidebarTab,
  documentName = ''
): SidebarTab[] {
  const name = cleanTabName(tab.name, documentName);
  if (!name || !tab.documentId) return [...tabs];
  const next: SidebarTab = { ...tab, name };
  return hasTab(tabs, tab.documentId)
    ? tabs.map((each) => (each.documentId === tab.documentId ? next : each))
    : [...tabs, next];
}

export function removeTab(
  tabs: readonly SidebarTab[],
  documentId: string
): SidebarTab[] {
  return tabs.filter((tab) => tab.documentId !== documentId);
}
