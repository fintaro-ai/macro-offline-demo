/**
 * Storage scopes for demo lanes (docs/demo/HOSTING.md, „Lanes“).
 *
 * A lane is a second demo build under a folder of the same origin
 * (`…/macro-offline-demo/<lane>/`). Browsers share localStorage,
 * sessionStorage, IndexedDB, Cache Storage, BroadcastChannel, Web Locks and
 * cookies by origin, not by folder, so without a scope a lane and the root
 * demo would read each other's worlds and each reset would wipe the other.
 *
 * A lane build (`VITE_DEMO_STORAGE_SCOPE=<lane>`) runs `installStorageScope`
 * as an inline script ahead of every other script (`vite-plugin.ts`): from
 * then on every name the page uses is stored under `lane:<lane>:`, and the
 * page sees only its own names, without the prefix. App code and demo code
 * keep their names unchanged. The root build installs nothing, so its names
 * and its visitors' data stay as they were; its reset skips every name under
 * `LANE_STORAGE_PREFIX` (`lifecycle.ts`).
 *
 * Workers keep their own, unscoped globals; the demo's workers store nothing.
 *
 * The scope separates names, not code. It patches this window's prototypes
 * only; a script of the lane reaches unpatched storage through an
 * `about:blank` iframe or a root window. A lane shares the root's origin and
 * trust (HOSTING.md, „Lanes“ → „Vertrauen“).
 */

/** Every lane's storage names start with this. */
export const LANE_STORAGE_PREFIX = 'lane:';

const LANE_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/;

/** Whether `name` is a lane's folder and scope name (`team-a`, `preview`). */
export function isLaneName(name: string): boolean {
  return LANE_NAME.test(name);
}

/** The prefix a lane's storage names carry: `lane:<lane>:`. */
export function laneStoragePrefix(lane: string): string {
  if (!isLaneName(lane)) {
    throw new Error(
      `VITE_DEMO_STORAGE_SCOPE must be a lane name (a-z, 0-9, -): got ${JSON.stringify(lane)}`
    );
  }
  return `${LANE_STORAGE_PREFIX}${lane}:`;
}

/** Whether a stored name belongs to some lane (the root reset skips it). */
export function isLaneStorageName(name: string): boolean {
  return name.startsWith(LANE_STORAGE_PREFIX);
}

/**
 * Removes every key of `storage` that `keep` does not keep, except other
 * lanes' keys. Keys are listed first: removing while indexing would skip one.
 */
export function clearStorageExcept(
  storage: Storage,
  keep: (key: string) => boolean
): void {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (key !== null) keys.push(key);
  }

  for (const key of keys) {
    if (isLaneStorageName(key) || keep(key)) continue;
    storage.removeItem(key);
  }
}

/** The globals `installStorageScope` patches; a window in the browser. */
export type StorageScopeGlobals = {
  Storage: typeof Storage;
  StorageEvent: typeof StorageEvent;
  Document: typeof Document;
  document: Document;
  addEventListener: (
    type: 'storage',
    listener: (event: StorageEvent) => void,
    options: { capture: boolean }
  ) => void;
  dispatchEvent: (event: Event) => boolean;
  IDBFactory?: typeof IDBFactory;
  IDBDatabase?: typeof IDBDatabase;
  CacheStorage?: typeof CacheStorage;
  BroadcastChannel?: typeof BroadcastChannel;
  LockManager?: typeof LockManager;
};

/**
 * Puts every storage name of this page under `prefix`. The function is
 * serialized into the page (`vite-plugin.ts`), so it uses nothing from
 * outside its own body. Each API keeps its shape: a name goes in with the
 * prefix and comes back without it, and listings show only this scope.
 */
