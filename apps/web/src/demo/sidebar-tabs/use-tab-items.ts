import type { SidebarNextNavItem } from '@components/app/sidebar-next/nav-items';
import { type Accessor, createMemo } from 'solid-js';
import { tabNavItems } from './nav';
import { useSidebarTabs } from './store';

/**
 * The signed-in person's sidebar tabs as nav entries. Call it where the
 * nav's gates are made (`use-nav-item-gates.ts`), demo builds only.
 */
export function useSidebarTabItems(): Accessor<readonly SidebarNextNavItem[]> {
  const store = useSidebarTabs();
  return createMemo(() => tabNavItems(store.tabs()));
}
