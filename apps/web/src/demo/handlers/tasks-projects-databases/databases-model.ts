/**
 * Databases as stored: databases, tables, column placements (bound to
 * property definitions the database owns), views with card positions, and
 * rows whose cells are property values keyed by definition id (the props
 * table), as Soup and the view pages read them.
 */
import type { DemoStore } from '../../store/store';
import { TPD } from './model';
import type { DefinitionRow, OptionRow, PropertyValue } from './properties';

export type DatabaseRow = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  trashedAt: string | null;
  projectId: string | null;
  appearance?: unknown;
  /** Tables in tab order. */
  tableIds: string[];
  /** The access the team has (the owner owns it). */
  teamAccess: 'view' | 'comment' | 'edit';
  /** A starter database for the empty state is not created twice. */
  starter?: boolean;
};

export type DbTableRow = {
  id: string;
  databaseId: string;
  name: string;
  position: string;
  version: number;
};

export type DbColumnRow = {
  /** The placement id. */
  id: string;
  tableId: string;
  databaseId: string;
  definitionId: string;
  position: string;
  config: Record<string, unknown> | null;
  displayName: string | null;
  inferType: boolean;
};

export type CardPosition = {
  row: string;
  lane: { kind: 'option'; id: string } | { kind: 'user'; id: string } | { kind: 'none' };
  position: string;
};

export type DbViewRow = {
  id: string;
  databaseId: string;
  tableId: string;
  name: string;
  position: string;
  query: { filter?: unknown; sort?: { column: string; direction: string }[] };
  layout: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  positions: CardPosition[];
};

export type DbRowRow = {
  id: string;
  tableId: string;
  databaseId: string;
  position: string;
  ownerId: string;
  creatorId: string;
  createdAt: string;
  updatedAt: string;
};

/** One committed change of a table: what a `/changes?since=` read lists. */
export type DbChange = {
  change: number;
  version: number;
  rows: { row: string; kind: 'insert' | 'update' | 'delete' }[];
  columns: { column: string; kind: string }[];
};

export type DbJournal = { id: string; changes: DbChange[]; next: number };

export const DB = {
  databases: (store: DemoStore) => store.table<DatabaseRow>(TPD.databases),
  tables: (store: DemoStore) => store.table<DbTableRow>(TPD.dbTables),
  columns: (store: DemoStore) => store.table<DbColumnRow>(TPD.dbColumns),
  views: (store: DemoStore) => store.table<DbViewRow>(TPD.dbViews),
  rows: (store: DemoStore) => store.table<DbRowRow>(TPD.dbRows),
  journals: (store: DemoStore) => store.table<DbJournal>('tpd_database_journals'),
};

/**
 * Position keys as the backend mints them (`fractional_index`): hex bytes
 * ending in the terminator `80`. Seeds use the first keys after `80`.
 */
export function seedPosition(index: number): string {
  if (index <= 0) return '80';
  if (index < 127) return `${(0x80 + index).toString(16)}80`;
  return `ff${(0x80 + Math.min(index - 126, 127)).toString(16)}80`;
}

export function tableColumns(store: DemoStore, tableId: string): DbColumnRow[] {
  return DB.columns(store)
    .list((column) => column.tableId === tableId)
    .sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
}

export function tableRows(store: DemoStore, tableId: string): DbRowRow[] {
  return DB.rows(store)
    .list((row) => row.tableId === tableId)
    .sort((a, b) =>
      a.position < b.position ? -1 : a.position > b.position ? 1 : a.createdAt.localeCompare(b.createdAt)
    );
}

export function tableViews(store: DemoStore, tableId: string): DbViewRow[] {
  return DB.views(store)
    .list((view) => view.tableId === tableId)
    .sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
}

// --- seed builders (plain objects; the seed writes them into the world) -------

export type ColumnSpec = {
  key: string;
  name: string;
  type:
    | 'text'
    | 'number'
    | 'boolean'
    | 'date'
    | 'date_range'
    | 'link'
    | 'select'
    | 'multi_select'
    | 'person'
    | 'people'
    | 'percentage';
  options?: { key: string; label: string; color?: string }[];
};

export const DATA_TYPES: Record<ColumnSpec['type'], { dataType: string; multi: boolean; entity: string | null }> = {
  text: { dataType: 'STRING', multi: false, entity: null },
  number: { dataType: 'NUMBER', multi: false, entity: null },
  percentage: { dataType: 'NUMBER', multi: false, entity: null },
  boolean: { dataType: 'BOOLEAN', multi: false, entity: null },
  date: { dataType: 'DATE', multi: false, entity: null },
  date_range: { dataType: 'DATE_RANGE', multi: false, entity: null },
  link: { dataType: 'LINK', multi: false, entity: null },
  select: { dataType: 'SELECT_STRING', multi: false, entity: null },
  multi_select: { dataType: 'SELECT_STRING', multi: true, entity: null },
  person: { dataType: 'ENTITY', multi: false, entity: 'USER' },
  people: { dataType: 'ENTITY', multi: true, entity: 'USER' },
};

export type SeedTables = {
  databases: Record<string, DatabaseRow>;
  tables: Record<string, DbTableRow>;
  columns: Record<string, DbColumnRow>;
  views: Record<string, DbViewRow>;
  rows: Record<string, DbRowRow>;
  definitions: Record<string, DefinitionRow>;
  options: Record<string, OptionRow>;
  props: Record<string, { id: string; entityType: string; values: Record<string, { aid: string; value: PropertyValue | null }> }>;
};
