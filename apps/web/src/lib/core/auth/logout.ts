import { clearMcpAuthAttempts } from '@app/features/settings/mcp-auth-attempt';
import { useAnalytics } from '@app/lib/analytics/analytics-context';
import { clearNativeDiagnostics } from '@app/observability/native-diagnostics';
import { reloadApp } from '@app/observability/reload';
import { toast } from '@core/component/Toast/Toast';
import { SERVER_HOSTS } from '@core/constant/servers';
import { clearPipedreamCallbacks } from '@core/pipedream/connect-callback';
import { syncLoginStorage } from '@core/util/cookies';
import { isTauri } from '@core/util/platform';
import { clearPostLoginRedirect } from '@core/util/postLoginRedirect';
import { clearRegisteredCaches } from '@graphql-cache/lifecycle';
import { rotateCacheScope } from '@graphql-cache/scope';
import { authKeys, type UserInfoData } from '@queries/auth/user-info';
import { clearTeamCalendarQueries } from '@queries/calendar/team-cache';
import { queryClient, queryPersistence } from '@queries/client';
import {
  clearLocalDrafts,
  flushLocalDrafts,
  listLocalDrafts,
} from '@queries/email/local-drafts';
import { setEmailOutboxSession } from '@queries/email/outbox-session';
import {
  readEmailSendIntents,
  settledSendAttempt,
} from '@queries/email/send-queue';
import { resetGraphqlSoupDoneSession } from '@queries/soup/graphql/done-session';
import { clearDocumentQueryCache } from '@queries/storage/document-cache';
import { clearOfflineDocumentContexts } from '@queries/storage/documentLoad/offline-context-runtime';
import { authServiceClient, clearStoredAuthTokens } from '@service-auth/client';
import {
  recordGraphqlMutationQueueCleared,
  setGraphqlSoupSessionActive,
} from '@service-storage/graphql-soup';
import { raceTimeout } from '@solid-primitives/promise';
import { createCallback } from '@solid-primitives/rootless';
import { confirmDialog } from '@ui';
import { getOwner } from 'solid-js';
import { clearComposerStorage } from './clear-composer-storage';
import {
  canCoordinateSessionRefresh,
  directOidcLogoutUrl,
  directOidcSessionState,
  markDirectOidcSessionEnding,
  releaseDirectOidcLogoutPending,
  usesDirectOidcSession,
} from './direct-oidc-session';
import { unregisterPushRegistrationsForLogout } from './push-registration-lifecycle';
import {
  getSessionRefreshGeneration,
  unsetTokenPromise,
} from './session-refresh';

const unauthenticatedUserInfo: UserInfoData = {
  id: '',
  permissions: [],
  email: '',
  name: null,
  licenseStatus: 'inactive',
  tutorialComplete: false,
  isAgent: false,
  group: null,
  hasChromeExt: false,
  authenticated: false,
  userId: '',
  hasTrialed: false,
  aiDataConsent: false,
  referralCode: '',
  createdAt: undefined,
};

export function clearLocalAuthSession(
  cause: 'logout' | 'session-expired' = 'logout'
) {
  unsetTokenPromise();
  clearStoredAuthTokens();
  return clearRegisteredCaches(async (clearCaches) => {
    const diagnosticsCleared = clearNativeDiagnostics();
    clearPipedreamCallbacks();
    document.cookie =
      'login=false; expires=Thu, 01 Jan 1970 00:00:00 UTC; max-age=0; path=/; SameSite=Lax';
    setEmailOutboxSession(undefined);
    syncLoginStorage(false);
    clearMcpAuthAttempts();
    const documentContextsCleared = clearOfflineDocumentContexts();
    clearDocumentQueryCache(queryClient);
    clearTeamCalendarQueries();
    // Start every wipe before waiting, including stores not hydrated this session.
    const results = await Promise.allSettled([
      diagnosticsCleared,
      // Reads the queue before the cache wipe below deletes it.
      recordGraphqlMutationQueueCleared(cause),
      Promise.resolve().then(clearComposerStorage),
      documentContextsCleared,
      // Publishing a signed-out query can retire the physical cache host.
      // Keep that publication behind its write drain and storage cleanup.
      (async () => {
        try {
          await clearCaches();
        } finally {
          await queryPersistence.clear();
        }
      })(),
      clearLocalDrafts(),
    ]);
    if (results.some((result) => result.status === 'rejected')) {
      await rotateCacheScope();
    }
    // Only after the wipes: clearing the cache needs its registered host.
    setGraphqlSoupSessionActive(false);
    resetGraphqlSoupDoneSession();
    queryClient.setQueryData(
      authKeys.userInfo.queryKey,
      unauthenticatedUserInfo
    );
  });
}

