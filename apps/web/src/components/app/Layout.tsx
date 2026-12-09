import { ViewSwitcherContext } from '@app/components/view-shell';
import { DEMO_MODE, demoFrameChromeless } from '@app/demo/mode';
import { demoShows } from '@app/demo/settings/access';
import Banner from '@app/features/auth/banner/Banner';
import { CalendarPermissionPrompt } from '@app/features/auth/CalendarPermissionPrompt';
import { GithubReauthenticationPrompt } from '@app/features/auth/GithubReauthenticationPrompt';
import { GmailReauthenticationPrompt } from '@app/features/auth/GmailReauthenticationPrompt';
import { CommandMenu } from '@app/features/command';
import { FavoritesCommands } from '@app/features/command/FavoritesCommands';
import {
  createMenuOpen,
  Launcher,
  setCreateMenuOpen,
} from '@app/features/command/Launcher';
import { SearchState } from '@app/features/command/mobile/mobileSearchState';
import {
  companyCreation,
  contactCreation,
} from '@app/features/crm/creation-adapter';
import { recordMerge } from '@app/features/crm/crm-merge';
import { DevStatusBar } from '@app/features/devtools/DevStatusBar';
import { GlobalBulkEditEntityModal } from '@app/features/entity/bulk-edit/BulkEditEntityModal';
import {
  AddInboxFlow,
  isAddInboxFlowRunning,
} from '@app/features/inbox/AddInboxFlow';
import { MacroMcpSetupModal } from '@app/features/integrations/mcp-setup/MacroMcpSetupModal';
import { AiUsageLimitDialog } from '@app/features/paywall/AiUsageLimitDialog';
import { observeAiUsageLimitMutations } from '@app/features/paywall/ai-usage-limit-handling';
import { observeRoutineLimitMutations } from '@app/features/paywall/routine-limit-handling';
import { MobileSettingsProvider } from '@app/features/settings/context/mobile-settings';
import { NativeShareSheet } from '@app/features/sharing/native-share-sheet/NativeShareSheet';
import { StatusBanner } from '@app/features/system-status/components/StatusBanner';
import { useBannerStatus } from '@app/features/system-status/primitives/use-banner-status';
import { ShowFeatureFlag, useFeatureFlag } from '@app/lib/analytics/posthog';
import { usePreference } from '@app/preferences/use-preference';
import { mountGlobalFocusListener } from '@app/signal/focus';
import { CreateChannelModal } from '@channel/CreateChannelModal';
import { GoToHotkeys } from '@components/app/app-sidebar/sidebar';
import { registerMailtoComposerHandler } from '@components/app/mailtoComposerHandler';
import { SidebarRail } from '@components/app/sidebar-next/sidebar-rail';
import { SingleSidebar } from '@components/app/sidebar-next/single-sidebar';
import { SidebarPrefsProvider } from '@components/app/sidebar-next/use-sidebar-prefs';
import { ViewSwitcher } from '@components/app/sidebar-next/view-switcher';
import {
  isSidebarVisible,
  SidebarVisibilityContext,
} from '@components/app/sidebarVisibility';
import { useIsAuthenticated } from '@core/auth';
import { UserCardDrawer } from '@core/component/UserCardDrawer';
import { useAiUsageLimitState } from '@core/constant/AiUsageLimitState';
import {
  enableSingleSidebar,
  enableTimeTracking,
  enableWhatsappLinked,
  WORKSPACE_SHELL,
} from '@core/constant/featureFlags';
import { usePaywallState } from '@core/constant/PaywallState';
import { attachGlobalDOMScope } from '@core/hotkey/hotkeys';
import { isMobile } from '@core/mobile/isMobile';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { useNativeNavigationEdge } from '@core/mobile/nativeNavigationEdge';
import { followViewportHeight } from '@core/mobile/viewport-insets';
import { virtualKeyboardVisible } from '@core/mobile/virtualKeyboard';
import { hasLoginCookie, updateCookie } from '@core/util/cookies';
import { lazy } from '@core/util/lazy';
import { lazyNamed } from '@core/util/lazyNamed';
import { isDesktopPlatform } from '@core/util/platform';
import { useDesktopZoom } from '@macro/tauri/zoom';
import { queryClient } from '@queries/client';
import { useLocation } from '@solidjs/router';
import { cn } from '@ui';
import {
  createEffect,
  createMemo,
  Match,
  onCleanup,
  onMount,
  type ParentProps,
  Show,
  Suspense,
  Switch,
} from 'solid-js';
import { match } from 'ts-pattern';
import { BundleUpdateProgressBar } from './BundleUpdateProgressBar';
import { DesktopTitleBar } from './DesktopTitleBar';
import { dockPosition } from './dock-prefs';
import { useFirstRunSetup } from './FirstRunSetup';
import GlobalShortcuts from './GlobalHotkeys';
import { ItemDndProvider } from './ItemDragAndDrop';
import { FloatRegion } from './mobile/float-regions/FloatRegion';
import { FloatRegionHost } from './mobile/float-regions/FloatRegionHost';
import { MobileDockRow } from './mobile/MobileDockRow';
import { installRowPress } from './mobile/rowPress';
import { SwipeDownDismissKeyboard } from './mobile/SwipeDownDismissKeyboard';
import { SessionExpiredRedirect } from './SessionExpiredRedirect';
import { useCloseTabShortcut } from './tab-layout/close-tab-shortcut';
import { hasDesktopTitleBar } from './tab-layout/desktop-tabs-support';
import { useAppSquishHandlers } from './useAppSquishHandlers';

