import {
  SettingsCard,
  SettingsPage,
  SettingsRow,
  SettingsSection,
  SettingsSheetContext,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import KeyIcon from '@icon/system/regular/key.svg';
import { Button, ToggleSwitch } from '@ui';
import { For, Show, useContext } from 'solid-js';
import { createStore } from 'solid-js/store';
import { DEMO_TEAM } from '../seed/world';
import { PasskeyGlyph, SyncLoginMark, SyncLoginWordmark } from './mark';
import { approvalLists, createApprovalRows } from './requests/live';
import { syncloginScreenHref } from './screen-list';
import { EmergencyStopScreen } from './screens/emergency-stop';
import { SettingsAppsAccessScreen } from './screens/settings-apps-access';
import { SettingsDevicesSection } from './screens/settings-devices';
import { SettingsProfileSection } from './screens/settings-profile';
import { StoreReady } from './store-ready';

type PasskeyId = 'laptop' | 'phone';

/** How many requests wait, and the way to them. */
function WaitingRow() {
  const requests = createApprovalRows();
  const waiting = () => approvalLists(requests()).waiting.length;
  return (
    <SettingsRow
      label={t('demoSynclogin.reqListTitle')}
      description={
        waiting() > 0
          ? t('demoSynclogin.reqWaiting', { count: waiting() })
          : t('demoSynclogin.reqListEmpty')
      }
    >
      <Button
        as="a"
        href={syncloginScreenHref('requests')}
        variant="secondary"
        size="sm"
      >
        {t('demoSynclogin.reqOpenList')}
      </Button>
    </SettingsRow>
  );
}

/**
 * Settings › SyncLogin: the account behind Macro's sign-in. Demo tools only.
 * The profile, apps and agents, and devices sections are the SyncLogin screens
 * (`./screens`), so each is the same code its own route shows.
 */
export function SyncLoginSettings() {
  const inSheet = useContext(SettingsSheetContext);
  const [state, setState] = createStore({
    passkeys: ['laptop', 'phone'] as PasskeyId[],
    securityKey: false,
    emailCode: true,
    usageData: false,
  });

  const passkeyLabel = (id: PasskeyId) =>
    id === 'laptop'
      ? t('demoSynclogin.passkeyLaptop')
      : t('demoSynclogin.passkeyPhone');

  const removePasskey = (id: PasskeyId) => {
    setState('passkeys', (ids) => ids.filter((each) => each !== id));
    toast.success(t('demoSynclogin.removed', { name: passkeyLabel(id) }));
  };

  return (
    <SettingsPage
      title={t('demoSynclogin.name')}
      // The phone's sheet names the page itself.
      heading={
        inSheet ? undefined : (
          <h1 class="flex min-w-0 items-center gap-3 text-[26px]/tight tracking-[-0.025em]">
            <SyncLoginMark class="size-7" />
            <SyncLoginWordmark />
          </h1>
        )
      }
      description={t('demoSynclogin.settingsDescription')}
    >
      <SettingsSection title={t('demoSynclogin.reqSettingsSection')}>
        <SettingsCard>
          <StoreReady>
            <WaitingRow />
          </StoreReady>
        </SettingsCard>
      </SettingsSection>

      <SettingsProfileSection />

      <SettingsSection
        title={t('demoSynclogin.signInSection')}
        actions={
          <div class="flex flex-wrap gap-2">
            <Show when={!state.securityKey}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setState('securityKey', true);
                  toast.success(t('demoSynclogin.securityKeyAdded'));
                }}
              >
                {t('demoSynclogin.addSecurityKey')}
              </Button>
            </Show>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => toast.success(t('demoSynclogin.passkeyAdded'))}
            >
              {t('demoSynclogin.addPasskey')}
            </Button>
          </div>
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
          <Show when={state.securityKey}>
            <SettingsRow
              label={
                <span class="flex items-center gap-2.5">
                  <KeyIcon class="size-4 text-ink-muted" />
                  {t('demoSynclogin.securityKeyName')}
                </span>
              }
              description={t('demoSynclogin.securityKeyDescription')}
            >
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setState('securityKey', false);
                  toast.success(
                    t('demoSynclogin.removed', {
                      name: t('demoSynclogin.securityKeyName'),
                    })
                  );
                }}
              >
                {t('demoSynclogin.remove')}
              </Button>
            </SettingsRow>
          </Show>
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

      <SettingsAppsAccessScreen />

      <EmergencyStopScreen />

      <SettingsDevicesSection />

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
