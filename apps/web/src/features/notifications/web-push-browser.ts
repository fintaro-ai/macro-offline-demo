import { getSessionRefreshGeneration } from '@core/auth/session-refresh';
import { isTauri } from '@core/util/platform';
import {
  deleteBrowserPushSubscription,
  readBrowserPushPublicKey,
  storeBrowserPushSubscription,
} from '@queries/notification/web-push';
import { raceTimeout } from '@solid-primitives/promise';
import { createSignal } from 'solid-js';
import {
  disableWebPush,
  enableWebPush,
  reconcileWebPush,
  WEB_PUSH_SCOPE,
  WEB_PUSH_SCRIPT_URL,
  type WebPushDeps,
  webPushOptedIn,
} from './web-push-registration';

const [storageVersion, setStorageVersion] = createSignal(0);

let readUserId: () => string | undefined = () => undefined;
let sessionRequests = new AbortController();

/** The signed-in user. A later account on this profile must store again. */
export function setWebPushUserId(read: () => string | undefined): void {
  sessionRequests.abort();
  sessionRequests = new AbortController();
  readUserId = read;
}

export function canUseBrowserWebPush(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof PushManager !== 'undefined' &&
    !isTauri()
  );
}

/** Check whether this server offers browser background delivery. */
export async function browserWebPushAvailable(): Promise<boolean> {
  if (!canUseBrowserWebPush()) return false;
  return (await readBrowserPushPublicKey()) !== undefined;
}

/** Account-specific opt-in, independent of the browser permission prompt. */
export function browserWebPushEnabled(): boolean {
  storageVersion();
  return canUseBrowserWebPush() && webPushOptedIn(localStorage, readUserId());
}

/** Update settings when another tab changes the subscription. */
export function refreshBrowserWebPushState(): void {
  setStorageVersion((version) => version + 1);
}

/** Bind the opt-in to the session that opens the permission prompt. */
export function prepareBrowserWebPushOptIn(): () => Promise<boolean> {
  const deps = browserDeps();
  const userId = deps.userId();

  return async () => {
    if (!userId || userId !== deps.userId()) return false;
    await enableWebPush(deps);
    refreshBrowserWebPushState();
    return userId === deps.userId() && browserWebPushEnabled();
  };
}

/** Opt out. A missing row is already the state we want. */
export async function disableBrowserWebPush(): Promise<void> {
  if (!canUseBrowserWebPush()) return;
  try {
    await disableWebPush(browserDeps());
  } finally {
    refreshBrowserWebPushState();
  }
}

export async function reconcileBrowserWebPush(): Promise<void> {
  if (!canUseBrowserWebPush()) return;
  try {
    await reconcileWebPush(browserDeps());
  } finally {
    refreshBrowserWebPushState();
  }
}

function browserDeps(): WebPushDeps {
  const generation = getSessionRefreshGeneration();
  const { signal } = sessionRequests;
  const container = navigator.serviceWorker;
  return {
    scriptUrl: WEB_PUSH_SCRIPT_URL,
    scope: WEB_PUSH_SCOPE,
    isBrowser: canUseBrowserWebPush,
    getRegistration: (scope) => container.getRegistration(scope),
    register: async (scriptUrl, options) => {
      const registration = await container.register(scriptUrl, options);
      const ready = await raceTimeout(container.ready, 5_000);
      if (
        ready?.active?.scriptURL !== new URL(scriptUrl, location.origin).href
      ) {
        throw new Error('Browser push worker did not activate');
      }
      return registration;
    },
    getPublicKey: readBrowserPushPublicKey,
    putSubscription: (body) => storeBrowserPushSubscription(body, signal),
    deleteSubscription: (endpoint) =>
      deleteBrowserPushSubscription(endpoint, signal),
    lock: (name, task) => {
      if (!navigator.locks) return task();
      return navigator.locks.request(name, task) as Promise<
        Awaited<ReturnType<typeof task>>
      >;
    },
    storage: localStorage,
    userId: () =>
      !signal.aborted && generation === getSessionRefreshGeneration()
        ? readUserId()
        : undefined,
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}
