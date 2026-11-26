import { ROUTER_BASE, toBaseRelative } from '@app/constants/routerBase';
import { reloadApp } from '@app/observability/reload';
import { isDirectOidcLogoutPending } from '@core/auth/direct-oidc-session';
import { clearLocalAuthSession } from '@core/auth/logout';
import { isNativeMobilePlatform } from '@core/mobile/isNativeMobilePlatform';
import { confirmSessionExpired } from '@core/util/fetchWithToken';
import { isTauri } from '@core/util/platform';
import { thrownResultErrorHasCode } from '@core/util/result';
import { authKeys, invalidateUserInfo } from '@queries/auth/user-info';
import { queryClient } from '@queries/client';
import { Navigate, useLocation, useNavigate } from '@solidjs/router';
import { createResource, Show } from 'solid-js';

export function getCurrentQueryString(routerSearch: string) {
  return isNativeMobilePlatform() ? routerSearch : window.location.search;
}

function welcomePath(routerSearch: string) {
  const search = getCurrentQueryString(routerSearch);
  if (isTauri()) return `/welcome${search}`;

  const { pathname, hash } = window.location;
  const path = toBaseRelative(pathname);
  if (path === '/' && !hash) return `/welcome${search}`;

  const params = new URLSearchParams({ redirect: `${path}${search}${hash}` });
  const referralCode = new URLSearchParams(search).get('referral_code');
  if (referralCode) params.set('referral_code', referralCode);
  return `/welcome?${params}`;
}

/**
 * Sends a session the server rejected to a newly loaded /welcome, after
 * confirming it with a fresh refresh; the base path and the app chrome render
 * it on a stale login.
 */
export function SessionExpiredRedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  const welcome = () => welcomePath(location.search);
  // The UNAUTHORIZED that got us here can come from a latched refresh failure
  // without the server ever being consulted, so confirm with a fresh refresh
  // before destroying local session state. If the session turns out to be
  // alive, refetch user-info instead and only treat a repeat 401 as real.
  let recoveryVersion = 0;
  const [expired] = createResource(
    () => ({ version: ++recoveryVersion, logout: isDirectOidcLogoutPending() }),
    async (start) => {
      const superseded = () =>
        start.version !== recoveryVersion || isDirectOidcLogoutPending();
      // Explicit logout owns cleanup and provider navigation in this document.
      // Shared ending alone also marks rejected refreshes in other tabs.
      if (start.logout || superseded()) return false;
      const confirmed = await confirmSessionExpired();
      if (superseded()) return false;
      if (!confirmed) {
        await invalidateUserInfo();
        if (superseded()) return false;
        const stillUnauthorized = thrownResultErrorHasCode(
          queryClient.getQueryState(authKeys.userInfo.queryKey)?.error,
          'UNAUTHORIZED'
        );
        if (!stillUnauthorized) return false;
      }
      const destination = welcome();
      await clearLocalAuthSession('session-expired').catch((error) => {
        console.error('Failed to clear local auth session', error);
      });
      if (superseded()) return false;
      // End this document, as sign-out does: the cleared email draft session
      // can never reopen in it, so signing back in here would leave email
      // locked. The clear can unmount this component, so this cannot wait for
      // an effect.
      if (isTauri()) {
        navigate(destination, { replace: true });
        reloadApp('logout');
      } else {
        window.location.replace(`${ROUTER_BASE}${destination}`);
        return false;
      }
      return true;
    }
  );

  return (
    <Show when={expired()}>
      <Navigate href={welcome()} />
    </Show>
  );
}
