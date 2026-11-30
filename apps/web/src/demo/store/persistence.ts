import type { DemoWorld } from './types';

export type DemoPersistenceKind = 'indexeddb' | 'localstorage' | 'memory';

/** Where worlds live between loads. Keys are `v1:<locale>`. */
export type DemoPersistence = {
  kind: DemoPersistenceKind;
  read(key: string): Promise<DemoWorld | undefined>;
  write(key: string, world: DemoWorld): Promise<void>;
};

export const DEMO_DATABASE = 'macro-demo';
const WORLD_STORE = 'worlds';
/** Worlds saved in localStorage when IndexedDB is unavailable. */
export const LOCAL_STORAGE_WORLD_PREFIX = 'macro-demo:world:';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DEMO_DATABASE, 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(WORLD_STORE)) {
        open.result.createObjectStore(WORLD_STORE);
      }
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('macro-demo database blocked'));
  });
}

async function indexedDbPersistence(): Promise<DemoPersistence> {
  const database = await openDatabase();
  const store = (mode: IDBTransactionMode) =>
    database.transaction(WORLD_STORE, mode).objectStore(WORLD_STORE);

  return {
    kind: 'indexeddb',
    async read(key) {
      const value: unknown = await request(store('readonly').get(key));
      return isWorld(value) ? value : undefined;
    },
    async write(key, world) {
      await request(store('readwrite').put(world, key));
    },
  };
}

function localStoragePersistence(): DemoPersistence {
  // Probe once: Safari private mode and file:// can throw on write.
  localStorage.setItem(`${LOCAL_STORAGE_WORLD_PREFIX}probe`, '1');
  localStorage.removeItem(`${LOCAL_STORAGE_WORLD_PREFIX}probe`);

  return {
    kind: 'localstorage',
    async read(key) {
      const raw = localStorage.getItem(`${LOCAL_STORAGE_WORLD_PREFIX}${key}`);
      if (!raw) return undefined;
      const value: unknown = JSON.parse(raw);
      return isWorld(value) ? value : undefined;
    },
    async write(key, world) {
      localStorage.setItem(
        `${LOCAL_STORAGE_WORLD_PREFIX}${key}`,
        JSON.stringify(world)
      );
    },
  };
}

export function memoryPersistence(): DemoPersistence {
  const worlds = new Map<string, DemoWorld>();
  return {
    kind: 'memory',
    async read(key) {
      const world = worlds.get(key);
      return world ? structuredClone(world) : undefined;
    },
    async write(key, world) {
      worlds.set(key, structuredClone(world));
    },
  };
}

function isWorld(value: unknown): value is DemoWorld {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    'tables' in value &&
    'kv' in value
  );
}

/** IndexedDB, else localStorage (file:// in some browsers), else memory. */
export async function openDemoPersistence(): Promise<DemoPersistence> {
  try {
    return await indexedDbPersistence();
  } catch (error) {
    console.warn('[demo] IndexedDB unavailable, using localStorage', error);
  }

  try {
    return localStoragePersistence();
  } catch (error) {
    console.warn(
      '[demo] localStorage unavailable, state lasts this page',
      error
    );
  }

  return memoryPersistence();
}
