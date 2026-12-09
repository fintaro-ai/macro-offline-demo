/**
 * A sidebar tab as the app's own navigation entry. The rail, the single
 * sidebar, More, Customize sidebar and the phone dock all list
 * `SidebarNextNavItem`s, so a tab is one of those: its id is `tabNavId`, its
 * label the name the person gave it, its glyph the icon they picked. Pressing
 * it opens the HTML document in the main area, in the page's own block, so the
 * active state, unread dots and split menu of other entries work unchanged.
 */

import { routeParams } from '@app/lib/split-router/routes/queries';
import type { SplitLocation } from '@app/lib/split-router/routes/types';
import type { SidebarNextNavItem } from '@components/app/sidebar-next/nav-items';
import type { SplitContent } from '@components/app/split-layout/layoutManager';
import { tabIcon } from './icons';
import { isTabNavId, type SidebarTab, tabDocumentId, tabNavId } from './tabs';

/** What a tab opens: the document's own page. */
export function tabContent(documentId: string): SplitContent {
  return { type: 'code', id: documentId };
}

/** The content behind a tab nav id; undefined for any other id. */
export function tabContentForNavId(navId: string): SplitContent | undefined {
  const documentId = tabDocumentId(navId);
  return documentId ? tabContent(documentId) : undefined;
}

/**
 * The HTML document a pane shows. A document opens inside Drive's own route,
 * so the pane is Drive's component with the document in its location; a
 * page opened as plain code content names it directly.
 */
export function openDocumentId(content: SplitContent): string | undefined {
  if (content.type === 'code') return content.id;
  if (content.type !== 'component' || content.id !== 'documents') return;
  const location = content.entryMetadata as SplitLocation | undefined;
  return routeParams<{ documentId?: string }>(location?.route).documentId;
}

/**
 * Whether a nav entry is the active one while a document is open. A saved
 * tab is active when its page shows; every other entry (Drive, which hosts
 * every document) stays off beside it. Undefined leaves the decision to the
 * app.
 */
export function tabNavActive(
  hasTab: (documentId: string) => boolean,
  navId: string,
  content: SplitContent
): boolean | undefined {
  const documentId = openDocumentId(content);
  if (isTabNavId(navId)) return documentId === tabDocumentId(navId);
  return documentId !== undefined && hasTab(documentId) ? false : undefined;
}

const items = new Map<string, SidebarNextNavItem>();

/**
 * The nav entry of a tab; the same object while the tab is unchanged, so a
 * button of another tab does not remount when one is added or renamed.
 */
export function tabNavItem(tab: SidebarTab): SidebarNextNavItem {
  const key = JSON.stringify([tab.documentId, tab.name, tab.icon]);
  let item = items.get(key);
  if (!item) {
    item = buildTabNavItem(tab);
    items.set(key, item);
  }
  return item;
}

function buildTabNavItem(tab: SidebarTab): SidebarNextNavItem {
  const { icon, iconActive } = tabIcon(tab.icon);
  return {
    id: tabNavId(tab.documentId),
    label: tab.name,
    href: `/code/${tab.documentId}`,
    params: { artifactTab: tab.documentId },
    icon,
    iconActive,
  };
}

/** The nav items of the saved tabs, in their saved order. */
export function tabNavItems(tabs: readonly SidebarTab[]): SidebarNextNavItem[] {
  return tabs.map(tabNavItem);
}
