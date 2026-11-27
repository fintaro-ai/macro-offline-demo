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
 * The value chosen in this session when storage could not hold it. It wins, so a failed write
 * (full or blocked storage) never leaves message text in banners after the
 * user turned previews on.
 */
let sessionValue: boolean | undefined;

export function readHidePreviews(): boolean {
  if (sessionValue !== undefined) return sessionValue;
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Throws when storage rejects the write; the value still holds for the session. */
export function writeHidePreviews(hide: boolean): void {
  if (typeof localStorage === 'undefined') {
    sessionValue = hide;
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, String(hide));
    sessionValue = undefined;
  } catch (error) {
    sessionValue = hide;
    console.error('Failed to save the hide previews setting', error);
    // The session value protects this run; the caller must tell the user it
    // will not survive a reload.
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