export function installStorageScope(
  globals: StorageScopeGlobals,
  prefix: string
): void {
  const own = (name: string) => name.startsWith(prefix);
  const strip = (name: string) => name.slice(prefix.length);

  // localStorage and sessionStorage: keys, listing, length and clear.
  const storage = globals.Storage.prototype;
  const getItem = storage.getItem;
  const setItem = storage.setItem;
  const removeItem = storage.removeItem;
  const keyAt = storage.key;
  const lengthGetter = Object.getOwnPropertyDescriptor(storage, 'length')?.get;
  const ownKeys = (area: Storage) => {
    const keys: string[] = [];
    const count = lengthGetter ? Number(lengthGetter.call(area)) : 0;
    for (let index = 0; index < count; index++) {
      const key = keyAt.call(area, index);
      if (key !== null && own(key)) keys.push(strip(key));
    }
    return keys;
  };
  storage.getItem = function (this: Storage, key: string) {
    return getItem.call(this, prefix + String(key));
  };
  storage.setItem = function (this: Storage, key: string, value: string) {
    setItem.call(this, prefix + String(key), value);
  };
  storage.removeItem = function (this: Storage, key: string) {
    removeItem.call(this, prefix + String(key));
  };
  storage.key = function (this: Storage, index: number) {
    return ownKeys(this)[index] ?? null;
  };
  storage.clear = function (this: Storage) {
    for (const key of ownKeys(this)) removeItem.call(this, prefix + key);
  };
  Object.defineProperty(storage, 'length', {
    configurable: true,
    enumerable: true,
    get(this: Storage) {
      return ownKeys(this).length;
    },
  });

  // Storage events from other tabs: this scope's arrive without the prefix,
  // every other scope's (the root demo, other lanes) never arrive. Events the
  // page raises itself (untrusted, e.g. the login hint) pass unchanged. The
  // listener is the window's first, so it runs before the app's.
  globals.addEventListener(
    'storage',
    (event) => {
      if (!event.isTrusted || event.key === null) return;
      event.stopImmediatePropagation();
      if (!own(event.key)) return;
      globals.dispatchEvent(
        new globals.StorageEvent('storage', {
          key: strip(event.key),
          oldValue: event.oldValue,
          newValue: event.newValue,
          url: event.url,
          storageArea: event.storageArea,
        })
      );
    },
    { capture: true }
  );

  // IndexedDB: database names.
  if (globals.IDBFactory) {
    const factory = globals.IDBFactory.prototype;
    const open = factory.open;
    const deleteDatabase = factory.deleteDatabase;
    const databases = factory.databases;
    factory.open = function (this: IDBFactory, name: string, version?: number) {
      return version === undefined
        ? open.call(this, prefix + name)
        : open.call(this, prefix + name, version);
    };
    factory.deleteDatabase = function (this: IDBFactory, name: string) {
      return deleteDatabase.call(this, prefix + name);
    };
    if (databases) {
      factory.databases = async function (this: IDBFactory) {
        const listed = await databases.call(this);
        return listed.flatMap((database) =>
          database.name && own(database.name)
            ? [{ ...database, name: strip(database.name) }]
            : []
        );
      };
    }
  }
  if (globals.IDBDatabase) {
    const database = globals.IDBDatabase.prototype;
    const nameGetter = Object.getOwnPropertyDescriptor(database, 'name')?.get;
    if (nameGetter) {
      Object.defineProperty(database, 'name', {
        configurable: true,
        enumerable: true,
        get(this: IDBDatabase) {
          const name = String(nameGetter.call(this));
          return own(name) ? strip(name) : name;
        },
      });
    }
  }

  // Cache Storage: cache names (the local AI's model files live there).
  if (globals.CacheStorage) {
    const caches = globals.CacheStorage.prototype;
    const openCache = caches.open;
    const hasCache = caches.has;
    const deleteCache = caches.delete;
    const cacheKeys = caches.keys;
    caches.open = function (this: CacheStorage, name: string) {
      return openCache.call(this, prefix + name);
    };
    caches.has = function (this: CacheStorage, name: string) {
      return hasCache.call(this, prefix + name);
    };
    caches.delete = function (this: CacheStorage, name: string) {
      return deleteCache.call(this, prefix + name);
    };
    caches.keys = async function (this: CacheStorage) {
      const names = await cacheKeys.call(this);
      return names.filter(own).map(strip);
    };
    caches.match = async function (
      this: CacheStorage,
      request: RequestInfo | URL,
      options?: MultiCacheQueryOptions
    ) {
      const names = options?.cacheName
        ? [prefix + options.cacheName]
        : (await cacheKeys.call(this)).filter(own);
      for (const name of names) {
        if (!(await hasCache.call(this, name))) continue;
        const cache = await openCache.call(this, name);
        const response = await cache.match(request, options);
        if (response) return response;
      }
      return undefined;
    };
  }

  // BroadcastChannel: channel names.
  if (globals.BroadcastChannel) {
    const Channel = globals.BroadcastChannel;
    globals.BroadcastChannel = class ScopedBroadcastChannel extends Channel {
      constructor(name: string) {
        super(prefix + String(name));
      }

      override get name() {
        return strip(super.name);
      }
    };
  }

  // Web Locks: lock names.
  if (globals.LockManager) {
    const locks = globals.LockManager.prototype;
    const request = locks.request;
    const query = locks.query;
    Object.defineProperty(locks, 'request', {
      configurable: true,
      writable: true,
      value: function (this: LockManager, name: string, ...rest: unknown[]) {
        return Reflect.apply(request, this, [prefix + name, ...rest]);
      },
    });
    locks.query = async function (this: LockManager) {
      const snapshot = await query.call(this);
      const mine = (lock: LockInfo) =>
        lock.name !== undefined && own(lock.name);
      const named = (lock: LockInfo) => ({
        ...lock,
        name: strip(lock.name ?? ''),
      });
      return {
        held: (snapshot.held ?? []).filter(mine).map(named),
        pending: (snapshot.pending ?? []).filter(mine).map(named),
      };
    };
  }

  // Cookies: names (the app's `login` hint is one). A cookie name cannot
  // hold `:`, so the prefix's other characters become `_`.
  const cookie = Object.getOwnPropertyDescriptor(
    globals.Document.prototype,
    'cookie'
  );
  const cookieGet = cookie?.get;
  const cookieSet = cookie?.set;
  if (cookieGet && cookieSet) {
    const cookiePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, '_');
    Object.defineProperty(globals.document, 'cookie', {
      configurable: true,
      enumerable: true,
      get() {
        return String(cookieGet.call(globals.document))
          .split(/;\s*/)
          .filter((pair) => pair.startsWith(cookiePrefix))
          .map((pair) => pair.slice(cookiePrefix.length))
          .join('; ');
      },
      set(value: string) {
        cookieSet.call(globals.document, cookiePrefix + String(value).trim());
      },
    });
  }
}
