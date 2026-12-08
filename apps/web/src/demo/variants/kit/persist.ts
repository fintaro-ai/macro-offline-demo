/**
 * A UI kit's saved state, kit-agnostic: one JSON value per browser under one
 * `localStorage` key (a per-viewer convenience: what the kit shows, never
 * Macro data). The kit gives the key, older keys to read once and the
 * function that makes a stored value safe (`validate`: unknown fields
 * dropped, the rest bounded, old schemas migrated); anything unreadable
 * falls back to `fresh()`. Storage that cannot be reached (a private
 * window, blocked site data, a full quota) never throws: the kit works and
 * forgets.
 *
 * Keys under the demo's world prefix (`LOCAL_STORAGE_WORLD_PREFIX`) keep the
 * save through `?demo-locale` and `?demo-start` and clear it with
 * `?demo-reset` (`lifecycle.ts`).
 */

/** What a kit store reads from. */
export type KitStorageRead = Pick<Storage, 'getItem'>;

/** What a kit store writes to; `removeItem` drops a legacy key once read. */
export type KitStorageWrite = Pick<Storage, 'setItem'> &
  Partial<Pick<Storage, 'removeItem'>>;

export type KitStoreOptions<T> = {
  /** The key the state is saved under. */
  key: string;
  /** Keys an older version saved under: read when `key` holds nothing. */
  legacyKeys?: readonly string[];
  /** A stored value made safe (and migrated); `fresh()` for anything else. */
  validate: (data: unknown) => T;
  /** The state of a browser that saved nothing. */
  fresh: () => T;
};

export type KitStore<T> = {
  readonly key: string;
  /** The saved state, made safe, or `fresh()`. */
  load: (storage: KitStorageRead | undefined) => T;
  /** Saves `state` and drops the legacy keys; never throws. */
  save: (
    storage: (KitStorageRead & KitStorageWrite) | KitStorageWrite | undefined,
    state: T
  ) => void;
};

/** The stored JSON under `key`, else the first legacy key holding one. */
function readRaw(
  storage: KitStorageRead,
  key: string,
  legacyKeys: readonly string[]
): string | null {
  const own = storage.getItem(key);
  if (own !== null) return own;
  for (const legacy of legacyKeys) {
    const raw = storage.getItem(legacy);
    if (raw !== null) return raw;
  }
  return null;
}

export function createKitStore<T>(options: KitStoreOptions<T>): KitStore<T> {
  const legacyKeys = options.legacyKeys ?? [];
  return {
    key: options.key,
    load: (storage) => {
      try {
        const raw = storage ? readRaw(storage, options.key, legacyKeys) : null;
        return raw ? options.validate(JSON.parse(raw)) : options.fresh();
      } catch {
        return options.fresh();
      }
    },
    save: (storage, state) => {
      try {
        storage?.setItem(options.key, JSON.stringify(state));
        for (const legacy of legacyKeys) storage?.removeItem?.(legacy);
      } catch {
        // Private windows and full storage: the kit works, it just forgets.
      }
    },
  };
}

/** The browser's localStorage, or nothing where it cannot be reached. */
export function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
