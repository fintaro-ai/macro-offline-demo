import { createNotificationToastSetting } from '@app/features/notifications/notification-toast';
import { APP_NAME } from '@core/constant/appName';
import { useUserId } from '@core/context/user';
import { ToggleSwitch } from '@ui';
import { Show } from 'solid-js';
import { SettingsRow } from './primitives';

/** "Show toast for new notifications": on by default, saved per person and device. */
export function NotificationToastSettingRow() {
  const userId = useUserId();
  return (
    <Show when={userId()} keyed>
      {(id) => {
        const setting = createNotificationToastSetting(id);
        return (
          <SettingsRow
            label="Show toast for new notifications"
            description={`A short notice inside ${APP_NAME} when something new arrives while you are looking at it. Saved on this device.`}
          >
            <ToggleSwitch
              size="md"
              label="Show toast for new notifications"
              labelClass="sr-only"
              checked={setting.enabled()}
              onChange={setting.setEnabled}
            />
          </SettingsRow>
        );
      }}
    </Show>
  );
}
