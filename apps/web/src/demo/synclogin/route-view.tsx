// The SyncLogin screens on their own, `#/demo-synclogin/<screen>` (demo tools
// only; the route is mounted behind DEMO_MODE && DEMO_TOOLS). Loaded as its own
// chunk by `route.ts`, so the screens stay out of the startup bundle.
import { t } from '@app/lib/i18n';
import { useRouteParams } from '@app/lib/split-router';
import { Badge } from '@ui';
import { Match, Show, Switch } from 'solid-js';
import { DEMO_MODE } from '../mode';
import { DEMO_TOOLS } from '../tools';
import {
  AgentRequestDeniedScreen,
  AgentRequestExpiredScreen,
  AgentRequestGrantedScreen,
  AgentRequestScreen,
} from './connectors/agent-request';
import { ConnectFlowScreen } from './connectors/connect-flow';
import { ConnectorDetailScreen } from './connectors/connector-detail';
import { ConnectorsIndexScreen } from './connectors/connectors-index';
import { PrivacyScreen } from './connectors/privacy';
import { SessionsScreen } from './connectors/sessions';
import {
  ConnectBrowserScreen,
  ConnectCancelledScreen,
  ConnectFailedScreen,
  ConnectFromChatScreen,
  ConnectStartScreen,
  ConnectSuccessScreen,
  ConnectTimeoutScreen,
  ConnectWaitingScreen,
} from './connectors/views-flow';
import {
  ImportCardScreen,
  ImportDialogScreen,
  ImportDoneScreen,
  ImportFailedScreen,
  ImportInChatScreen,
  ImportRunningScreen,
  SessionDetailScreen,
  SessionEndedScreen,
} from './connectors/views-import';
import {
  ConnectorAddCustomScreen,
  ConnectorDisabledScreen,
  ConnectorDisconnectScreen,
  ConnectorOrgSetupScreen,
  ConnectorReauthScreen,
  ConnectorRenameScreen,
  ConnectorSettingsScreen,
  ConnectorsEmptyScreen,
  ConnectorsErrorScreen,
  ConnectorsLoadingScreen,
  ConnectorsMenuScreen,
  ConnectorsSearchEmptyScreen,
} from './connectors/views-list';
import {
  ConnectorsNoAccessScreen,
  IntegrationsSyncScreen,
  PrivacyDeleteEntryScreen,
  PrivacyExportScreen,
  PrivacyProcessorScreen,
  PrivacyProtocolScreen,
} from './connectors/views-privacy';
import { SyncLoginMark, SyncLoginWordmark } from './mark';
import { RequestScreen } from './requests/request-page';
import { RequestsScreen } from './requests/requests-page';
import { demoSyncloginRoute } from './route';
import { SyncloginScreenIndex } from './screen-index';
import {
  isSyncloginScreen,
  type SyncloginScreen,
  syncloginScreenHref,
} from './screen-list';
import { AgentActivityLogScreen } from './screens/agent-activity-log';
import { EmergencyStopScreen } from './screens/emergency-stop';
import { LoginAccount } from './screens/login-account';
import { LoginCompany } from './screens/login-company';
import { LoginConsentScreen } from './screens/login-consent';
import { LoginPasskeyScreen } from './screens/login-passkey';
import { NoAccessScreen } from './screens/no-access';
import { PermHistoryScreen } from './screens/perm-history';
import { PermTimedGrantScreen } from './screens/perm-timed-grant';
import { SettingsAppsAccessScreen } from './screens/settings-apps-access';
import { SettingsDevicesScreen } from './screens/settings-devices';
import { SettingsProfileScreen } from './screens/settings-profile';

/** Opens another screen of the demo, or the index for an empty name. */
function go(screen?: SyncloginScreen): void {
  location.hash = syncloginScreenHref(screen);
}

/**
 * The screen the route shows. The sign-in screens step through one another
 * as the sign-in does; the others stand alone.
 */