const StarterDatabase = lazy(async () => {
  const module = await import(
    '../../features/block-database/views/starter-database'
  );
  return { default: module.StarterDatabase };
});

// Modals and mobile-only surfaces stay out of the entry chunk; each one
// renders inside a Suspense boundary and loads when it first mounts.
const Paywall = lazyNamed(
  () => import('@app/features/paywall/Paywall'),
  'Paywall'
);
const WhatsAppHistoryImportPrompt = lazyNamed(
  () =>
    import('@app/features/whatsapp-linked/components/history-import-prompt'),
  'WhatsAppHistoryImportPrompt'
);
const LocalRuntimeHost = lazyNamed(
  () => import('@app/features/local-runtime/local-runtime-host'),
  'LocalRuntimeHost'
);
const PropertyEditorModal = lazyNamed(
  () => import('@app/features/property/editor/PropertyEditorModal'),
  'PropertyEditorModal'
);
// The workspace shell (`WORKSPACE_SHELL`): its look and frame (sidebar, team
// bar, island, phone tab bar) load only while it is on, so macro main carries none of it.
const WorkspaceShellLook = lazyNamed(
  () => import('@app/features/workspace-shell/views/frame'),
  'WorkspaceShellLook'
);
const WorkspaceSidebar = lazyNamed(
  () => import('@app/features/workspace-shell/views/frame'),
  'WorkspaceSidebar'
);
const WorkspaceMain = lazyNamed(
  () => import('@app/features/workspace-shell/views/frame'),
  'WorkspaceMain'
);
const WorkspaceMobileTabs = lazyNamed(
  () => import('@app/features/workspace-shell/views/frame'),
  'WorkspaceMobileTabs'
);
const MobileSettings = lazyNamed(
  () => import('@app/features/settings/MobileSettings'),
  'MobileSettings'
);
// The CRM create dialogs pull in the database views and table model.
const CreateCompanyModal = lazyNamed(
  () => import('@app/features/crm/crm-create'),
  'CreateCompanyModal'
);
const CreateContactModal = lazyNamed(
  () => import('@app/features/crm/crm-create'),
  'CreateContactModal'
);
const CrmMergeModal = lazyNamed(
  () => import('@app/features/crm/crm-merge-dialog'),
  'CrmMergeModal'
);

/** True from the first time `opened` is, so a dialog loads on first open and can animate closed. */
function hasOpened(opened: () => boolean) {
  return createMemo((seen: boolean) => seen || opened(), false);
}

/**
 * The frame every page renders in: the macOS title bar, dialogs that can open
 * anywhere (the paywall reads mobile settings), and the page itself. App chrome lives in `AppChrome`, inside the
 * routes that show it.
 */
