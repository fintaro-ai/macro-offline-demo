import { DEMO_MODE } from '@app/demo/mode';
import type { MobileDockView } from '@components/app/mobile/mobile-dock-views';
import { createMemo } from 'solid-js';
import { tabIcon } from './icons';
import { useSidebarTabs } from './store';
import { tabNavId } from './tabs';

/**
 * Demo builds: the HTML pages the person added to the sidebar, as dock views
 * after the app's own, with the icon and name they chose.
 */
export function useSidebarTabDockViews() {
  const store = useSidebarTabs();
  return createMemo(() =>
    DEMO_MODE
      ? store.tabs().map((tab): MobileDockView => {
          const { icon, iconActive } = tabIcon(tab.icon);
          return {
            id: tabNavId(tab.documentId),
            label: tab.name,
            icon,
            iconActive,
          };
        })
      : []
  );
}
