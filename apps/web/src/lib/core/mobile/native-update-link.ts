import { ENABLE_APP_STORE_QR_CODE } from '@core/constant/featureFlags';
import { invoke } from '@tauri-apps/api/core';

/** Store listing for the app; HTTPS works even when the Play Store app is absent. */
export function storeListingUrl(platform: 'ios' | 'android'): string {
  return platform === 'android'
    ? 'https://play.google.com/store/apps/details?id=com.macro.workspace.mobile'
    : 'https://apps.apple.com/us/app/macro-app/id6743133649';
}

/**
 * Keep the current app usable when the operating system cannot open the link.
 * Self-hosted builds set `VITE_ENABLE_APP_STORE_QR_CODE=false`: the upstream
 * listing belongs to a different app, so it is never opened.
 */
export async function openNativeUpdateLink(
  platform: 'ios' | 'android'
): Promise<boolean> {
  if (!ENABLE_APP_STORE_QR_CODE) return false;
  try {
    await invoke('plugin:opener|open_url', { url: storeListingUrl(platform) });
    return true;
  } catch (error) {
    console.error('[native-update] unable to open store', error);
    return false;
  }
}
