import type { WebPushSubscriptionRequest } from '@service-notification/generated/schemas/webPushSubscriptionRequest';

/** One browser profile, one push endpoint. The worker stores nothing. */

export const WEB_PUSH_SCRIPT_URL = '/app/web-push-sw.js';
export const WEB_PUSH_SCOPE = '/app/';
export const WEB_PUSH_STORAGE_KEY = 'web-push-synced';
const LOCK_NAME = 'macro-web-push';

export type WebPushSubscriptionHandle = {
  endpoint: string;
  unsubscribe: () => Promise<boolean>;
  toJSON: () => {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  };
};

type WorkerScript = { scriptURL: string } | null | undefined;

export type WebPushRegistrationHandle = {
  unregister: () => Promise<boolean>;
  pushManager: {
    getSubscription: () => Promise<WebPushSubscriptionHandle | null>;
    subscribe: (options: {
      userVisibleOnly: boolean;
      applicationServerKey: BufferSource;
    }) => Promise<WebPushSubscriptionHandle>;
  };
  active?: WorkerScript;
  waiting?: WorkerScript;
  installing?: WorkerScript;
};

export type WebPushStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

export type WebPushDeps = {
  scriptUrl: string;
  scope: string;
  isBrowser: () => boolean;
  getRegistration: (
    scope: string
  ) => Promise<WebPushRegistrationHandle | undefined>;
  register: (
    scriptUrl: string,
    options: { scope: string; updateViaCache: 'none' }
  ) => Promise<WebPushRegistrationHandle>;
  getPublicKey: () => Promise<string | undefined>;
  putSubscription: (body: WebPushSubscriptionRequest) => Promise<boolean>;
  deleteSubscription: (endpoint: string) => Promise<void>;
  lock: <T>(name: string, task: () => Promise<T>) => Promise<T>;
  storage: WebPushStorage;
  userId: () => string | undefined;
  wait: (ms: number) => Promise<void>;
};

type Synced = { userId: string; endpoint: string; enabled: boolean };

/** True when the push worker, not the retirement stub, controls the app. */
export async function browserPushWorkerIsActive(
  scope = WEB_PUSH_SCOPE
): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    return (
      registration?.active?.scriptURL.endsWith('/web-push-sw.js') === true &&
      (await registration.pushManager.getSubscription()) !== null
    );
  } catch {
    return false;
  }
}

export function applicationServerKey(
  base64url: string
): Uint8Array<ArrayBuffer> {
  const padded = base64url.replaceAll('-', '+').replaceAll('_', '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  const binary = atob(`${padded}${'='.repeat(padLength)}`);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Register the push worker and store one subscription for this profile. */
export async function enableWebPush(
  deps: WebPushDeps,
  reconcile = false
): Promise<void> {
  if (!deps.isBrowser()) return;
  const userId = deps.userId();
  if (!userId) return;
  const sameUser = () => deps.userId() === userId;

  await deps.lock(LOCK_NAME, async () => {
    if (!sameUser() || (reconcile && !webPushOptedIn(deps.storage, userId)))
      return;
    const publicKey = await deps.getPublicKey();
    if (!publicKey || !sameUser()) return;
    const registration = await prepareRegistration(deps);
    if (!registration || !sameUser()) return;

    const existing = await registration.pushManager.getSubscription();
    let subscription = existing;
    if (!sameUser()) return;
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(publicKey),
      });
      if (!sameUser()) {
        await subscription.unsubscribe();
        return;
      }
    }

    let stored = false;
    try {
      const body = subscriptionBody(subscription);
      if (!body) return;

      const previous = readSynced(deps.storage);
      if (
        existing &&
        previous?.enabled &&
        previous.endpoint === body.endpoint &&
        previous.userId === userId
      ) {
        return;
      }
      if (!(await deps.putSubscription(body)) || !sameUser()) return;
      deps.storage.setItem(
        WEB_PUSH_STORAGE_KEY,
        JSON.stringify({
          userId,
          endpoint: body.endpoint,
          enabled: true,
        } satisfies Synced)
      );
      stored = true;
    } finally {
      // The server may have accepted PUT even if the browser lost its session
      // before receiving a reply. Remove an unowned local subscription.
      if (!existing && !stored) await subscription.unsubscribe();
    }
  });
}