function ScreenPage(props: { screen?: SyncloginScreen; item?: string }) {
  return (
    <Switch fallback={<SyncloginScreenIndex />}>
      <Match when={props.screen === 'requests'}>
        <RequestsScreen />
      </Match>
      <Match when={props.screen === 'approve'}>
        <RequestScreen id={props.item} />
      </Match>
      <Match when={props.screen === 'login-account'}>
        <LoginAccount
          onPasskey={() => go('login-passkey')}
          onEmailCode={() => go()}
          onCompany={() => go('login-company')}
          onOtherAccount={() => go()}
          onBack={() => go()}
        />
      </Match>
      <Match when={props.screen === 'login-passkey'}>
        <LoginPasskeyScreen
          onCancel={() => go('login-account')}
          onDone={() => go('login-consent')}
        />
      </Match>
      <Match when={props.screen === 'login-company'}>
        <LoginCompany
          onDone={() => go('login-consent')}
          onBack={() => go('login-account')}
        />
      </Match>
      <Match when={props.screen === 'login-consent'}>
        <LoginConsentScreen onDone={() => go()} />
      </Match>
      <Match when={props.screen === 'settings-apps-access'}>
        <SettingsAppsAccessScreen />
      </Match>
      <Match when={props.screen === 'settings-devices'}>
        <SettingsDevicesScreen />
      </Match>
      <Match when={props.screen === 'settings-profile'}>
        <SettingsProfileScreen />
      </Match>
      <Match when={props.screen === 'perm-timed-grant'}>
        <PermTimedGrantScreen />
      </Match>
      <Match when={props.screen === 'perm-history'}>
        <PermHistoryScreen />
      </Match>
      <Match when={props.screen === 'emergency-stop'}>
        <EmergencyStopScreen />
      </Match>
      <Match when={props.screen === 'agent-activity-log'}>
        <AgentActivityLogScreen />
      </Match>
      <Match when={props.screen === 'no-access'}>
        <NoAccessScreen />
      </Match>
      <Match when={props.screen === 'connectors'}>
        <ConnectorsIndexScreen
          onOpen={() => go('connector-detail')}
          onConnect={() => go('connect')}
          onSessions={() => go('sessions')}
          onPrivacy={() => go('privacy')}
        />
      </Match>
      <Match when={props.screen === 'connector-detail'}>
        <ConnectorDetailScreen
          onBack={() => go('connectors')}
          onSessions={() => go('sessions')}
          onPrivacy={() => go('privacy')}
          onTimedGrant={() => go('perm-timed-grant')}
        />
      </Match>
      <Match when={props.screen === 'sessions'}>
        <SessionsScreen onBack={() => go('connectors')} />
      </Match>
      <Match when={props.screen === 'connect'}>
        <ConnectFlowScreen
          onBack={() => go('connectors')}
          onDone={() => go('connectors')}
        />
      </Match>
      <Match when={props.screen === 'agent-request'}>
        <AgentRequestScreen onOpenDetail={() => go('connector-detail')} />
      </Match>
      <Match when={props.screen === 'privacy'}>
        <PrivacyScreen
          onBack={() => go('connectors')}
          onConnectors={() => go('connectors')}
        />
      </Match>
      <Match when={props.screen === 'connectors-loading'}>
        <ConnectorsLoadingScreen />
      </Match>
      <Match when={props.screen === 'connectors-error'}>
        <ConnectorsErrorScreen />
      </Match>
      <Match when={props.screen === 'connectors-empty'}>
        <ConnectorsEmptyScreen />
      </Match>
      <Match when={props.screen === 'connectors-search-empty'}>
        <ConnectorsSearchEmptyScreen />
      </Match>
      <Match when={props.screen === 'connectors-menu'}>
        <ConnectorsMenuScreen />
      </Match>
      <Match when={props.screen === 'connector-add-custom'}>
        <ConnectorAddCustomScreen />
      </Match>
      <Match when={props.screen === 'connector-rename'}>
        <ConnectorRenameScreen />
      </Match>
      <Match when={props.screen === 'connector-disabled'}>
        <ConnectorDisabledScreen />
      </Match>
      <Match when={props.screen === 'connector-reauth'}>
        <ConnectorReauthScreen />
      </Match>
      <Match when={props.screen === 'connector-disconnect'}>
        <ConnectorDisconnectScreen />
      </Match>
      <Match when={props.screen === 'connector-settings'}>
        <ConnectorSettingsScreen />
      </Match>
      <Match when={props.screen === 'connector-org-setup'}>
        <ConnectorOrgSetupScreen />
      </Match>
      <Match when={props.screen === 'connect-start'}>
        <ConnectStartScreen />
      </Match>
      <Match when={props.screen === 'connect-browser'}>
        <ConnectBrowserScreen />
      </Match>
      <Match when={props.screen === 'connect-browser-failed'}>
        <ConnectBrowserScreen openFailed />
      </Match>
      <Match when={props.screen === 'connect-waiting'}>
        <ConnectWaitingScreen />
      </Match>
      <Match when={props.screen === 'connect-success'}>
        <ConnectSuccessScreen
          onOpenApps={() => go('connectors')}
          onDone={() => go('connectors')}
        />
      </Match>
      <Match when={props.screen === 'connect-failed'}>
        <ConnectFailedScreen />
      </Match>
      <Match when={props.screen === 'connect-cancelled'}>
        <ConnectCancelledScreen />
      </Match>
      <Match when={props.screen === 'connect-timeout'}>
        <ConnectTimeoutScreen />
      </Match>
      <Match when={props.screen === 'connect-from-chat'}>
        <ConnectFromChatScreen onConnect={() => go('connect-start')} />
      </Match>
      <Match when={props.screen === 'import'}>
        <ImportDialogScreen />
      </Match>
      <Match when={props.screen === 'import-running'}>
        <ImportRunningScreen />
      </Match>
      <Match when={props.screen === 'import-done'}>
        <ImportDoneScreen />
      </Match>
      <Match when={props.screen === 'import-failed'}>
        <ImportFailedScreen />
      </Match>
      <Match when={props.screen === 'import-in-chat'}>
        <ImportInChatScreen />
      </Match>
      <Match when={props.screen === 'import-card'}>
        <ImportCardScreen />
      </Match>
      <Match when={props.screen === 'session-detail'}>
        <SessionDetailScreen onBack={() => go('connectors')} />
      </Match>
      <Match when={props.screen === 'session-ended'}>
        <SessionEndedScreen />
      </Match>
      <Match when={props.screen === 'agent-request-granted'}>
        <AgentRequestGrantedScreen
          onOpenDetail={() => go('connector-detail')}
        />
      </Match>
      <Match when={props.screen === 'agent-request-denied'}>
        <AgentRequestDeniedScreen onOpenDetail={() => go('connector-detail')} />
      </Match>
      <Match when={props.screen === 'agent-request-expired'}>
        <AgentRequestExpiredScreen
          onOpenDetail={() => go('connector-detail')}
        />
      </Match>
      <Match when={props.screen === 'privacy-export'}>
        <PrivacyExportScreen />
      </Match>
      <Match when={props.screen === 'privacy-processor'}>
        <PrivacyProcessorScreen />
      </Match>
      <Match when={props.screen === 'privacy-protocol'}>
        <PrivacyProtocolScreen />
      </Match>
      <Match when={props.screen === 'privacy-delete-entry'}>
        <PrivacyDeleteEntryScreen />
      </Match>
      <Match when={props.screen === 'integrations-sync'}>
        <IntegrationsSyncScreen />
      </Match>
      <Match when={props.screen === 'connectors-no-access'}>
        <ConnectorsNoAccessScreen />
      </Match>
    </Switch>
  );
}

