import { isTauri } from '@core/util/platform';
import { notificationServiceClient } from '@service-notification/client';
import {
  disableWebPush,
  enableWebPush,
  WEB_PUSH_SCOPE,
  WEB_PUSH_SCRIPT_URL,
  type WebPushDeps,
  type WebPushRegistrationHandle,
} from './web-push-registration';

let readUserId: () => string | undefined = () => undefined;

/** The signed-in user. A later account on this profile must store again. */
export function setWebPushUserId(read: () => string | undefined): void {
  readUserId = read;
}

export function canUseBrowserWebPush(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    !isTauri()
  );
}

/** Opt in. A missing public key leaves the channel quiet. */
export async function enableBrowserWebPush(): Promise<void> {
  await enableWebPush(browserDeps());
}

/** Opt out. A missing row is already the state we want. */
export async function disableBrowserWebPush(): Promise<void> {
  await disableWebPush(browserDeps());
}

function browserDeps(): WebPushDeps {
  const container = navigator.serviceWorker;
  return {
    scriptUrl: WEB_PUSH_SCRIPT_URL,
    scope: WEB_PUSH_SCOPE,
    isBrowser: canUseBrowserWebPush,
    getRegistration: (scope) =>
      container.getRegistration(scope) as Promise<
        WebPushRegistrationHandle | undefined
      >,
    register: (scriptUrl, options) =>
      container.register(
        scriptUrl,
        options
      ) as Promise<WebPushRegistrationHandle>,
    getPublicKey: async () => {
      const result = await notificationServiceClient.getVapidPublicKey();
      if (result.isErr()) return undefined;
      return result.value.publicKey;
    },
    putSubscription: async (body) => {
      const result =
        await notificationServiceClient.putWebPushSubscription(body);
      return result.isOk();
    },
    deleteSubscription: async (endpoint) => {
      const result = await notificationServiceClient.deleteWebPushSubscription({
        endpoint,
      });
      if (result.isOk()) return;
      if (result.error.every((error) => error.code === 'NOT_FOUND')) return;
      throw new Error('unable to delete subscription');
    },
    lock: (name, task) => {
      if (!navigator.locks) return task();
      return navigator.locks.request(name, task) as Promise<
        Awaited<ReturnType<typeof task>>
      >;
    },
    storage: localStorage,
    userId: () => readUserId(),
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}
