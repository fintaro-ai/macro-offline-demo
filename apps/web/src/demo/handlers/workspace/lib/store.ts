/**
 * The workspace backend's state: JSON values in the demo store's key-value
 * part, under `workspace:<key>`. Saved with the demo world, so a reload keeps
 * it and the demo's resets clear it. Same shape as a server's small JSON
 * store: read with a fallback, write, update in place, delete.
 */
import { getDemoStore } from '../../../store/current';

const PREFIX = 'workspace:';

export function readJson<T>(key: string, fallback: T): T {
  const value = getDemoStore().kv.get<T>(PREFIX + key);
  return value === undefined
    ? structuredClone(fallback)
    : structuredClone(value);
}

export function writeJson<T>(key: string, value: T): void {
  getDemoStore().kv.set(PREFIX + key, structuredClone(value));
}

export function updateJson<T>(
  key: string,
  fallback: T,
  fn: (value: T) => T
): T {
  const next = fn(readJson(key, fallback));
  writeJson(key, next);
  return next;
}

export function deleteJson(key: string): void {
  getDemoStore().kv.delete(PREFIX + key);
}

/** Every workspace key, or only those starting with one of `prefixes`. */
export function resetJson(prefixes?: readonly string[]): void {
  const kv = getDemoStore().world.kv;
  for (const key of Object.keys(kv)) {
    if (!key.startsWith(PREFIX)) continue;
    const own = key.slice(PREFIX.length);
    if (!prefixes || prefixes.some((prefix) => own.startsWith(prefix))) {
      getDemoStore().kv.delete(key);
    }
  }
}
