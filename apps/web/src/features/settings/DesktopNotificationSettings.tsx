import {
  type DesktopBackgroundSettings,
  getDesktopBackgroundSettings,
  setHideToTray,
  setOpenAtLogin,
  supportsDesktopBackground,
} from '@app/lib/tauri/desktop-background';
import {
  readHidePreviews,
  writeHidePreviews,
} from '@app/lib/tauri/notification-preview-setting';
import { toast } from '@core/component/Toast/Toast';
import { APP_NAME } from '@core/constant/appName';
import { fireAndForget } from '@core/util/fireAndForget';
import { ToggleSwitch } from '@ui';
import { createResource, createSignal, Show } from 'solid-js';
import { SettingsRow } from './primitives';

/**
 * What "closed" means for system notifications. Kept short and literal: it
 * must not promise more than the app does.
 */
export const APP_QUIT_NOTICE = `System notifications arrive while ${APP_NAME} is open or hidden in the tray. After you quit ${APP_NAME}, none arrive until you open it again; only web push in a browser still works.`;

/** Background mode and banner privacy for the macOS and Linux desktop apps. */
export function DesktopNotificationSettings() {
  return (
    <Show when={supportsDesktopBackground()}>
      <DesktopNotificationSettingRows />
    </Show>
  );
}

function DesktopNotificationSettingRows() {
  const [saved, { mutate }] = createResource(getDesktopBackgroundSettings);
  const [hidePreviews, setHidePreviews] = createSignal(readHidePreviews());

  function change(
    patch: Partial<DesktopBackgroundSettings>,
    save: () => Promise<void>
  ) {
    const before = saved();
    if (!before) return;
    mutate({ ...before, ...patch });
    fireAndForget(
      save().catch((error: unknown) => {
        mutate(before);
        console.error('Failed to save desktop background setting', error);
        toast.failure('Could not save this setting.');
      }),
      'desktop-background-settings'
    );
  }

  return (
    <>
      <Show when={saved() !== null}>
        <SettingsRow
          label="Keep running in the tray when the window is closed"
          description={`Closing the window hides ${APP_NAME} in the tray so notifications keep arriving. Use Quit in the tray menu to exit. ${APP_QUIT_NOTICE}`}
        >
          <ToggleSwitch
            size="md"
            label="Keep running in the tray when the window is closed"
            labelClass="sr-only"
            checked={saved()?.hideToTray ?? true}
            disabled={saved() === undefined}
            onChange={(enabled) =>
              change({ hideToTray: enabled }, () => setHideToTray(enabled))
            }
          />
        </SettingsRow>
        <SettingsRow
          label="Open at login"
          description={`Starts ${APP_NAME} hidden in the tray when you log in.`}
        >
          <ToggleSwitch
            size="md"
            label="Open at login"
            labelClass="sr-only"
            checked={saved()?.openAtLogin ?? false}
            disabled={saved() === undefined}
            onChange={(enabled) =>
              change({ openAtLogin: enabled }, () => setOpenAtLogin(enabled))
            }
          />
        </SettingsRow>
      </Show>
      <SettingsRow
        label="Hide message previews"
        description="System banners show only who it is from, not the message. Saved on this device."
      >
        <ToggleSwitch
          size="md"
          label="Hide message previews"
          labelClass="sr-only"
          checked={hidePreviews()}
          onChange={(hide) => {
            try {
              writeHidePreviews(hide);
            } catch {
              toast.failure(
                'Could not save this setting. It applies until you restart the app.'
              );
            }
            setHidePreviews(readHidePreviews());
          }}
        />
      </SettingsRow>
    </>
  );
}
