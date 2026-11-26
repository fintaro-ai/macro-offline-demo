import { isTauri } from '@core/util/platform';
import { invoke } from '@tauri-apps/api/core';
import { type as osType } from '@tauri-apps/plugin-os';

/** Native background mode (src-tauri/src/desktop/background.rs). */
export type DesktopBackgroundSettings = {
  /** Closing the window hides Macro in the tray instead of quitting. */
  hideToTray: boolean;
  /** Macro starts hidden in the tray when the person logs in. */
  openAtLogin: boolean;
};

/** Background mode exists on the macOS and Linux desktop apps only. */
export function supportsDesktopBackground(): boolean {
  if (!isTauri()) return false;
  const platform = osType();
  return platform === 'macos' || platform === 'linux';
}

/**
 * Null when this native build predates background mode (`Command … not found`),
 * so an over-the-air bundle on an older app hides the settings instead of
 * showing switches that do nothing.
 */
export async function getDesktopBackgroundSettings(): Promise<DesktopBackgroundSettings | null> {
  try {
    return await invoke<DesktopBackgroundSettings>('get_background_settings');
  } catch (error) {
    console.warn('Desktop background mode unavailable', error);
    return null;
  }
}

export function setHideToTray(enabled: boolean): Promise<void> {
  return invoke<void>('set_hide_to_tray', { enabled });
}

export function setOpenAtLogin(enabled: boolean): Promise<void> {
  return invoke<void>('set_open_at_login', { enabled });
}
