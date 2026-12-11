import { financeEnabled } from '@app/demo/finance/enabled';
import type { ListView } from '@app/constants/list-views';
import {
  type DriveTypeNavId,
  demoDriveSearch,
  driveTypeNavIdOf,
  isDriveTypeNavId,
} from '@app/demo/drive-types';
import { DEMO_MODE } from '@app/demo/mode';
import { openDocumentId, tabContent } from '@app/demo/sidebar-tabs/nav';
import { useSidebarTabs } from '@app/demo/sidebar-tabs/store';
import {
  isTabNavId,
  type TabNavId,
  tabDocumentId,
  tabNavId,
} from '@app/demo/sidebar-tabs/tabs';
import { CALENDAR_VIEW_ID } from '@app/features/calendar-view/types';
import type { MobileSearchRouteState } from '@app/features/command/mobile/mobile-search-route-state';
import { useUnifiedNotificationsFlag } from '@app/features/notifications-inbox/use-unified-notifications-flag';
import {
  reviewsTabSearch,
  reviewsTabSearchCodec,
} from '@app/features/reviews-view/reviews-tab-search';
import type { SplitLocation } from '@app/lib/split-router';
import { paneRoute } from '@app/routes/app-route';
import { globalSplitManager } from '@app/signal/splitLayout';
import { useSettingsState } from '@core/constant/SettingsState';
import { isNativeMobilePlatform } from '@core/mobile/isNativeMobilePlatform';
import { type Accessor, createMemo, useContext } from 'solid-js';
import { SplitLayoutContext } from '../split-layout/context';
import { useSplitLayout } from '../split-layout/layout';
import { isMobileNavViewId, type MobileNavViewId } from './mobile-nav-views';

/**
 * Everything the dock can navigate to: the pill-row views plus the list views
 * only reachable through the Views menu or the dynamic nav button (folders,
 * companies, …).
 */
export type MobileDockNavId =
  | ListView
  | 'calendar'
  | 'projects'
  | 'reviews'
  | 'booking-links'
  | 'external'
  | 'passwords'
  | 'finance'
  | 'settings'
  // Demo builds: Drive's type entries (src/demo/drive-types.ts).
  | DriveTypeNavId
  // Demo builds: HTML pages added to the sidebar (src/demo/sidebar-tabs).
  | TabNavId;

function mobileNavContent(id: Exclude<MobileDockNavId, 'settings'>) {
  // Demo builds: a sidebar tab opens its HTML page.
  if (DEMO_MODE && isTabNavId(id)) return tabContent(tabDocumentId(id) ?? '');
  if (id === 'projects') {
    return {
      type: 'component' as const,
      id: 'tasks',
      entryMetadata: {
        route: paneRoute(
          { id: 'view-tasks', params: {} },
          { id: 'tasks-projects', params: { projectsTab: 'projects' } }
        ),
        search: { tasks: { tab: ['projects'] } },
      },
    };
  }
  if (id === 'tasks') {
    return {
      type: 'component' as const,
      id,
      entryMetadata: {
        route: paneRoute({ id: 'view-tasks', params: {} }),
        search: { tasks: { tab: ['my-tasks'] } },
      },
    };
  }
  // Demo builds: a type entry opens Drive's root, where its Type filter
  // applies (Recent lists no databases or forms and has no Type filter).
  if (DEMO_MODE && isDriveTypeNavId(id)) {
    return {
      type: 'component' as const,
      id: 'documents',
      entryMetadata: {
        route: paneRoute({ id: 'drive', params: {} }),
        search: demoDriveSearch(id),
      },
    };
  }
  if (id === 'documents') {
    return {
      type: 'component' as const,
      id,
      entryMetadata: {
        route: paneRoute(
          { id: 'drive', params: {} },
          { id: 'drive-tab', params: { tab: 'recent' } }
        ),
      },
    };
  }

  if (id === 'reviews') {
    return {
      type: 'component' as const,
      id,
      entryMetadata: {
        search: {
          [reviewsTabSearch.namespace]: reviewsTabSearchCodec.serialize({
            tab: 'all',
          }),
        },
      },
    };
  }
  return {
    type: 'component' as const,
    id: id === 'calendar' ? CALENDAR_VIEW_ID : id,
  };
}

