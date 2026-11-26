import { getPlatform } from '@core/util/platform';
import { type as osType } from '@tauri-apps/plugin-os';

/** The Umami tag every event carries: where the app runs. */
export type UmamiChannel =
  | 'web'
  | 'windows'
  | 'macos'
  | 'linux'
  | 'ios'
  | 'android';

export function umamiChannel(): UmamiChannel {
  const platform = getPlatform();
  if (platform === 'web') return 'web';
  if (platform === 'ios' || platform === 'android') return platform;
  try {
    const os = osType();
    if (os === 'windows' || os === 'macos' || os === 'linux') return os;
  } catch {
    // Not a known desktop OS; treat as web rather than guess.
  }
  return 'web';
}
