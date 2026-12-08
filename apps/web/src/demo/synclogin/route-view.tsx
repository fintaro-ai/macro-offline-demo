// The SyncLogin screens on their own, `#/demo-synclogin/<screen>` (demo tools
// only; the route is mounted behind DEMO_MODE && DEMO_TOOLS). Loaded as its own
// chunk by `route.ts`, so the screens stay out of the startup bundle.
import { t } from '@app/lib/i18n';
import { useRouteParams } from '@app/lib/split-router';
import { Match, Switch } from 'solid-js';
import { DEMO_MODE } from '../mode';
import { DEMO_TOOLS } from '../tools';
import { AgentRequestScreen } from './connectors/agent-request';
import { ConnectFlowScreen } from './connectors/connect-flow';
import { ConnectorDetailScreen } from './connectors/connector-detail';
import { ConnectorsIndexScreen } from './connectors/connectors-index';
import { PrivacyScreen } from './connectors/privacy';
import { SessionsScreen } from './connectors/sessions';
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
import { MobileApprovalScreen } from './screens/mobile-approval';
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
function ScreenPage(props: { screen?: SyncloginScreen }) {
  return (
    <Switch fallback={<SyncloginScreenIndex />}>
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
      <Match when={props.screen === 'mobile-approval'}>
        <MobileApprovalScreen />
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
    </Switch>
  );
}

/** The route's view: a link back to the index, then the screen. */
export function DemoSyncloginRouteView() {
  const params = useRouteParams(demoSyncloginRoute);
  const screen = () =>
    isSyncloginScreen(params.screen) ? params.screen : undefined;
  return (
    <div class="h-full min-h-0 overflow-y-auto bg-panel">
      <div class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
        <a
          href={syncloginScreenHref()}
          class="self-start rounded-md px-2 py-1 text-sm text-ink-muted outline-none not-touch:hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
        >
          {`← ${t('demoSynclogin.name')}`}
        </a>
        {DEMO_MODE && DEMO_TOOLS && <ScreenPage screen={screen()} />}
      </div>
    </div>
  );
}
