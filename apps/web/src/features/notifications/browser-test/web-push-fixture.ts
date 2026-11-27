import {
  disableWebPush,
  enableWebPush,
  type WebPushDeps,
  type WebPushSubscriptionHandle,
} from '../web-push-registration';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/fixture-one';
const SUBSCRIBE_COUNT = 'web-push-fixture-subscribes';
const ENDPOINT_KEY = 'web-push-fixture-endpoint';

declare global {
  interface Window {
    __webPushDone: Promise<void>;
  }
}

function rememberSubscribe() {
  const count = Number(localStorage.getItem(SUBSCRIBE_COUNT) ?? '0') + 1;
  localStorage.setItem(SUBSCRIBE_COUNT, String(count));
  localStorage.setItem(ENDPOINT_KEY, ENDPOINT);
}

function forgetSubscribe() {
  localStorage.removeItem(ENDPOINT_KEY);
}

function fakeSubscription(): WebPushSubscriptionHandle {
  return {
    endpoint: ENDPOINT,
    unsubscribe: async () => {
      forgetSubscribe();
      return true;
    },
    toJSON: () => ({
      endpoint: ENDPOINT,
      keys: { p256dh: 'p256dh-fixture', auth: 'auth-fixture' },
    }),
  };
}

function installFakePushManager() {
  PushManager.prototype.getSubscription = async function getSubscription() {
    return localStorage.getItem(ENDPOINT_KEY) ? fakeSubscription() : null;
  } as PushManager['getSubscription'];
  PushManager.prototype.subscribe = async function subscribe() {
    if (!localStorage.getItem(ENDPOINT_KEY)) rememberSubscribe();
    return fakeSubscription() as unknown as PushSubscription;
  };
}

function browserDeps(): WebPushDeps {
  const container = navigator.serviceWorker;
  return {
    scriptUrl: '/app/web-push-test-sw.js',
    scope: '/app/',
    isBrowser: () => 'serviceWorker' in navigator,
    getRegistration: (scope) =>
      container.getRegistration(scope) as ReturnType<
        WebPushDeps['getRegistration']
      >,
    register: (scriptUrl, options) =>
      container.register(scriptUrl, options) as ReturnType<
        WebPushDeps['register']
      >,
    getPublicKey: async () => {
      const response = await fetch(
        '/notification/v1/web_push/vapid_public_key'
      );
      if (!response.ok) return undefined;
      const body = (await response.json()) as { publicKey?: string };
      return body.publicKey;
    },
    putSubscription: async (body) => {
      const response = await fetch('/notification/v1/web_push/subscriptions', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return response.ok;
    },
    deleteSubscription: async (endpoint) => {
      const response = await fetch('/notification/v1/web_push/subscriptions', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      });
      if (response.ok || response.status === 404) return;
      throw new Error('delete failed');
    },
    lock: (name, task) => {
      if (!navigator.locks) return task();
      return navigator.locks.request(name, () => task()) as Promise<
        Awaited<ReturnType<typeof task>>
      >;
    },
    storage: localStorage,
    userId: () => 'macro|user@example.com',
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}

installFakePushManager();

document.querySelector('#on')?.addEventListener('click', () => {
  window.__webPushDone = enableWebPush(browserDeps());
});

document.querySelector('#off')?.addEventListener('click', () => {
  window.__webPushDone = disableWebPush(browserDeps());
});