export function useLogout() {
  const analytics = useAnalytics();
  const owner = getOwner();

  return createCallback(async () => {
    // Bind user intent before draft prompts or network awaits. A queued logout
    // for one viewer must never end a callback-established replacement session.
    const generation = getSessionRefreshGeneration();
    const direct = usesDirectOidcSession();
    const epoch = direct ? directOidcSessionState().epoch : undefined;
    const sameSession = () =>
      generation === getSessionRefreshGeneration() &&
      direct === usesDirectOidcSession() &&
      (!direct ||
        (epoch !== undefined && directOidcSessionState().epoch === epoch));
    const staleNotice = () =>
      toast.failure('The sign-in session changed. Please try again.');
    if (!sameSession()) {
      staleNotice();
      return;
    }
    let warning: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const inspectDrafts = async () => {
        await flushLocalDrafts();
        const [drafts, sends] = await Promise.all([
          listLocalDrafts(),
          readEmailSendIntents(),
        ]);
        return { drafts, sends };
      };
      const { drafts, sends } = await Promise.race([
        inspectDrafts(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Draft storage timed out')),
            3000
          );
        }),
      ]);
      const unsynced = drafts.filter((draft) => draft.status !== 'synced');
      if (unsynced.length)
        warning = `${unsynced.length} draft(s) have changes saved only on this device. Signing out removes those changes and their pending attachments.`;
      if (sends.some((send) => settledSendAttempt(send)?.status !== 'SENT'))
        warning = [
          warning,
          'Pending sends remain saved for this account and resume when you sign in again. Sends already accepted by the server may still be delivered; signing out does not cancel them.',
        ]
          .filter(Boolean)
          .join(' ');
    } catch {
      warning =
        'Draft storage could not be checked. Signing out removes unsubmitted drafts and their pending attachments. Approved sends stay saved for this account; sends already accepted by the server may still be delivered.';
    } finally {
      clearTimeout(timer);
    }
    if (
      warning &&
      !(await confirmDialog(
        {
          title: 'Sign out and remove local drafts?',
          body: warning,
          confirmLabel: 'Sign out',
        },
        { owner }
      ))
    )
      return;
    if (!sameSession()) {
      staleNotice();
      return;
    }
    clearPostLoginRedirect();
    // Must run before the session is torn down — the unregister call is
    // authenticated. Time-boxed so a hung request can't block logout.
    await raceTimeout(unregisterPushRegistrationsForLogout(), 3000);
    const directLogout = directOidcLogoutUrl();
    let completed = false;
    let endingEpoch: string | undefined;
    let providerNavigationStarted = false;
    let endingIsCurrent = () => false;
    const endSession = async () => {
      if (!sameSession()) return;
      if (directLogout) {
        // Drain refresh responses before clearing cookies. Shared, non-secret
        // metadata blocks queued peers until the next successful callback.
        markDirectOidcSessionEnding();
      }
      const ownEpoch = direct ? directOidcSessionState().epoch : undefined;
      endingEpoch = ownEpoch;
      const clearing = clearLocalAuthSession();
      // Cleanup invalidates local generations synchronously. Capture our own
      // transition before awaiting, never adopt a later callback's epoch.
      const ownGeneration = getSessionRefreshGeneration();
      endingIsCurrent = () =>
        ownGeneration === getSessionRefreshGeneration() &&
        direct === usesDirectOidcSession() &&
        (!direct ||
          (directOidcSessionState().epoch === ownEpoch &&
            directOidcSessionState().ending));
      if (directLogout) {
        await clearing;
      } else {
        await Promise.all([clearing, authServiceClient.logout()]);
      }
      completed = endingIsCurrent();
    };
    try {
      if (canCoordinateSessionRefresh()) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        let acquired = false;
        try {
          await navigator.locks.request(
            'macro:session-refresh',
            { signal: controller.signal },
            async () => {
              acquired = true;
              clearTimeout(timer);
              await endSession();
            }
          );
        } catch (error) {
          if (acquired) throw error;
          toast.failure('Sign-out could not finish. Please try again.');
          return;
        } finally {
          clearTimeout(timer);
        }
      } else {
        await endSession();
      }
      if (!completed || !endingIsCurrent()) {
        staleNotice();
        return;
      }
      analytics.track('sign_out');
      analytics.reset();

      if (directLogout) {
        window.location.href = directLogout;
        providerNavigationStarted = true;
        return;
      }
    } finally {
      if (directLogout && !providerNavigationStarted) {
        releaseDirectOidcLogoutPending(endingEpoch);
      }
    }

    // The Tauri shell (desktop and mobile alike) can never navigate to the
    // identity provider: its navigation plugin treats any off-origin URL as
    // external and hands it to the system browser, which leaves the webview
    // sitting on the signed-in screen. End the provider session with a
    // background request instead and route the webview to /login in place.
    if (isTauri()) {
      await fetch(SERVER_HOSTS['auth-logout'], {
        credentials: 'include',
        mode: 'no-cors',
        redirect: 'manual',
      }).catch(() => {});
      // Write the login URL directly: the router commits a navigation only
      // after its transition settles, which lands after the reload has
      // already restarted the signed-in route with no session to load.
      window.history.replaceState(null, '', '#/login');
      // Native login reuses this WebView. End the document lifetime so queued
      // editor callbacks can never adopt the next account's draft session.
      reloadApp('logout');
    } else {
      window.location.href = SERVER_HOSTS['auth-logout'];
    }
  });
}