export function RootFrame(props: ParentProps) {
  const hasOverlayTitleBar = hasDesktopTitleBar();
  const { paywallOpen, showPaywall } = usePaywallState();
  const { usageLimitOpen } = useAiUsageLimitState();
  const location = useLocation();

  onCleanup(observeAiUsageLimitMutations(queryClient));
  onCleanup(observeRoutineLimitMutations(queryClient));

  useAppSquishHandlers();
  // Here rather than in GlobalShortcuts so zoom also works on the pages that
  // render without app chrome (login, booking, meetings).
  useDesktopZoom();
  useCloseTabShortcut();

  // save last_path to cookie
  createEffect(() => {
    const path = location.pathname;
    const currentDate = new Date();
    const oneYearFromNow = new Date(
      currentDate.setFullYear(currentDate.getFullYear() + 1)
    );
    const ONE_YEAR_IN_SECONDS = 31536000;
    updateCookie('last_path', path, {
      maxAge: ONE_YEAR_IN_SECONDS,
      expires: oneYearFromNow,
      path: '/',
      sameSite: 'Lax',
    });
  });

  onMount(() => {
    onCleanup(installRowPress());
    if (sessionStorage.getItem('showUpgradeModal') === 'true') {
      showPaywall();
      sessionStorage.removeItem('showUpgradeModal');
    }
  });

  mountGlobalFocusListener();

  attachGlobalDOMScope(document.body);

  return (
    <MobileSettingsProvider>
      <div
        ref={followViewportHeight}
        class={cn(
          'relative flex flex-col justify-between not-touch:bg-page touch:bg-panel w-dvw h-dvh pl-(--safe-left) pr-(--safe-right)',
          hasOverlayTitleBar && 'pt-[40px]'
        )}
      >
        <Show when={hasOverlayTitleBar}>
          <DesktopTitleBar />
        </Show>
        <Show when={WORKSPACE_SHELL}>
          <Suspense>
            <WorkspaceShellLook />
          </Suspense>
        </Show>
        <BundleUpdateProgressBar />
        <Show when={paywallOpen() && (!DEMO_MODE || demoShows('billing'))}>
          <Suspense>
            <Paywall />
          </Suspense>
        </Show>
        <Show when={usageLimitOpen()}>
          <AiUsageLimitDialog />
        </Show>
        <div class="min-h-0 flex-1 flex flex-col">
          {/* Route loading must not detach the frame. Routes draw their own
                loading state, so the frame adds none. */}
          <Suspense>{props.children}</Suspense>
        </div>
        <SwipeDownDismissKeyboard />
        <DevStatusBar />
      </div>
    </MobileSettingsProvider>
  );
}

/** A page's content area: the space the app chrome or a full-screen shell leaves. */
export function PageContent(props: ParentProps) {
  return (
    <div class="flex-1 w-full min-h-0 font-sans text-ink caret-current">
      {props.children}
    </div>
  );
}

/**
 * The app's chrome — rail, hotkeys, command menu, launcher, global modals,
 * and the mobile dock — around a page. Route shells supply the providers and
 * content; auth, booking, and meeting pages render without this chrome.
 */
const MobileCallIsland = lazyNamed(
  () => import('../../features/channel/Call/views/MobileCallIsland'),
  'MobileCallIsland'
);
const RunningTimerBanner = lazyNamed(
  () => import('../../features/time-tracking/running-timer-indicator'),
  'RunningTimerBanner'
);
// Demo builds only: in a chromeless variant frame the page around it draws
// the navigation, and this reports and drives the app's own instead.
const DemoFrameNav = DEMO_MODE
  ? lazyNamed(() => import('@app/demo/variants/frame-nav'), 'FrameNavBridge')
  : () => null;

/**
 * Lays the rail out against the edge chosen in Settings → Dock. Reversing the
 * direction keeps the rail first in the DOM, and so first in tab order, on
 * every edge.
 */
const dockFlexDirection = () =>
  match(dockPosition())
    .with('left', () => 'flex-row')
    .with('right', () => 'flex-row-reverse')
    .with('top', () => 'flex-col')
    .with('bottom', () => 'flex-col-reverse')
    .exhaustive();

