import type { DemoChange, DemoRow, DemoWorld } from './types';

/**
 * A typed view over `world.tables[name]`. Rows returned by `get` and `list`
 * are the stored objects: treat them as read-only and write through
 * `update`, `upsert` or `insert`, so the change is saved and announced.
 * Row ids should not look like integers (object key order would sort them).
 */
export type DemoTable<T extends DemoRow> = {
  readonly name: string;
  get(id: string): T | undefined;
  list(filter?: (row: T) => boolean): T[];
  insert(row: T): T;
  upsert(row: T): T;
  update(
    id: string,
    patch: Partial<T> | ((row: T) => Partial<T>)
  ): T | undefined;
  remove(id: string): boolean;
  count(filter?: (row: T) => boolean): number;
};

function rowsOf<T extends DemoRow>(
  world: DemoWorld,
  name: string
): Record<string, T> {
  world.tables[name] ??= {};
  // The world is untyped JSON; each table's rows are typed by its owner.
  return world.tables[name] as Record<string, T>;
}

/**
 * `onChange` runs after every write; seeds pass none, the store passes its
 * save-and-announce hook.
 */
export function createTable<T extends DemoRow>(
  world: DemoWorld,
  name: string,
  onChange?: (change: DemoChange) => void
): DemoTable<T> {
  const changed = (op: DemoChange['op'], id: string) =>
    onChange?.({ table: name, op, id });

  return {
    name,
    get: (id) => rowsOf<T>(world, name)[id],
    list(filter) {
      const rows = Object.values(rowsOf<T>(world, name));
      return filter ? rows.filter(filter) : rows;
    },
    insert(row) {
      const rows = rowsOf<T>(world, name);
      if (rows[row.id]) {
        throw new Error(`[demo] ${name} already has a row ${row.id}`);
      }
      rows[row.id] = row;
      changed('insert', row.id);
      return row;
    },
    upsert(row) {
      const rows = rowsOf<T>(world, name);
      const existed = row.id in rows;
      rows[row.id] = row;
      changed(existed ? 'update' : 'insert', row.id);
      return row;
    },
    update(id, patch) {
      const rows = rowsOf<T>(world, name);
      const current = rows[id];
      if (!current) return undefined;
      const values = typeof patch === 'function' ? patch(current) : patch;
      const next = { ...current, ...values, id };
      rows[id] = next;
      changed('update', id);
      return next;
    },
    remove(id) {
      const rows = rowsOf<T>(world, name);
      if (!(id in rows)) return false;
      delete rows[id];
      changed('remove', id);
      return true;
    },
    count(filter) {
      const rows = Object.values(rowsOf<T>(world, name));
      return filter ? rows.filter(filter).length : rows.length;
    },
  };
}
