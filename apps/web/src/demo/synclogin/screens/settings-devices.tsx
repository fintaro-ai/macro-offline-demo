import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsPage,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import PhoneIcon from '@icon/system/regular/device-mobile-speaker.svg';
import LaptopIcon from '@icon/system/regular/laptop.svg';
import { Badge, Button, confirmDialog, Item } from '@ui';
import { type Component, For, Show } from 'solid-js';
import { createStore } from 'solid-js/store';

/*
 * Settings › Geräte und Sitzungen (SyncLogin demo). The list of devices that
 * are signed in to the account. The device this page runs on is marked, and
 * every other device can be signed out on its own row after a confirmation.
 * Rows are Macro Items, the card and section come from the settings primitives.
 * Demo tools only.
 */

type DeviceId = 'browser' | 'phone-app';

type DeviceEntry = {
  id: DeviceId;
  /** The device this page is running on. It is marked and cannot be signed out here. */
  current: boolean;
  icon: Component<{ class?: string }>;
  label: () => string;
  status: () => string;
};

const DEVICES: readonly DeviceEntry[] = [
  {
    id: 'browser',
    current: true,
    icon: LaptopIcon,
    label: () => t('demoSynclogin.deviceBrowser'),
    status: () => t('demoSynclogin.activeNow'),
  },
  {
    id: 'phone-app',
    current: false,
    icon: PhoneIcon,
    label: () => t('demoSynclogin.devicePhoneApp'),
    status: () => t('demoSynclogin.activeHoursAgo', { count: 2 }),
  },
];

function DevicesSection() {
  const [state, setState] = createStore({
    devices: DEVICES.map((device) => device.id),
  });

  const visibleDevices = () =>
    DEVICES.filter((device) => state.devices.includes(device.id));

  const signOutDevice = async (device: DeviceEntry) => {
    const confirmed = await confirmDialog({
      title: t('demoSynclogin.signOutDeviceConfirmTitle', {
        name: device.label(),
      }),
      body: t('demoSynclogin.signOutDeviceConfirmBody'),
      confirmLabel: t('demoSynclogin.signOutDevice'),
      cancelLabel: t('demoSynclogin.cancel'),
      tone: 'danger',
    });
    if (!confirmed) return;
    setState('devices', (ids) => ids.filter((id) => id !== device.id));
    toast.success(t('demoSynclogin.signedOutDevice', { name: device.label() }));
  };

  return (
    <SettingsSection title={t('demoSynclogin.devicesSection')}>
      <SettingsCard>
        <For each={visibleDevices()}>
          {(device) => (
            <Item>
              <Item.Icon>
                <device.icon class="size-4" />
              </Item.Icon>
              <Item.Content>
                <Item.Title>
                  <span class="flex flex-wrap items-center gap-2">
                    {device.label()}
                    <Show when={device.current}>
                      <Badge variant="secondary" size="xs">
                        {t('demoSynclogin.thisDevice')}
                      </Badge>
                    </Show>
                  </span>
                </Item.Title>
                <Item.Description>{device.status()}</Item.Description>
              </Item.Content>
              <Item.Actions>
                <Show when={!device.current}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => signOutDevice(device)}
                  >
                    {t('demoSynclogin.signOutDevice')}
                  </Button>
                </Show>
              </Item.Actions>
            </Item>
          )}
        </For>
      </SettingsCard>
    </SettingsSection>
  );
}

/** The devices section's own page, for the screen's route. */
function SettingsDevicesContent() {
  return (
    <SettingsPage title={t('demoSynclogin.devicesPageTitle')}>
      <DevicesSection />
    </SettingsPage>
  );
}

/** The devices section alone, for the SyncLogin settings tab. Demo tools only. */
export function SettingsDevicesSection() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <DevicesSection />
    </Show>
  );
}

/** The settings screen for signed-in devices. Renders nothing outside demo tools. */
export function SettingsDevicesScreen() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <SettingsDevicesContent />
    </Show>
  );
}
