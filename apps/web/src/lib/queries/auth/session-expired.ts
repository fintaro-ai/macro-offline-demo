import { fireAndForget } from '@core/util/fireAndForget';
import { thrownResultErrorHasCode } from '@core/util/result';
import { invalidateUserInfo } from './user-info';

/** What a user is told when an action failed because the session is gone. */
export const SESSION_EXPIRED_MESSAGE =
  'Your session has expired. Sign in again to continue.';

/**
 * Returns whether `error` means the session can no longer be refreshed, and
 * if so starts the app's re-login: refetching user info turns the session
 * unauthenticated, and the app chrome then confirms it and sends the user to
 * sign in. Callers show SESSION_EXPIRED_MESSAGE instead of the raw refresh
 * error ("no access token to refresh"), which means nothing to a user.
 */
export function handleSessionExpired(error: unknown): boolean {
  if (!thrownResultErrorHasCode(error, 'UNAUTHORIZED')) return false;
  fireAndForget(invalidateUserInfo(), 'session-expired-user-info');
  return true;
}
