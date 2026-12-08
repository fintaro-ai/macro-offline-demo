import { t } from '@app/lib/i18n';
import CircleHalfIcon from '@icon/system/regular/circle-half.svg';
import SunIcon from '@icon/system/regular/sun.svg';
import { liveThemeMode, setThemeMode } from '@theme/signals/themeSignals';
import { Show } from 'solid-js';

/** Light or dark: switches the app's own theme mode (Settings → Appearance). */
export function ThemeToggle() {
  const dark = () => liveThemeMode() === 'dark';
  return (
    <button
      type="button"
      onClick={() => setThemeMode(dark() ? 'light' : 'dark')}
      class="ws-btn ws-btn-ghost !px-2"
      aria-label={
        dark() ? t('workspaceShell.lightMode') : t('workspaceShell.darkMode')
      }
    >
      <Show
        when={dark()}
        fallback={<CircleHalfIcon class="size-[18px]" aria-hidden="true" />}
      >
        <SunIcon class="size-[18px]" aria-hidden="true" />
      </Show>
    </button>
  );
}
