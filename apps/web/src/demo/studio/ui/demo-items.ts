// Finds an item of one kind in the loaded demo world, for the Preview menu's
// Databases and Canvas entries. Domains own their tables, so this only reads
// rows by the fields every document row shares.
import { Result } from 'neverthrow';
import { getDemoStore } from '../../store/current';

type Row = Record<string, unknown>;

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null;
}

function typeOf(row: Row): unknown {
  return row.fileType ?? row.file_type ?? row.documentType ?? row.type;
}

/** The id of the first live row whose type is `kind`, in any table. */
export function findDemoItem(kind: 'database' | 'canvas'): string | undefined {
  // Before the store loads (or outside a demo page) there is nothing to find.
  const tables = Result.fromThrowable(
    () => getDemoStore().world.tables,
    () => undefined
  )();
  if (tables.isErr()) return undefined;
  for (const rows of Object.values(tables.value)) {
    for (const row of Object.values(rows)) {
      if (!isRow(row) || typeOf(row) !== kind) continue;
      if (row.deletedAt || row.deleted_at) continue;
      if (typeof row.id === 'string') return row.id;
    }
  }
  return undefined;
}
