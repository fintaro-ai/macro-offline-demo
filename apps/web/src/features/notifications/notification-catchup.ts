import type { UnifiedNotification } from './types';

/**
 * In-app readers learn about at most this many notifications that arrived
 * while a socket was down. The feed refetch still holds the rest. Platform
 * popups are not replayed from this list.
 */
export const NOTIFICATION_CATCH_UP_LIMIT = 20;

export type CatchUpPage = {
  notifications: UnifiedNotification[];
  /** More unseen rows arrived than {@link NOTIFICATION_CATCH_UP_LIMIT}. */
  truncated: boolean;
};

/** Unseen rows in `next` that were not in the snapshot taken before the refetch. */
export function unseenNotificationsSince(
  previousIds: ReadonlySet<string>,
  next: readonly UnifiedNotification[]
): CatchUpPage {
  const notifications: UnifiedNotification[] = [];
  let truncated = false;
  for (const notification of next) {
    if (notification.state !== 'unseen') continue;
    if (previousIds.has(notification.id)) continue;
    if (notifications.length >= NOTIFICATION_CATCH_UP_LIMIT) {
      truncated = true;
      break;
    }
    notifications.push(notification);
  }
  return { notifications, truncated };
}