/**
 * Where the link above a screen leads: from a request and the emergency stop
 * to the list, from the list to SyncLogin's settings, from any other screen to
 * the index.
 */
function backLink(screen: SyncloginScreen | undefined): {
  href: string;
  label: string;
} {
  if (screen === 'approve' || screen === 'emergency-stop')
    return {
      href: syncloginScreenHref('requests'),
      label: t('demoSynclogin.reqToRequests'),
    };
  if (screen === 'requests')
    return {
      href: '#/settings/synclogin',
      label: t('demoSynclogin.reqToSettings'),
    };
  return { href: syncloginScreenHref(), label: t('demoSynclogin.name') };
}

/** The route's view: SyncLogin's name, a link back, then the screen. */
export function DemoSyncloginRouteView() {
  const params = useRouteParams(demoSyncloginRoute);
  const screen = () =>
    isSyncloginScreen(params.screen) ? params.screen : undefined;
  const back = () => backLink(screen());
  // SyncLogin's own pages: a card on the page's ground, under its name.
  const isRequestPage = () => screen() === 'approve' || screen() === 'requests';
  return (
    <div
      class="h-full min-h-0 overflow-y-auto"
      classList={{ 'bg-page': isRequestPage(), 'bg-panel': !isRequestPage() }}
    >
      <div class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6 mobile:p-4">
        <div class="flex items-center justify-between gap-3">
          <a
            href={back().href}
            class="rounded-md px-2 py-1 text-sm text-ink-muted outline-none not-touch:hover:text-ink focus-visible:outline-2 focus-visible:outline-ink touch:inline-flex touch:min-h-11 touch:items-center"
          >
            {`← ${back().label}`}
          </a>
          <Show when={isRequestPage()}>
            <span class="flex items-center gap-2 text-sm">
              <SyncLoginMark class="size-5" />
              <SyncLoginWordmark />
              <Badge size="sm" variant="outline">
                {t('demoSynclogin.demoBadge')}
              </Badge>
            </span>
          </Show>
        </div>
        {DEMO_MODE && DEMO_TOOLS && (
          <ScreenPage screen={screen()} item={params.item} />
        )}
      </div>
    </div>
  );
}