/** The mobile navigation view represented by the foreground split content. */
export function useForegroundMobileView(): Accessor<
  MobileNavViewId | undefined
> {
  return createMemo(() => {
    const content = globalSplitManager()?.activeSplit()?.content();
    if (!content) return undefined;
    if (content.type !== 'component') return undefined;
    if (content.id === 'tasks') {
      const location = content.entryMetadata as SplitLocation | undefined;
      const projectRoute = location?.route?.matches.some((match) =>
        match.id.startsWith('tasks-project')
      );
      if (projectRoute) return 'projects';
    }
    if (content.id === 'tasks-projects') return 'projects';
    // The unified Notifications view is the dock's bell.
    if (content.id === 'notifications') return 'home';
    return isMobileNavViewId(content.id) ? content.id : undefined;
  });
}

/**
 * The dock button the foreground view lights: the foreground view, or in demo
 * builds the drive type entry Drive is filtered to.
 */
export function useForegroundMobileDockView(): Accessor<
  MobileNavViewId | 'finance' | DriveTypeNavId | TabNavId | undefined
> {
  const view = useForegroundMobileView();
  // Demo builds only: the hook reads the user context, which other builds
  // (and bare tests) may not provide.
  const tabs = DEMO_MODE ? useSidebarTabs() : undefined;
  return () => {
    // Demo builds: the page of a sidebar tab lights that tab.
    if (tabs) {
      const content = globalSplitManager()?.activeSplit()?.content();
      if (
        financeEnabled &&
        content?.type === 'component' &&
        content.id === 'finance'
      )
        return 'finance';
      const documentId = content && openDocumentId(content);
      if (documentId && tabs.has(documentId)) return tabNavId(documentId);
    }
    const current = view();
    if (!DEMO_MODE || current !== 'documents') return current;
    const content = globalSplitManager()?.activeSplit()?.content();
    return driveTypeNavIdOf(content?.entryMetadata) ?? current;
  };
}

/**
 * Navigate to a nav view from the pill row. Native mobile stacks panes, and
 * the stack resets to just that view: nav views never show a back button,
 * so nothing may sit behind them.
 * Otherwise switching between nav views replaces in place (mergeHistory), and
 * from an entity it navigates forward. Settings toggles the settings split.
 */
function resumes(id: MobileDockNavId): boolean {
  if (id === 'search') return false;
  // Demo builds: Drive and its type entries open where the entry points, not
  // on a list one of them left filtered (src/demo/drive-types.ts).
  if (DEMO_MODE && demoDriveSearch(id) !== undefined) return false;
  return true;
}

export function useMobileNavNavigate(): (id: MobileDockNavId) => void {
  const { openWithSplit, replaceAllSplits } = useSplitLayout();
  const dockParking = useContext(SplitLayoutContext)?.dockParking;
  const { toggleSettings } = useSettingsState();
  const unifiedNotifications = useUnifiedNotificationsFlag();

  return (id) => {
    if (id === 'settings') {
      toggleSettings();
      return;
    }
    // The bell labelled Notifications opens the unified view when it's on.
    const content =
      id === 'home' && unifiedNotifications()
        ? { type: 'component' as const, id: 'notifications' }
        : mobileNavContent(id);
    if (isNativeMobilePlatform()) {
      const routeState: MobileSearchRouteState | undefined =
        id === 'search' ? { sessionId: crypto.randomUUID() } : undefined;
      // Search taps intentionally start a new search session.
      const replaceOptions = { routeState, resume: resumes(id) };
      // The bell opens one of Home and Notifications; the other (Home is
      // where the app starts) is never shown by the dock again.
      const bellElsewhere = unifiedNotifications() ? 'home' : 'notifications';
      if (dockParking)
        dockParking.show(
          content,
          replaceOptions,
          (view) => view !== bellElsewhere
        );
      else replaceAllSplits(content, replaceOptions);
      return;
    }
    const fgContent = globalSplitManager()?.activeSplit()?.content();
    const isOnNavView = fgContent?.type === 'component';
    openWithSplit(content, {
      resume: resumes(id),
      mergeHistory: isOnNavView,
      // Route through the router so an existing pane receives the default tab.
      search:
        ['documents', 'reviews', 'projects', 'tasks'].includes(id) ||
        (DEMO_MODE && isDriveTypeNavId(id))
          ? {}
          : undefined,
    });
  };
}
