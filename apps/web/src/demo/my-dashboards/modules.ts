import { demoShows } from '@app/demo/settings/access';
import { openAgentsPage } from '@app/features/agents-view/primitives/open-page';
import { t } from '@app/lib/i18n';
import { paneRoute } from '@app/routes/app-route';
import { navigateToSidebarView } from '@components/app/app-sidebar/sidebar';
import type { NavIcon } from '@components/app/sidebar-next/nav-glyph';
import {
  isNavItemAvailable,
  SIDEBAR_NEXT_NAV_ITEMS,
  type SidebarNextNavItem,
} from '@components/app/sidebar-next/nav-items';
import { useNavItemGates } from '@components/app/sidebar-next/use-nav-item-gates';
import { useSplitLayout } from '@components/app/split-layout/layout';
import RoutineIcon from '@icon/system/regular/clock-clockwise.svg';
import ProjectIcon from '@icon/system/regular/cube.svg';
import ArtifactIcon from '@icon/system/regular/file-html.svg';
import ConnectionIcon from '@icon/system/regular/plugs-connected.svg';
import { type Accessor, createMemo } from 'solid-js';
import { DEMO_NAV_ORDER } from '../nav-order';

export type DashboardModule = {
  id: string;
  label: string;
  icon: NavIcon;
  available: boolean;
  open: () => void;
};

/** Navigation only. Module visibility never grants access to the module's data. */
export function useDashboardModules(): Accessor<DashboardModule[]> {
  const layout = useSplitLayout();
  const gates = useNavItemGates();
  const items = new Map<string, SidebarNextNavItem>(
    SIDEBAR_NEXT_NAV_ITEMS.map((item) => [item.id, item] as const)
  );
  const allowed = (id: string) => {
    const item = items.get(id);
    return !!item && isNavItemAvailable(item, gates());
  };

  // Keep the native agent page request, including its mobile history behavior.
  const agentLayout = {
    openWithSplit: (content, options) =>
      layout.openWithSplit(content, {
        ...options,
        preferNewSplit: true,
        allowDuplicate: true,
        referredFrom: 'sidebar',
      }),
  } satisfies Pick<typeof layout, 'openWithSplit'>;

  return createMemo(() => {
    const modules: DashboardModule[] = [];
    function add(
      id: string,
      label: string,
      icon: NavIcon,
      enabled: () => boolean,
      navigate: () => void
    ) {
      modules.push({
        id,
        label,
        icon,
        available: enabled(),
        open() {
          // A picker can outlive a permission change or a demo setting.
          if (enabled()) navigate();
        },
      });
    }

    for (const id of DEMO_NAV_ORDER) {
      const item = items.get(id);
      if (!item) continue;
      // The optional Drive shortcuts control sidebar placement. Their filters
      // are available inside Drive itself, subject to the Databases switch.
      const enabled = id.startsWith('drive-')
        ? () =>
            allowed('documents') &&
            (id !== 'drive-databases' || demoShows('databases'))
        : () => allowed(id);
      add(id, item.label, item.icon, enabled, () => {
        navigateToSidebarView({
          viewId: item.id,
          params: item.params,
          shiftKey: true,
          openWithSplit: layout.openWithSplit,
          referredFrom: 'sidebar',
        });
      });
    }

    add(
      'routines',
      t('agentWork.routines'),
      RoutineIcon,
      () => allowed('agents') && demoShows('routines'),
      () => openAgentsPage(agentLayout, 'routines')
    );
    add(
      'connections',
      t('settingsNav.tabIntegrations'),
      ConnectionIcon,
      () => allowed('agents') && demoShows('integrations-settings'),
      () => openAgentsPage(agentLayout, 'connections')
    );
    add(
      'artifacts',
      t('artifacts.title'),
      ArtifactIcon,
      () => allowed('agents'),
      () => openAgentsPage(agentLayout, 'artifacts')
    );
    add(
      'tasks-projects',
      t('viewMenus.projects'),
      ProjectIcon,
      () => allowed('tasks'),
      () => {
        // Projects is a nested Tasks route, as in the native phone dock.
        layout.openWithSplit(
          {
            type: 'component',
            id: 'tasks',
            entryMetadata: {
              route: paneRoute(
                { id: 'view-tasks', params: {} },
                { id: 'tasks-projects', params: { projectsTab: 'projects' } }
              ),
              search: { tasks: { tab: ['projects'] } },
            },
          },
          {
            preferNewSplit: true,
            allowDuplicate: true,
            referredFrom: 'sidebar',
          }
        );
      }
    );
    return modules;
  });
}
