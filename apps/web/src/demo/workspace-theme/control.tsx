// "Workspace theme" in "Tailor the demo" (`../settings/section.tsx`): the
// workspace shell (`features/workspace-shell`), a workplace frame over Macro,
// as a theme of the demo. Applied by one reload (the shell is decided once
// per page); the wordmark name is optional. Shown with the demo's tools only,
// like the section around it.
import { SettingsRow } from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { Input, ToggleSwitch } from '@ui';
import { Show } from 'solid-js';
import {
  demoWorkspaceThemeName,
  demoWorkspaceThemeReloading,
  demoWorkspaceThemeRequested,
  setDemoWorkspaceTheme,
  setDemoWorkspaceThemeName,
  WORKSPACE_SHELL_NAME_MAX_LENGTH,
} from './state';

export function WorkspaceThemeRow() {
  return (
    <SettingsRow
      class="min-h-0 gap-3 px-0 py-1.5"
      label={<span class="text-[13px]">{t('demoWorkspaceTheme.title')}</span>}
      description={
        <span class="text-xs">
          {t('demoWorkspaceTheme.switchHint')}
          <Show when={demoWorkspaceThemeReloading()}>
            {' '}
            <span data-demo-workspace-theme-reloading class="text-ink">
              {t('demoWorkspaceTheme.reloading')}
            </span>
          </Show>
        </span>
      }
    >
      <ToggleSwitch
        size="sm"
        aria-label={t('demoWorkspaceTheme.title')}
        data-demo-workspace-theme
        checked={demoWorkspaceThemeRequested()}
        onChange={(on) => setDemoWorkspaceTheme(on, true)}
      />
    </SettingsRow>
  );
}

/** The wordmark's name, applied when the field is left or Enter is pressed. */
export function WorkspaceThemeNameRow() {
  return (
    <SettingsRow
      class="min-h-0 gap-3 px-0 py-1.5"
      label={
        <span class="text-[13px]">{t('demoWorkspaceTheme.nameLabel')}</span>
      }
      description={
        <span class="text-xs">{t('demoWorkspaceTheme.nameHint')}</span>
      }
    >
      <Input
        size="sm"
        class="w-40"
        data-demo-workspace-theme-name
        aria-label={t('demoWorkspaceTheme.nameLabel')}
        placeholder={t('workspaceShell.defaultName')}
        maxLength={WORKSPACE_SHELL_NAME_MAX_LENGTH}
        value={demoWorkspaceThemeName()}
        onChange={(event) => {
          setDemoWorkspaceThemeName(event.currentTarget.value, true);
          // Shows what was kept (trimmed, cut to the limit).
          event.currentTarget.value = demoWorkspaceThemeName();
        }}
      />
    </SettingsRow>
  );
}
