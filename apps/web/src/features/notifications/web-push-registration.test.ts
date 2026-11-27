import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  disableWebPush,
  enableWebPush,
  reconcileWebPush,
  type WebPushDeps,
  type WebPushRegistrationHandle,
  type WebPushStorage,
  type WebPushSubscriptionHandle,
} from './web-push-registration';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/fixture-one';

function memoryStorage(): WebPushStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}

function subscription(): WebPushSubscriptionHandle {
  return {
    endpoint: ENDPOINT,
    unsubscribe: async () => true,
    toJSON: () => ({
      endpoint: ENDPOINT,
      keys: { p256dh: 'key', auth: 'auth' },
    }),
  };
}

function harness(userId = 'macro|a@example.com') {
  let current: WebPushSubscriptionHandle | null = null;
  let subscribeCalls = 0;
  let puts = 0;
  const deleted: string[] = [];
  const storage = memoryStorage();
  const registration: WebPushRegistrationHandle = {
    unregister: async () => true,
    active: { scriptURL: 'https://macro.test/app/web-push-sw.js' },
    pushManager: {
      getSubscription: async () => current,
      subscribe: async () => {
        subscribeCalls += 1;
        current = subscription();
        current.unsubscribe = async () => {
          current = null;
          return true;
        };
        return current;
      },
    },
  };
  const deps = (): WebPushDeps => ({
    scriptUrl: '/app/web-push-sw.js',
    scope: '/app/',
    isBrowser: () => true,
    getRegistration: async () => registration,
    register: async () => registration,
    getPublicKey: async () => 'AAAA',
    putSubscription: async () => {
      puts += 1;
      return true;
    },
    deleteSubscription: async (endpoint) => {
      deleted.push(endpoint);
    },
    lock: (_name, task) => task(),
    storage,
    userId: () => userId,
    wait: async () => undefined,
  });
  return {
    deps,
    expire: () => {
      current = null;
    },
    subscribeCalls: () => subscribeCalls,
    puts: () => puts,
    deleted,
  };
}

describe('enableWebPush', () => {
  it('stores one subscription when two callers share a profile', async () => {
    const profile = harness();
    await enableWebPush(profile.deps());
    await enableWebPush(profile.deps());
    expect(profile.subscribeCalls()).toBe(1);
    expect(profile.puts()).toBe(1);
  });

  it('stores again when the browser profile changes account', async () => {
    const first = harness('macro|a@example.com');
    await enableWebPush(first.deps());
    const second = harness('macro|b@example.com');
    second.deps = () => ({
      ...first.deps(),
      userId: () => 'macro|b@example.com',
    });
    await enableWebPush(second.deps());
    expect(first.puts()).toBe(2);
    expect(first.subscribeCalls()).toBe(1);
  });

  it('stores the replacement when the browser has dropped an expired subscription', async () => {
    const profile = harness();
    await enableWebPush(profile.deps());
    profile.expire();

    await reconcileWebPush(profile.deps());

    expect(profile.subscribeCalls()).toBe(2);
    expect(profile.puts()).toBe(2);
  });

  it('does not subscribe if the account changes while the key loads', async () => {
    const profile = harness();
    let account = 'macro|a@example.com';
    await enableWebPush({
      ...profile.deps(),
      userId: () => account,
      getPublicKey: async () => {
        account = 'macro|b@example.com';
        return 'AAAA';
      },
    });
    expect(profile.subscribeCalls()).toBe(0);
    expect(profile.puts()).toBe(0);
  });

  it('drops a new browser subscription if the account changes during PUT', async () => {
    const profile = harness();
    let account = 'macro|a@example.com';

    await enableWebPush({
      ...profile.deps(),
      userId: () => account,
      putSubscription: async () => {
        account = 'macro|b@example.com';
        return true;
      },
    });

    const registration = await profile.deps().getRegistration('/app/');
    expect(await registration?.pushManager.getSubscription()).toBeNull();
  });

  it('waits until the retirement worker is gone before registering', async () => {
    let reads = 0;
    let registered = false;
    const stub: WebPushRegistrationHandle = {
      unregister: async () => true,
      active: { scriptURL: 'https://macro.test/sw.js' },
      pushManager: {
        getSubscription: async () => null,
        subscribe: async () => subscription(),
      },
    };
    const push: WebPushRegistrationHandle = {
      ...stub,
      active: { scriptURL: 'https://macro.test/app/web-push-sw.js' },
    };
    const deps: WebPushDeps = {
      ...harness().deps(),
      getRegistration: async () => {
        reads += 1;
        if (reads < 3) return stub;
        return undefined;
      },
      register: async () => {
        registered = true;
        return push;
      },
    };
    await enableWebPush(deps);
    expect(registered).toBe(true);
    expect(reads).toBeGreaterThanOrEqual(3);
  });
});

describe('disableWebPush', () => {
  it('drops the old browser subscription when logout finishes after session invalidation', async () => {
    const profile = harness();
    await enableWebPush(profile.deps());
    let account: string | undefined = 'macro|a@example.com';

    await disableWebPush({
      ...profile.deps(),
      userId: () => account,
      lock: async (_name, task) => {
        account = undefined;
        return task();
      },
    });

    const registration = await profile.deps().getRegistration('/app/');
    expect(await registration?.pushManager.getSubscription()).toBeNull();
    expect(profile.deleted).toEqual([]);
  });

  it('retries a failed opt-out on restart without registering again', async () => {
    const profile = harness();
    await enableWebPush(profile.deps());

    await expect(
      disableWebPush({
        ...profile.deps(),
        deleteSubscription: async () => {
          throw new Error('offline');
        },
      })
    ).rejects.toThrow('offline');

    await reconcileWebPush(profile.deps());
    expect(profile.deleted).toEqual([ENDPOINT]);
    expect(profile.subscribeCalls()).toBe(1);
    expect(profile.puts()).toBe(1);
  });

  it('deletes the stored endpoint once', async () => {
    const profile = harness();
    await enableWebPush(profile.deps());
    await disableWebPush(profile.deps());
    expect(profile.deleted).toEqual([ENDPOINT]);
    await enableWebPush(profile.deps());
    expect(profile.puts()).toBe(2);
  });
});

describe('web-push-sw.js', () => {
  const source = readFileSync(
    resolve(process.cwd(), 'public/web-push-sw.js'),
    'utf8'
  );

  it('has no request interception and opens the app by id', () => {
    expect(source).not.toMatch(/\bfetch\b/);
    expect(source).not.toMatch(/\bcaches\b/);
    expect(source).not.toContain('importScripts');
    expect(source).toContain('/app/?webPush=');
    expect(source).toContain('New notification');
  });
});
