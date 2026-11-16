/** One browser profile, one push endpoint. The worker stores nothing. */

export const WEB_PUSH_SCRIPT_URL = '/app/web-push-sw.js';
export const WEB_PUSH_SCOPE = '/app/';
const SYNCED_KEY = 'web-push-synced';
const LOCK_NAME = 'macro-web-push';

export type WebPushSubscriptionBody = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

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
  putSubscription: (body: WebPushSubscriptionBody) => Promise<boolean>;
  deleteSubscription: (endpoint: string) => Promise<void>;
  lock: <T>(name: string, task: () => Promise<T>) => Promise<T>;
  storage: WebPushStorage;
  userId: () => string | undefined;
  wait: (ms: number) => Promise<void>;
};

type Synced = { userId: string; endpoint: string };

/** True when the push worker, not the retirement stub, controls the app. */
export async function browserPushWorkerIsActive(
  scope = WEB_PUSH_SCOPE
): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    return scriptUrl(registration).endsWith('/web-push-sw.js');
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
export async function enableWebPush(deps: WebPushDeps): Promise<void> {
  if (!deps.isBrowser()) return;
  const registration = await prepareRegistration(deps);
  if (!registration) return;
  const publicKey = await deps.getPublicKey();
  if (!publicKey) return;
  await deps.lock(LOCK_NAME, async () => {
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(publicKey),
      });
    }
    const body = subscriptionBody(subscription);
    if (!body) return;
    const userId = deps.userId() ?? '';
    const previous = readSynced(deps.storage);
    if (previous?.endpoint === body.endpoint && previous.userId === userId) {
      return;
    }
    if (!(await deps.putSubscription(body))) return;
    deps.storage.setItem(
      SYNCED_KEY,
      JSON.stringify({ userId, endpoint: body.endpoint } satisfies Synced)
    );
  });
}

/** Drop the browser subscription and ask the server to forget the endpoint. */
export async function disableWebPush(deps: WebPushDeps): Promise<void> {
  if (!deps.isBrowser()) return;
  const registration = await deps.getRegistration(deps.scope);
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    const endpoint = subscription.endpoint;
    await subscription.unsubscribe();
    await deps.deleteSubscription(endpoint);
  }
  deps.storage.removeItem(SYNCED_KEY);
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
): WebPushSubscriptionBody | undefined {
  const json = subscription.toJSON();
  const endpoint = json.endpoint ?? subscription.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return undefined;
  return { endpoint, p256dh, auth };
}

function readSynced(storage: WebPushStorage): Synced | undefined {
  const raw = storage.getItem(SYNCED_KEY);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<Synced>;
    if (
      typeof parsed.endpoint !== 'string' ||
      typeof parsed.userId !== 'string'
    ) {
      return undefined;
    }
    return { endpoint: parsed.endpoint, userId: parsed.userId };
  } catch {
    return undefined;
  }
}
