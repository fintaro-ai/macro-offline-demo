import { validate as validateUuid } from 'uuid';
import {
  pendingNotificationNavigation,
  setPendingNotificationNavigation,
} from './notification-navigation-intent';
import { startNotificationOpen } from './notification-open-trace';

/** Open the inbox row named by a push click, without a toast when it is gone. */
export function queueWebPushOpen(notificationId: string): void {
  if (!validateUuid(notificationId)) return;
  startNotificationOpen(notificationId);
  setPendingNotificationNavigation({
    notificationId,
    quietNotFound: true,
  });
}

/** Read `webPush` once, then drop it so a reload does not open it again. */
export function consumeWebPushQuery(): void {
  if (pendingNotificationNavigation()?.quietNotFound) return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('webPush')) return;
  const notificationId = url.searchParams.get('webPush');
  url.searchParams.delete('webPush');
  window.history.replaceState(window.history.state, '', url.href);
  if (notificationId) queueWebPushOpen(notificationId);
}