export function AppChrome(props: ParentProps) {
  // Demo builds only: a variant frame loaded with `?demo-chrome=none` draws
  // no sidebar, rail or dock (src/demo/variants/frame-nav.tsx).
  const chromeless = DEMO_MODE && demoFrameChromeless();
  const isAuthenticated = useIsAuthenticated();
  const navigationEdge = useNativeNavigationEdge();
  const dockEdge = (): 'left' | 'right' | 'bottom' =>
    SearchState.isOpen() ? 'bottom' : navigationEdge();
  const navigationInset = (side: 'left' | 'right') =>
    !chromeless && isTouchDevice() && isAuthenticated() && dockEdge() === side
      ? 'var(--native-navigation-content-inset, calc(var(--mobile-chrome-button-size) + 2 * var(--mobile-chrome-gutter)))'
      : '0px';
  // A login cookie shows the rail while sign-in is confirmed; a stale one
  // goes through SessionExpiredRedirect instead of leaving the app blank.
  const sidebarVisible = () =>
    !chromeless &&
    !isTouchDevice() &&
    (isAuthenticated() === true ||
      (isAuthenticated() === undefined && hasLoginCookie()));
  // Until the flag answers, the rail stays: it is what the boot shell paints.
  const singleSidebarFlag = useFeatureFlag(enableSingleSidebar);
  const singleSidebar = () =>
    sidebarVisible() && singleSidebarFlag().enabled === true;
  // Collapsed, the single sidebar is the icon rail again. v2: earlier builds
  // saved this from a Cmd+. that also toggled each split's own navigation.
  const [singleSidebarCollapsed, setSingleSidebarCollapsed] =
    usePreference<boolean>('macro:pref:single-sidebar:collapsed:v2', {
      default: false,
    });

  // Route mailto: links (via openExternalUrl) to the in-app email composer.
  registerMailtoComposerHandler();
  useFirstRunSetup();
  const { status: systemStatus, dismiss: dismissSystemStatus } =
    useBannerStatus();

  const companyDialogUsed = hasOpened(companyCreation.open);
  const contactDialogUsed = hasOpened(
    () => contactCreation.target() !== undefined
  );
  const mergeDialogUsed = hasOpened(recordMerge.open);

  return (
    <SidebarVisibilityContext.Provider value={sidebarVisible}>
      <Show when={isAuthenticated() === true}>
        <Suspense>
          <StarterDatabase />
        </Suspense>
      </Show>
      <Suspense>
        <Show when={isAuthenticated()}>
          <GithubReauthenticationPrompt />
          <GmailReauthenticationPrompt />
          <CalendarPermissionPrompt />
          <ShowFeatureFlag flag={enableWhatsappLinked}>
            <Suspense>
              <WhatsAppHistoryImportPrompt />
            </Suspense>
          </ShowFeatureFlag>
          <GlobalShortcuts />
          <Show when={!isTouchDevice()}>
            <GoToHotkeys />
            <Suspense>
              <FavoritesCommands />
              <CommandMenu />
            </Suspense>
          </Show>
          <Suspense>
            <PropertyEditorModal />
          </Suspense>
          <GlobalBulkEditEntityModal />
          <Show when={isDesktopPlatform()}>
            <LocalRuntimeHost />
          </Show>
          <NativeShareSheet />
          <MacroMcpSetupModal />
          <CreateChannelModal />
          <Show when={companyDialogUsed()}>
            <Suspense>
              <CreateCompanyModal />
            </Suspense>
          </Show>
          <Show when={contactDialogUsed()}>
            <Suspense>
              <CreateContactModal />
            </Suspense>
          </Show>
          <Show when={mergeDialogUsed()}>
            <Suspense>
              <CrmMergeModal />
            </Suspense>
          </Show>
          <Show when={isAddInboxFlowRunning()}>
            <AddInboxFlow />
          </Show>
        </Show>
        <Show when={isAuthenticated() === false}>
          <Show when={hasLoginCookie()} fallback={<Banner />}>
            <SessionExpiredRedirect />
          </Show>
        </Show>
      </Suspense>
      <Show when={systemStatus()}>
        {(status) => (
          <StatusBanner {...status()} onDismiss={dismissSystemStatus} />
        )}
      </Show>
      {/* The banner already sits below the status bar on touch devices. */}
      <div
        class={cn(
          'min-h-0 flex-1 flex',
          // The shell's sidebar always stands at the left: it is not a dock.
          sidebarVisible() &&
            (WORKSPACE_SHELL ? 'flex-row' : dockFlexDirection())
        )}
        style={{
          'padding-left': navigationInset('left'),
          'padding-right': navigationInset('right'),
        }}
        classList={{ 'touch:[--safe-top:0px]': systemStatus() !== undefined }}
      >
        <ItemDndProvider>
          {/* The rail and each view's switcher share the rail preferences. */}
          <SidebarPrefsProvider>
            <ViewSwitcherContext.Provider
              value={chromeless ? undefined : ViewSwitcher}
            >
              <Switch>
                <Match when={chromeless}>
                  <Suspense>
                    <DemoFrameNav />
                  </Suspense>
                </Match>
                <Match when={WORKSPACE_SHELL && sidebarVisible()}>
                  <Suspense>
                    <WorkspaceSidebar />
                  </Suspense>
                </Match>
                <Match when={singleSidebar() && !singleSidebarCollapsed()}>
                  <SingleSidebar
                    onCollapse={() => setSingleSidebarCollapsed(true)}
                  />
                </Match>
                <Match when={singleSidebar()}>
                  <SidebarRail
                    onExpand={() => setSingleSidebarCollapsed(false)}
                  />
                </Match>
                <Match when={isSidebarVisible()}>
                  <SidebarRail />
                </Match>
              </Switch>
              <PageContent>
                {/* Route loading must not detach the chrome or mobile
                    navigation; the route draws its own loading state.
                    `WORKSPACE_SHELL` never changes while the page runs, so the
                    route is never remounted by this switch. */}
                <Show
                  when={WORKSPACE_SHELL}
                  fallback={<Suspense>{props.children}</Suspense>}
                >
                  <div data-workspace-content class="flex size-full flex-col">
                    {/* The frame's own loading never detaches the route. */}
                    <Suspense>
                      <WorkspaceMain touch={isTouchDevice()}>
                        <Suspense>{props.children}</Suspense>
                      </WorkspaceMain>
                    </Suspense>
                  </div>
                </Show>
              </PageContent>
            </ViewSwitcherContext.Provider>
          </SidebarPrefsProvider>
        </ItemDndProvider>
      </div>
      <Show when={isTouchDevice() && isAuthenticated()}>
        <FloatRegionHost navigationEdge={dockEdge()} />
        <Suspense>
          <MobileCallIsland />
        </Suspense>
        <ShowFeatureFlag flag={enableTimeTracking}>
          <Suspense>
            <RunningTimerBanner />
          </Suspense>
        </ShowFeatureFlag>
        <Suspense>
          <UserCardDrawer />
        </Suspense>
        <Show when={isMobile()}>
          <Suspense>
            <MobileSettings />
          </Suspense>
        </Show>
        {/* Search owns its filters at the top; suppress background composers. */}
        <FloatRegion
          region="accessory"
          priority={100}
          active={SearchState.isOpen}
        />
        <FloatRegion
          region="dock"
          active={() =>
            chromeless
              ? SearchState.isOpen()
              : !virtualKeyboardVisible() || SearchState.isOpen()
          }
        >
          <Show
            when={WORKSPACE_SHELL}
            fallback={<MobileDockRow vertical={dockEdge() !== 'bottom'} />}
          >
            <Suspense>
              <WorkspaceMobileTabs />
            </Suspense>
          </Show>
        </FloatRegion>
      </Show>
      <Suspense>
        <Show when={isAuthenticated()}>
          <Launcher open={createMenuOpen()} onOpenChange={setCreateMenuOpen} />
        </Show>
      </Suspense>
    </SidebarVisibilityContext.Provider>
  );
}