/** Reconcile an existing opt-in after a restart or account change. */
export async function reconcileWebPush(deps: WebPushDeps): Promise<void> {
  if (!deps.isBrowser()) return;
  const saved = readSynced(deps.storage);
  if (!saved || !deps.userId()) return;
  if (saved.enabled && saved.userId === deps.userId()) {
    await enableWebPush(deps, true);
  } else {
    await disableWebPush(deps, true);
  }
}

/** Drop the browser subscription and ask the server to forget the endpoint. */
export async function disableWebPush(
  deps: WebPushDeps,
  reconcile = false
): Promise<void> {
  if (!deps.isBrowser()) return;
  const userId = deps.userId();
  await deps.lock(LOCK_NAME, async () => {
    const saved = readSynced(deps.storage);
    const sameUser = () => userId === deps.userId();
    const ownsSaved = !!userId && saved?.userId === userId;
    if (!sameUser() && !ownsSaved) return;
    if (reconcile && (!saved || (saved.enabled && saved.userId === userId))) {
      return;
    }

    const registration = await deps.getRegistration(deps.scope);
    const subscription = await registration?.pushManager.getSubscription();
    if (
      !sameUser() &&
      (!ownsSaved ||
        (subscription && subscription.endpoint !== saved?.endpoint))
    ) {
      return;
    }

    const endpoint = subscription?.endpoint ?? saved?.endpoint;
    if (!endpoint) return;
    if (userId) {
      // If DELETE fails, a restart retries the opt-out without subscribing.
      deps.storage.setItem(
        WEB_PUSH_STORAGE_KEY,
        JSON.stringify({ userId, endpoint, enabled: false } satisfies Synced)
      );
    }

    try {
      await subscription?.unsubscribe();
    } finally {
      if (userId && sameUser()) await deps.deleteSubscription(endpoint);
    }
    if (sameUser()) deps.storage.removeItem(WEB_PUSH_STORAGE_KEY);
  });
}

async function prepareRegistration(
  deps: WebPushDeps
): Promise<WebPushRegistrationHandle | undefined> {
  let current = await deps.getRegistration(deps.scope);
  if (scriptUrl(current).endsWith('/sw.js')) {
    await current?.unregister();
    const deadline = Date.now() + 5_000;
    do {
      current = await deps.getRegistration(deps.scope);
      if (!current) break;
      await deps.wait(50);
    } while (Date.now() < deadline);
    if (current) return undefined;
  }
  return deps.register(deps.scriptUrl, {
    scope: deps.scope,
    updateViaCache: 'none',
  });
}

function scriptUrl(
  registration: WebPushRegistrationHandle | undefined
): string {
  return (
    registration?.active?.scriptURL ??
    registration?.waiting?.scriptURL ??
    registration?.installing?.scriptURL ??
    ''
  );
}

function subscriptionBody(
  subscription: WebPushSubscriptionHandle
): WebPushSubscriptionRequest | undefined {
  const json = subscription.toJSON();
  const endpoint = json.endpoint ?? subscription.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return undefined;
  return { endpoint, p256dh, auth };
}

export function webPushOptedIn(
  storage: WebPushStorage,
  userId: string | undefined
): boolean {
  const saved = readSynced(storage);
  return saved?.enabled === true && saved.userId === userId;
}

function readSynced(storage: WebPushStorage): Synced | undefined {
  const raw = storage.getItem(WEB_PUSH_STORAGE_KEY);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<Synced>;
    if (
      typeof parsed.endpoint !== 'string' ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.enabled !== 'boolean'
    ) {
      return undefined;
    }
    return {
      endpoint: parsed.endpoint,
      userId: parsed.userId,
      enabled: parsed.enabled,
    };
  } catch {
    return undefined;
  }
}
