import { MacroMarkIcon } from '@app/features/onboarding/components/macro-mark-icon';
import {
  SettingsCard,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import CalendarIcon from '@icon/system/regular/calendar-blank.svg';
import ChatIcon from '@icon/system/regular/chat-circle.svg';
import ReceiptIcon from '@icon/system/regular/credit-card.svg';
import PhoneIcon from '@icon/system/regular/device-mobile-speaker.svg';
import EnvelopeIcon from '@icon/system/regular/envelope-simple.svg';
import FolderIcon from '@icon/system/regular/folder-simple.svg';
import LaptopIcon from '@icon/system/regular/laptop.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import { Avatar, Button, cn, ToggleSwitch } from '@ui';
import { type Component, For, type JSX, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { DEMO_TEAM, DEMO_VIEWER } from '../seed/world';
import { PasskeyGlyph, SyncLoginMark } from './mark';

type PasskeyId = 'laptop' | 'phone';
type DeviceId = 'browser' | 'phone-app';
type AppId = 'macro' | 'mail' | 'calendar' | 'files' | 'chat' | 'invoices';
type RequestState = 'pending' | 'allowed' | 'denied';

type AppEntry = {
  id: AppId;
  icon: Component<{ class?: string }>;
  label: () => string;
  scopes: () => string;
};

const APPS: readonly AppEntry[] = [
  {
    id: 'macro',
    icon: (props) => <MacroMarkIcon class={cn('h-3 w-[18px]', props.class)} />,
    label: () => t('demoSynclogin.appMacro'),
    scopes: () =>
      [
        t('demoSynclogin.scopeProfile'),
        t('demoSynclogin.scopeEmail'),
        t('demoSynclogin.scopeTeam'),
      ].join(', '),
  },
  {
    id: 'mail',
    icon: EnvelopeIcon,
    label: () => t('demoSynclogin.appMail'),
    scopes: () =>
      [t('demoSynclogin.scopeProfile'), t('demoSynclogin.scopeEmail')].join(
        ', '
      ),
  },
  {
    id: 'calendar',
    icon: CalendarIcon,
    label: () => t('demoSynclogin.appCalendar'),
    scopes: () =>
      [t('demoSynclogin.scopeProfile'), t('demoSynclogin.scopeEmail')].join(
        ', '
      ),
  },
  {
    id: 'files',
    icon: FolderIcon,
    label: () => t('demoSynclogin.appFiles'),
    scopes: () =>
      [t('demoSynclogin.scopeProfile'), t('demoSynclogin.scopeTeam')].join(
        ', '
      ),
  },
  {
    id: 'chat',
    icon: ChatIcon,
    label: () => t('demoSynclogin.appChat'),
    scopes: () => t('demoSynclogin.scopeProfile'),
  },
  {
    id: 'invoices',
    icon: ReceiptIcon,
    label: () => t('demoSynclogin.appInvoices'),
    scopes: () =>
      [t('demoSynclogin.scopeProfile'), t('demoSynclogin.scopeTeam')].join(
        ', '
      ),
  },
];

/** Settings › SyncLogin: the account behind Macro's sign-in. Demo tools only. */
export function SyncLoginSettings() {
  const [state, setState] = createStore({
    passkeys: ['laptop', 'phone'] as PasskeyId[],
    devices: ['browser', 'phone-app'] as DeviceId[],
    apps: APPS.map((app) => app.id),
    selectedApp: 'macro' as AppId,
    emailCode: true,
    usageData: false,
    calendarRequest: 'pending' as RequestState,
    agents: { assistant: true, bookkeeping: true },
  });

  const passkeyLabel = (id: PasskeyId) =>
    id === 'laptop'
      ? t('demoSynclogin.passkeyLaptop')
      : t('demoSynclogin.passkeyPhone');
  const deviceLabel = (id: DeviceId) =>
    id === 'browser'
      ? t('demoSynclogin.deviceBrowser')
      : t('demoSynclogin.devicePhoneApp');
  const selectedApp = () =>
    APPS.find(
      (app) => app.id === state.selectedApp && state.apps.includes(app.id)
    );

  const removePasskey = (id: PasskeyId) => {
    setState('passkeys', (ids) => ids.filter((each) => each !== id));
    toast.success(t('demoSynclogin.removed', { name: passkeyLabel(id) }));
  };
  const signOutDevice = (id: DeviceId) => {
    setState('devices', (ids) => ids.filter((each) => each !== id));
    toast.success(
      t('demoSynclogin.signedOutDevice', { name: deviceLabel(id) })
    );
  };
  const removeApp = (app: AppEntry) => {
    setState('apps', (ids) => ids.filter((each) => each !== app.id));
    setState('selectedApp', 'macro');
    toast.success(t('demoSynclogin.removed', { name: app.label() }));
  };

  return (
    <SettingsPage
      title={t('demoSynclogin.name')}
      icon={<SyncLoginMark class="size-6" />}
      description={t('demoSynclogin.settingsDescription')}
    >
      <SettingsCard>
        <div class="flex items-center gap-4 px-4 py-4">
          <div class="size-14 shrink-0">
            <Avatar size="fill">
              <Avatar.Image src={DEMO_VIEWER.avatarUrl} alt="" />
              <Avatar.Fallback>
                {DEMO_VIEWER.firstName.charAt(0)}
              </Avatar.Fallback>
            </Avatar>
          </div>
          <div class="flex min-w-0 grow flex-col">
            <span class="truncate text-base font-medium text-ink">
              {DEMO_VIEWER.name}
            </span>
            <span class="truncate text-sm text-ink-muted">
              {DEMO_VIEWER.email}
            </span>
          </div>
          <span class="flex shrink-0 items-center gap-1.5 rounded-full border border-edge px-2.5 py-1 text-xs text-ink-muted">
            <span class="size-1.5 rounded-full bg-success" aria-hidden="true" />
            {t('demoSynclogin.connected')}
          </span>
        </div>
      </SettingsCard>

      <SettingsSection
        title={t('demoSynclogin.signInSection')}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => toast.success(t('demoSynclogin.passkeyAdded'))}
          >
            {t('demoSynclogin.addPasskey')}
          </Button>
        }
      >
        <SettingsCard>
          <For each={state.passkeys}>
            {(id, index) => (
              <SettingsRow
                label={
                  <span class="flex items-center gap-2.5">
                    <PasskeyGlyph class="size-4 text-ink-muted" />
                    {passkeyLabel(id)}
                  </span>
                }
                description={
                  index() === 0
                    ? t('demoSynclogin.usedToday')
                    : t('demoSynclogin.usedDaysAgo', { count: 3 })
                }
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removePasskey(id)}
                >
                  {t('demoSynclogin.remove')}
                </Button>
              </SettingsRow>
            )}
          </For>
          <SettingsRow
            label={t('demoSynclogin.emailCode')}
            description={t('demoSynclogin.emailCodeDescription')}
          >
            <ToggleSwitch
              size="md"
              checked={state.emailCode}
              onChange={(checked) => setState('emailCode', checked)}
              aria-label={t('demoSynclogin.emailCode')}
            />
          </SettingsRow>
          <SettingsRow
            label={t('demoSynclogin.companySignIn')}
            description={t('demoSynclogin.companySignInDescription', {
              company: DEMO_TEAM.name,
            })}
          >
            <span class="text-sm text-ink-muted">{DEMO_TEAM.domain}</span>
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.appsSection')}
        description={t('demoSynclogin.appsDescription')}
      >
        <div
          role="list"
          class="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1"
        >
          <For each={APPS.filter((app) => state.apps.includes(app.id))}>
            {(app) => (
              <div role="listitem" class="snap-start">
                <AppTile
                  icon={app.icon}
                  label={app.label()}
                  selected={state.selectedApp === app.id}
                  onClick={() => setState('selectedApp', app.id)}
                />
              </div>
            )}
          </For>
        </div>
        <Show when={selectedApp()}>
          {(app) => (
            <SettingsCard>
              <SettingsRow
                label={app().label()}
                description={t('demoSynclogin.appSees', {
                  scopes: app().scopes(),
                })}
              >
                <Show
                  when={app().id !== 'macro'}
                  fallback={
                    <span class="text-sm text-ink-muted">
                      {t('demoSynclogin.thisApp')}
                    </span>
                  }
                >
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    onClick={() => removeApp(app())}
                  >
                    {t('demoSynclogin.removeAccess')}
                  </Button>
                </Show>
              </SettingsRow>
            </SettingsCard>
          )}
        </Show>
      </SettingsSection>

      <SettingsSection
        title={t('demoSynclogin.agentsSection')}
        description={t('demoSynclogin.agentsDescription')}
      >
        <SettingsCard>
          <SettingsRow
            label={
              <AgentLabel>
                {t('demoSynclogin.agentRequest', {
                  agent: t('demoSynclogin.agentAssistant'),
                })}
              </AgentLabel>
            }
            description={t('demoSynclogin.agentRequestDetail')}
            stackOnNarrow
            muted={state.calendarRequest !== 'pending'}
          >
            <Show
              when={state.calendarRequest === 'pending'}
              fallback={
                <span class="text-sm text-ink-muted">
                  {state.calendarRequest === 'allowed'
                    ? t('demoSynclogin.allowed')
                    : t('demoSynclogin.denied')}
                </span>
              }
            >
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setState('calendarRequest', 'denied')}
              >
                {t('demoSynclogin.deny')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setState('calendarRequest', 'allowed')}
              >
                {t('demoSynclogin.allow')}
              </Button>
            </Show>
          </SettingsRow>
          <SettingsRow
            label={<AgentLabel>{t('demoSynclogin.agentAssistant')}</AgentLabel>}
            description={t('demoSynclogin.agentAssistantScopes')}
          >
            <ToggleSwitch
              size="md"
              checked={state.agents.assistant}
              onChange={(checked) => setState('agents', 'assistant', checked)}
              aria-label={t('demoSynclogin.agentAssistant')}
            />
          </SettingsRow>
          <SettingsRow
            label={
              <AgentLabel>{t('demoSynclogin.agentBookkeeping')}</AgentLabel>
            }
            description={t('demoSynclogin.agentBookkeepingScopes')}
          >
            <ToggleSwitch
              size="md"
              checked={state.agents.bookkeeping}
              onChange={(checked) => setState('agents', 'bookkeeping', checked)}
              aria-label={t('demoSynclogin.agentBookkeeping')}
            />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t('demoSynclogin.devicesSection')}>
        <SettingsCard>
          <For each={state.devices}>
            {(id) => (
              <SettingsRow
                label={
                  <span class="flex items-center gap-2.5">
                    <Show
                      when={id === 'browser'}
                      fallback={<PhoneIcon class="size-4 text-ink-muted" />}
                    >
                      <LaptopIcon class="size-4 text-ink-muted" />
                    </Show>
                    {deviceLabel(id)}
                  </span>
                }
                description={
                  id === 'browser'
                    ? `${t('demoSynclogin.thisDevice')} · ${t('demoSynclogin.activeNow')}`
                    : t('demoSynclogin.activeHoursAgo', { count: 2 })
                }
              >
                <Show when={id !== 'browser'}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => signOutDevice(id)}
                  >
                    {t('demoSynclogin.signOutDevice')}
                  </Button>
                </Show>
              </SettingsRow>
            )}
          </For>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t('demoSynclogin.privacySection')}>
        <SettingsCard>
          <SettingsRow
            label={t('demoSynclogin.exportData')}
            description={t('demoSynclogin.exportDataDescription')}
          >
            <Button
              variant="secondary"
              size="sm"
              onClick={() => toast.success(t('demoSynclogin.exportRequested'))}
            >
              {t('demoSynclogin.exportRequest')}
            </Button>
          </SettingsRow>
          <SettingsRow
            label={t('demoSynclogin.usageData')}
            description={t('demoSynclogin.usageDataDescription')}
          >
            <ToggleSwitch
              size="md"
              checked={state.usageData}
              onChange={(checked) => setState('usageData', checked)}
              aria-label={t('demoSynclogin.usageData')}
            />
          </SettingsRow>
          <SettingsRow
            label={t('demoSynclogin.deleteAccount')}
            description={t('demoSynclogin.deleteAccountDescription')}
          >
            <Button
              variant="danger-ghost"
              size="sm"
              onClick={() => toast.alert(t('demoSynclogin.deleteAccountDemo'))}
            >
              {t('demoSynclogin.deleteAccountAction')}
            </Button>
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}

function AgentLabel(props: { children: JSX.Element }) {
  return (
    <span class="flex items-center gap-2.5">
      <RobotIcon class="size-4 shrink-0 text-ink-muted" />
      {props.children}
    </span>
  );
}

/** One app in the row of apps SyncLogin opens; selecting it shows its access. */
function AppTile(props: {
  icon: Component<{ class?: string }>;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.selected}
      onClick={props.onClick}
      class={cn(
        'flex w-24 flex-col items-center gap-2 rounded-2xl border px-2 py-3 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-ink',
        props.selected
          ? 'border-ink/40 bg-ink/5 text-ink'
          : 'border-edge text-ink-muted not-touch:hover:bg-ink/5'
      )}
    >
      <span class="flex size-10 items-center justify-center rounded-full border border-edge bg-panel text-ink">
        <props.icon class="size-5" />
      </span>
      <span class="w-full truncate text-center text-xs">{props.label}</span>
    </button>
  );
}
