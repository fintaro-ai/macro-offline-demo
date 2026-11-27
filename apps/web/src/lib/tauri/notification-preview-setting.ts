import type { PlatformNotificationData } from '@notifications';

/**
 * "Hide message previews": a system banner shows only who it is from. Off by
 * default and kept per device, because a banner is visible to anyone looking
 * at the screen.
 */
const STORAGE_KEY = 'macro:desktop-notification-hide-previews';

/** Shown when a banner has no sender to name. */
export const HIDDEN_PREVIEW_TITLE = 'New notification';

/**
 * Reads only the saved value. When storage cannot be read the protection is on:
 * showing message text by mistake is worse than hiding it.
 */
export function readHidePreviews(): boolean {
  try {
    // Even reading the `localStorage` global can throw (SecurityError).
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return true;
  }
}

/** Throws when the value cannot be saved; nothing changes in that case. */
export function writeHidePreviews(hide: boolean): void {
  try {
    if (typeof localStorage === 'undefined') {
      throw new Error('Local storage is not available');
    }
    localStorage.setItem(STORAGE_KEY, String(hide));
  } catch (error) {
    console.error('Failed to save the hide previews setting', error);
    throw error;
  }
}

/**
 * The banner text for a notification: the sender only. Body, subtitle, icon
 * and conversation name are dropped, because any of them can carry content.
 */
export function withHiddenPreview(
  data: PlatformNotificationData
): PlatformNotificationData {
  return {
    title: data.sender?.name || HIDDEN_PREVIEW_TITLE,
    notificationId: data.notificationId,
    options: data.options ? { silent: data.options.silent } : undefined,
    sender: data.sender,
  };
}
