/**
 * A small typed JSON store per tenant, the server side of the demo's
 * `readJson` / `writeJson` / `updateJson` over `workspace:<key>`. Values are
 * JSON documents; reads return a fresh copy, so callers may mutate them.
 * `update` reads, changes and writes in one transaction.
 */
import type { Database } from 'bun:sqlite';

export interface TenantStore {
  read<T>(key: string, fallback: T): T;
  write<T>(key: string, value: T): void;
  update<T>(key: string, fallback: T, change: (value: T) => T): T;
  delete(key: string): void;
}

export class JsonStore {
  constructor(private readonly db: Database) {}

  /** The store of one tenant. */
  forTenant(tenant: string): TenantStore {
    return {
      read: (key, fallback) => this.read(tenant, key, fallback),
      write: (key, value) => this.write(tenant, key, value),
      update: (key, fallback, change) =>
        this.db.transaction(() => {
          const next = change(this.read(tenant, key, fallback));
          this.write(tenant, key, next);
          return next;
        })(),
      delete: (key) => {
        this.db.run('DELETE FROM kv WHERE tenant = ? AND key = ?', [
          tenant,
          key,
        ]);
      },
    };
  }

  private read<T>(tenant: string, key: string, fallback: T): T {
    const row = this.db
      .query<{ value: string }, [string, string]>(
        'SELECT value FROM kv WHERE tenant = ? AND key = ?'
      )
      .get(tenant, key);
    if (!row) return structuredClone(fallback);
    // The value was written by `write` from a `T`; the key fixes its type.
    const value: T = JSON.parse(row.value);
    return value;
  }

  private write<T>(tenant: string, key: string, value: T): void {
    this.db.run(
      `INSERT INTO kv (tenant, key, value, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (tenant, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [tenant, key, JSON.stringify(value), new Date().toISOString()]
    );
  }
}
