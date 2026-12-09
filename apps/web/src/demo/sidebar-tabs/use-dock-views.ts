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
  // The hook reads the user context: call it in demo builds only, so a build
  // (or test) without that provider never reaches it.
  const store = DEMO_MODE ? useSidebarTabs() : undefined;
  return createMemo(() =>
    store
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
