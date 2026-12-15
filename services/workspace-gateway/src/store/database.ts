/**
 * The gateway's SQLite database and its migrations. Migrations run in
 * order at startup, each once, recorded in `schema_migrations`. Append new
 * ones; never edit one that has shipped.
 */
import { Database } from 'bun:sqlite';

const MIGRATIONS: readonly string[] = [
  // 1: the per-tenant JSON store (the demo's `workspace:<key>` values)
  `CREATE TABLE kv (
    tenant TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (tenant, key)
  )`,
  // 2: the person directory (Macro user -> workspace person), admin-seeded
  `CREATE TABLE people (
    macro_user_id TEXT PRIMARY KEY,
    tenant TEXT NOT NULL,
    person_id TEXT NOT NULL,
    name TEXT,
    vorname TEXT,
    titel TEXT NOT NULL,
    abteilung TEXT NOT NULL,
    rolle TEXT NOT NULL,
    gruppen TEXT NOT NULL,
    rechtegruppen TEXT NOT NULL,
    farbe TEXT NOT NULL,
    UNIQUE (tenant, person_id)
  )`,
  // 3: data areas per tenant (departments and projects), admin-seeded
  `CREATE TABLE data_areas (
    tenant TEXT NOT NULL,
    id TEXT NOT NULL,
    label TEXT NOT NULL,
    art TEXT NOT NULL CHECK (art IN ('abteilung', 'projekt')),
    PRIMARY KEY (tenant, id)
  )`,
];

/** Opens the database and applies every migration it has not seen. */
export function openDatabase(path: string): Database {
  const db = new Database(path, { create: true, strict: true });
  db.run('PRAGMA journal_mode = WAL');
  db.run(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)'
  );

  const applied = new Set(
    db
      .query<{ version: number }, []>('SELECT version FROM schema_migrations')
      .all()
      .map((row) => row.version)
  );

  MIGRATIONS.forEach((sql, index) => {
    const version = index + 1;
    if (applied.has(version)) return;
    db.transaction(() => {
      db.run(sql);
      db.run('INSERT INTO schema_migrations (version) VALUES (?)', [version]);
    })();
  });

  return db;
}
