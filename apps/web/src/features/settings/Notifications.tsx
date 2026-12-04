import { NotificationSoundSettingsView } from '@app/features/notification-sounds/views/NotificationSoundSettingsView';
import { useAnalytics } from '@app/lib/analytics/analytics-context';
import { useFeatureFlag } from '@app/lib/analytics/posthog';
import { inEnglish, t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { enableAgentNotifications } from '@core/constant/featureFlags';
import { isNativeMobilePlatform } from '@core/mobile/isNativeMobilePlatform';
import { fireAndForget } from '@core/util/fireAndForget';
import {
  EMAIL_DIGEST_NOTIFICATION_TYPE,
  listedNotificationEvents,
  NOTIFICATION_EVENT_GROUPS,
} from '@notifications/notification-event-catalog';
import { useNotificationSettings } from '@notifications/notification-settings';
import { notificationsBlockedMessage } from '@notifications/notifications-blocked-message';
import { openSnoozeNotifications } from '@notifications/SnoozeNotificationsDialog';
import { useMacroComputersRollout } from '@queries/computers/computers';
import { queryReadyGate } from '@queries/gate';
import {
  useNotificationTypePreferencesQuery,
  useSetNotificationTypeEnabledMutation,
} from '@queries/notification/type-preferences';
import {
  useMutedEntitiesQuery,
  useUnmuteItemMutation,
} from '@queries/notification/unsubscribes';
import { ToggleSwitch } from '@ui';
import { createSignal, For, getOwner, Show } from 'solid-js';
import { MutedItemRow } from './MutedItemRow';
import {
  SettingsCard,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './primitives';

export function Notifications() {
  const dialogOwner = getOwner();
  const analytics = useAnalytics();
  const macroComputers = useMacroComputersRollout();
  const platformSettings = useNotificationSettings();
  const [pushPending, setPushPending] = createSignal(false);
  const preferencesQuery = useNotificationTypePreferencesQuery();
  const agentNotifications = useFeatureFlag(enableAgentNotifications);
  const setTypeEnabled = useSetNotificationTypeEnabledMutation();
  const mutedEntitiesQuery = useMutedEntitiesQuery({ limit: 100 });
  const unmuteItem = useUnmuteItemMutation();
  const prefsReady = () =>
    !preferencesQuery.isError && queryReadyGate(preferencesQuery);
  const mutedEntities = () =>
    !mutedEntitiesQuery.isError && queryReadyGate(mutedEntitiesQuery)
      ? mutedEntitiesQuery.data
      : [];

  const disabledTypes = () =>
    new Set(
      !preferencesQuery.isError && queryReadyGate(preferencesQuery)
        ? preferencesQuery.data.disabled_types
        : []
    );
  const snoozedEntities = () =>
    mutedEntities().filter((item) => item.snoozed_until);
  const permanentlyMutedEntities = () =>
    mutedEntities().filter(
      (item) => !item.snoozed_until && !item.mentions_only
    );
  const mentionsOnlyEntities = () =>
    mutedEntities().filter((item) => item.mentions_only);

  const isTypeEnabled = (type: string) => !disabledTypes().has(type);

  const togglePush = async (enabled: boolean) => {
    if (!platformSettings.isSupported || pushPending()) return;
    setPushPending(true);
    try {
      analytics.track('notifications_toggled');
      await platformSettings.toggle(enabled);
      if (enabled && !platformSettings.isEnabled()) {
        toast.failure(notificationsBlockedMessage());
      }
    } catch (error) {
      console.error('Could not update notification permission', error);
      toast.failure(t('settingsNotifications.updateFailed'));
    } finally {
      setPushPending(false);
    }
  };

  const toggleType = async (type: string, enabled: boolean) => {
    try {
      await setTypeEnabled.mutateAsync({ type, enabled });
    } catch {
      toast.failure(t('settingsNotifications.preferenceFailed'));
    }
  };

  const unmuteEntity = async (item: { item_id: string; item_type: string }) => {
    try {
      await unmuteItem.mutateAsync(item);
    } catch {
      toast.failure(t('settingsNotifications.unmuteFailed'));
    }
  };

  const pushLabel = () =>
    isNativeMobilePlatform()
      ? t('settingsNotifications.mobileNotifications')
      : t('settingsNotifications.desktopNotifications');
  const pushDescription = () =>
    isNativeMobilePlatform()
      ? t('settingsNotifications.mobileNotificationsDescription')
      : t('settingsNotifications.desktopNotificationsDescription');

  return (
    <SettingsPage
      title={t('settingsNotifications.title')}
      description={t('settingsNotifications.description')}
    >
      <SettingsSection
        title={t('settingsNotifications.delivery')}
        target="Delivery"
      >
        <SettingsCard>
          <SettingsRow
            label={t('settingsNotifications.inbox')}
            description={t('settingsNotifications.inboxDescription')}
          >
            <span class="text-sm text-ink-muted">
              {t('settingsNotifications.alwaysOn')}
            </span>
          </SettingsRow>
          <Show
            when={platformSettings.isSupported && platformSettings}
            fallback={
              <SettingsRow label={pushLabel()} description={pushDescription()}>
                <span class="text-sm text-ink-muted">
                  {t('settingsNotifications.notSupported')}
                </span>
              </SettingsRow>
            }
          >
            {(settings) => (
              <SettingsRow label={pushLabel()} description={pushDescription()}>
                <ToggleSwitch
                  size="md"
                  label={pushLabel()}
                  labelClass="sr-only"
                  checked={settings().isEnabled()}
                  disabled={pushPending()}
                  onChange={(enabled) =>
                    fireAndForget(togglePush(enabled), 'notification-settings')
                  }
                />
              </SettingsRow>
            )}
          </Show>
          <SettingsRow
            label={t('settingsNotifications.emailDigest')}
            target="Email digest"
            description={t('settingsNotifications.emailDigestDescription')}
          >
            <ToggleSwitch
              size="md"
              checked={isTypeEnabled(EMAIL_DIGEST_NOTIFICATION_TYPE)}
              disabled={!prefsReady()}
              onChange={(enabled) =>
                toggleType(EMAIL_DIGEST_NOTIFICATION_TYPE, enabled)
              }
            />
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <NotificationSoundSettingsView />

      <For each={NOTIFICATION_EVENT_GROUPS}>
        {(group) => (
          <SettingsSection
            title={group.label}
            target={inEnglish(() => group.label)}
          >
            <SettingsCard>
              <For
                each={listedNotificationEvents(group, {
                  agentNotifications: agentNotifications().enabled,
                  macroComputers: macroComputers().enabled,
                })}
              >
                {(event) => (
                  <SettingsRow
                    label={event.label}
                    description={event.description}
                  >
                    <ToggleSwitch
                      size="md"
                      checked={isTypeEnabled(event.type)}
                      disabled={!prefsReady()}
                      onChange={(enabled) => toggleType(event.type, enabled)}
                    />
                  </SettingsRow>
                )}
              </For>
            </SettingsCard>
          </SettingsSection>
        )}
      </For>

      <SettingsSection
        title={t('settingsNotifications.snoozedItems')}
        target="Snoozed items"
        description={t('settingsNotifications.snoozedItemsDescription')}
      >
        <SettingsCard>
          <Show when={mutedEntitiesQuery.isError}>
            <SettingsRow label={t('settingsNotifications.snoozedLoadFailed')}>
              <button
                type="button"
                onClick={() =>
                  fireAndForget(
                    mutedEntitiesQuery.refetch(),
                    'notification-settings'
                  )
                }
              >
                {t('settingsNotifications.retry')}
              </button>
            </SettingsRow>
          </Show>
          <Show
            when={
              !mutedEntitiesQuery.isError && queryReadyGate(mutedEntitiesQuery)
            }
            fallback={
              !mutedEntitiesQuery.isError && (
                <SettingsRow
                  label={t('settingsNotifications.snoozedLoading')}
                />
              )
            }
          >
            <Show
              when={snoozedEntities().length > 0}
              fallback={
                <SettingsRow
                  label={t('settingsNotifications.nothingSnoozed')}
                  description={t(
                    'settingsNotifications.nothingSnoozedDescription'
                  )}
                />
              }
            >
              <For each={snoozedEntities()}>
                {(item) => (
                  <MutedItemRow
                    item={item}
                    onUnmute={() =>
                      fireAndForget(unmuteEntity(item), 'notification-settings')
                    }
                    onSnooze={() =>
                      openSnoozeNotifications([item], { owner: dialogOwner })
                    }
                    pending={unmuteItem.isPending}
                  />
                )}
              </For>
            </Show>
          </Show>
        </SettingsCard>
      </SettingsSection>

      <Show when={mentionsOnlyEntities().length > 0}>
        <SettingsSection
          title={t('settingsNotifications.mentionsOnly')}
          description={t('settingsNotifications.mentionsOnlyDescription')}
        >
          <SettingsCard>
            <For each={mentionsOnlyEntities()}>
              {(item) => (
                <MutedItemRow
                  item={item}
                  onUnmute={() =>
                    fireAndForget(unmuteEntity(item), 'notification-settings')
                  }
                  pending={unmuteItem.isPending}
                />
              )}
            </For>
          </SettingsCard>
        </SettingsSection>
      </Show>

      <SettingsSection
        title={t('settingsNotifications.mutedItems')}
        target="Muted items"
        description={t('settingsNotifications.mutedItemsDescription')}
      >
        <SettingsCard>
          <Show
            when={permanentlyMutedEntities().length > 0}
            fallback={
              <SettingsRow
                label={t('settingsNotifications.nothingMuted')}
                description={t('settingsNotifications.nothingMutedDescription')}
              />
            }
          >
            <For each={permanentlyMutedEntities()}>
              {(item) => (
                <MutedItemRow
                  item={item}
                  onUnmute={() =>
                    fireAndForget(unmuteEntity(item), 'notification-settings')
                  }
                  onSnooze={() =>
                    openSnoozeNotifications([item], { owner: dialogOwner })
                  }
                  pending={unmuteItem.isPending}
                />
              )}
            </For>
          </Show>
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}
