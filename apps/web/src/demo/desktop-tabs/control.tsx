// "Desktop tabs" in "Tailor the demo" (`../settings/section.tsx`): Macro the
// way the installed desktop program shows it. Applied by one reload (the mode
// is decided once per page); shown with the demo's tools only, like the
// section around it.
import { SettingsRow } from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { ToggleSwitch } from '@ui';
import { Show } from 'solid-js';
import {
  demoDesktopTabsReloading,
  demoDesktopTabsRequested,
  setDemoDesktopTabs,
} from './state';

export function DesktopTabsRow() {
  return (
    <SettingsRow
      class="min-h-0 gap-3 px-0 py-1.5"
      label={<span class="text-[13px]">{t('demoDesktopTabs.title')}</span>}
      description={
        <span class="text-xs">
          {isTouchDevice()
            ? t('demoDesktopTabs.switchTouchHint')
            : t('demoDesktopTabs.switchHint')}
          <Show when={demoDesktopTabsReloading()}>
            {' '}
            <span data-demo-desktop-tabs-reloading class="text-ink">
              {t('demoDesktopTabs.reloading')}
            </span>
          </Show>
        </span>
      }
    >
      <ToggleSwitch
        size="sm"
        aria-label={t('demoDesktopTabs.title')}
        data-demo-desktop-tabs
        disabled={isTouchDevice()}
        checked={demoDesktopTabsRequested()}
        onChange={(on) => setDemoDesktopTabs(on, true)}
      />
    </SettingsRow>
  );
}
