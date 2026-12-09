/**
 * The lead-hunt scene's database: a "Leads" database that is created when the
 * database agent reaches it and then fills row by row, live, in the grid the
 * visitor has open. It writes the tables the app's own database handler reads
 * (`tpd_*`), and every row goes through `applyOps` of
 * `handlers/tasks-projects-databases/databases.ts`, the call the grid's own edits
 * take, so the table version, the journal and the `database_table_changed`
 * frame behave as in the real app and an open grid inserts the row without a
 * reload. Nothing here is a second implementation of a database.
 *
 * Writing model:
 * - `create` inserts the database, one table, eight typed columns (each bound
 *   to a definition the database owns, selects with their options) and one table
 *   view, all with deterministic ids. It emits only `database_changed`, so a
 *   Drive list that is open learns of it; until the scene routes there nobody
 *   looks. Nothing is created before it (the database is not in Drive or search
 *   earlier) and `purge` removes every trace.
 * - `row(n, 'base')` inserts the row with company, city, country and industry;
 *   `row(n, 'rest')` updates it with employees, score, fit and status. One
 *   `applyOps` per call, never per cell (`applyOps` serialises every `tpd_*`
 *   table on each call).
 * - Status is "Draft ready" exactly when `state.drafted` holds the lead when the
 *   `rest` phase runs, else "Found". A `rest` without its base, or a base twice,
 *   writes nothing, so a replay or a lead nobody found is harmless.
 * - Rows appear in the order they are inserted; the timeline inserts 1..6.
 *
 * Labels follow `state.locale` at the time of the call (the scene never switches
 * language mid-run).
 */

import { recordActivity } from '../handlers/tasks-projects-databases/activity';
import { applyOps } from '../handlers/tasks-projects-databases/databases';
import {
  DATA_TYPES,
  DB,
  seedPosition,
  tableRows,
} from '../handlers/tasks-projects-databases/databases-model';
import { TPD } from '../handlers/tasks-projects-databases/model';
import {
  definitions,
  options,
  propsTable,
} from '../handlers/tasks-projects-databases/properties';
import type { LiveText } from '../live-edit/types';
import { emitGateway } from '../runtime/ws/gateway';
import { DEMO_PEOPLE } from '../seed/world';
import { getDemoStore } from '../store/current';
import { ids } from '../store/ids';
import type { DemoStore } from '../store/store';
import { leadHuntIds } from './ids';
import type { Lead, LeadProfile } from './types';

/** What the writer reads of the scene state (`LeadHuntState` has all of it). */
export type DatabaseWriterState = {
  profile: LeadProfile;
  locale: 'de' | 'en';
  drafted: ReadonlySet<number>;
};

export interface DatabaseWriter {
  /** Removes the database, table, columns, definitions, options, rows, values, views, journal and activity; idempotent. */
  purge(): void;
  /** Creates the empty database with its schema. Idempotent: an existing one is kept. */
  create(state: DatabaseWriterState): void;
  /** Writes one phase of a lead's row in one `applyOps`; a no-op for what is not there to write. */
  row(state: DatabaseWriterState, lead: Lead, phase: 'base' | 'rest'): void;
}

export type DatabaseWriterOptions = {
  /** The store to write to, read at every call; the page's demo store by default. */
  store?: () => DemoStore;
};

// --- schema ------------------------------------------------------------------------

type ColumnKey =
  | 'company'
  | 'city'
  | 'country'
  | 'industry'
  | 'employees'
  | 'score'
  | 'fit'
  | 'status';

type OptionSpec = { key: string; label: LiveText; color: string | null };

type ColumnSpec = {
  key: ColumnKey;
  name: LiveText;
  type: 'text' | 'number' | 'select';
  options?: readonly OptionSpec[];
};

const text = (de: string, en: string): LiveText => ({ de, en });

const COUNTRY_OPTIONS: readonly OptionSpec[] = [
  { key: 'AT', label: text('AT', 'AT'), color: 'red' },
  { key: 'DE', label: text('DE', 'DE'), color: 'amber' },
  { key: 'CH', label: text('CH', 'CH'), color: 'tomato' },
];

const FIT_OPTIONS: readonly OptionSpec[] = [
  { key: 'high', label: text('hoch', 'high'), color: 'green' },
  { key: 'medium', label: text('mittel', 'medium'), color: 'amber' },
];

const STATUS_OPTIONS: readonly OptionSpec[] = [
  { key: 'found', label: text('Gefunden', 'Found'), color: 'gray' },
  { key: 'draft', label: text('Entwurf bereit', 'Draft ready'), color: 'blue' },
];

/** The eight columns in grid order; the first is the row's title. */
export const LEAD_COLUMNS: readonly ColumnSpec[] = [
  { key: 'company', name: text('Firma', 'Company'), type: 'text' },
  { key: 'city', name: text('Ort', 'City'), type: 'text' },
  {
    key: 'country',
    name: text('Land', 'Country'),
    type: 'select',
    options: COUNTRY_OPTIONS,
  },
  { key: 'industry', name: text('Branche', 'Industry'), type: 'text' },
  {
    key: 'employees',
    name: text('Mitarbeitende', 'Employees'),
    type: 'number',
  },
  { key: 'score', name: text('Score', 'Score'), type: 'number' },
  {
    key: 'fit',
    name: text('Eignung', 'Fit'),
    type: 'select',
    options: FIT_OPTIONS,
  },
  {
    key: 'status',
    name: text('Status', 'Status'),
    type: 'select',
    options: STATUS_OPTIONS,
  },
];

const LEAD_COUNT = 6;

const key = (what: string): string => `live-edit:lead-hunt:${what}`;

/** Deterministic ids of the schema, beside the ones `leadHuntIds` holds. */
export const leadSchemaIds = {
  column: (column: ColumnKey): string => ids.uuid(key(`column:${column}`)),
  definition: (column: ColumnKey): string =>
    ids.uuid(key(`definition:${column}`)),
  option: (column: ColumnKey, option: string): string =>
    ids.uuid(key(`option:${column}:${option}`)),
  view: ids.uuid(key('view')),
};

function viewerOf(store: DemoStore): string {
  return store.session.userId ?? DEMO_PEOPLE[0]!.userId;
}

// --- cells -------------------------------------------------------------------------

type Cell = { column: string; value: { type: string; value?: unknown } };

const textCell = (column: ColumnKey, value: string): Cell => ({
  column: leadSchemaIds.column(column),
  value: { type: 'text', value },
});

const numberCell = (column: ColumnKey, value: number): Cell => ({
  column: leadSchemaIds.column(column),
  value: { type: 'number', value },
});

const optionCell = (column: ColumnKey, option: string): Cell => ({
  column: leadSchemaIds.column(column),
  value: {
    type: 'options',
    value: [{ id: leadSchemaIds.option(column, option) }],
  },
});

function baseCells(lead: Lead, locale: 'de' | 'en'): Cell[] {
  return [
    textCell('company', lead.company),
    textCell('city', lead.city),
    optionCell('country', lead.country),
    textCell('industry', lead.industry[locale]),
  ];
}

function restCells(lead: Lead, drafted: boolean): Cell[] {
  return [
    numberCell('employees', lead.employees),
    numberCell('score', lead.score),
    optionCell('fit', lead.fit),
    optionCell('status', drafted ? 'draft' : 'found'),
  ];
}

// --- writer ------------------------------------------------------------------------

function schemaExists(store: DemoStore): boolean {
  return Boolean(DB.databases(store).get(leadHuntIds.database));
}

function insertSchema(store: DemoStore, state: DatabaseWriterState): void {
  const { locale, profile } = state;
  const now = new Date().toISOString();
  const viewer = viewerOf(store);
  const name = profile.databaseName[locale];

  DB.databases(store).insert({
    id: leadHuntIds.database,
    name,
    ownerId: viewer,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    projectId: null,
    appearance: null,
    tableIds: [leadHuntIds.table],
    teamAccess: 'edit',
  });
  DB.tables(store).insert({
    id: leadHuntIds.table,
    databaseId: leadHuntIds.database,
    name,
    position: seedPosition(0),
    version: 1,
  });

  LEAD_COLUMNS.forEach((column, index) => {
    const definitionId = leadSchemaIds.definition(column.key);
    const kind = DATA_TYPES[column.type];
    definitions(store).insert({
      id: definitionId,
      scope: 'DATABASE',
      principalId: leadHuntIds.database,
      displayName: column.name[locale],
      dataType: kind.dataType,
      isMultiSelect: kind.multi,
      specificEntityType: kind.entity,
      isSystem: false,
      isMetadata: false,
      createdAt: now,
      updatedAt: now,
    });
    column.options?.forEach((option, displayOrder) => {
      options(store).insert({
        id: leadSchemaIds.option(column.key, option.key),
        propertyDefinitionId: definitionId,
        displayOrder,
        value: { string: option.label[locale] },
        color: option.color,
        createdAt: now,
        updatedAt: now,
      });
    });
    DB.columns(store).insert({
      id: leadSchemaIds.column(column.key),
      tableId: leadHuntIds.table,
      databaseId: leadHuntIds.database,
      definitionId,
      position: seedPosition(index),
      config: null,
      displayName: null,
      inferType: false,
    });
  });

  DB.views(store).insert({
    id: leadSchemaIds.view,
    databaseId: leadHuntIds.database,
    tableId: leadHuntIds.table,
    name: locale === 'de' ? 'Alle Leads' : 'All leads',
    position: seedPosition(0),
    query: { filter: null, sort: [] },
    layout: {
      kind: 'table',
      columns: LEAD_COLUMNS.map((column) => ({
        column: leadSchemaIds.column(column.key),
        width: null,
      })),
    },
    createdAt: now,
    updatedAt: now,
    positions: [],
  });

  recordActivity(store, {
    actorId: viewer,
    entityType: 'DATABASE',
    entityId: leadHuntIds.database,
    action: { __typename: 'GraphqlActivityCreated', nothing: true },
  });
}

function removeAll(store: DemoStore): void {
  // Rows first: the visitor may have added some, and their values go with them.
  for (const row of tableRows(store, leadHuntIds.table)) {
    DB.rows(store).remove(row.id);
    propsTable(store).remove(row.id);
  }
  for (let n = 1; n <= LEAD_COUNT; n += 1) {
    DB.rows(store).remove(leadHuntIds.row(n));
    propsTable(store).remove(leadHuntIds.row(n));
  }
  // The definitions the database owns, the scene's and any column the visitor added.
  const owned = definitions(store).list(
    (definition) =>
      definition.scope === 'DATABASE' &&
      definition.principalId === leadHuntIds.database
  );
  const definitionIds = new Set([
    ...LEAD_COLUMNS.map((column) => leadSchemaIds.definition(column.key)),
    ...owned.map((definition) => definition.id),
  ]);
  for (const option of options(store).list((entry) =>
    definitionIds.has(entry.propertyDefinitionId)
  )) {
    options(store).remove(option.id);
  }
  for (const column of DB.columns(store).list(
    (entry) => entry.databaseId === leadHuntIds.database
  )) {
    DB.columns(store).remove(column.id);
  }
  for (const id of definitionIds) definitions(store).remove(id);
  for (const view of DB.views(store).list(
    (entry) => entry.databaseId === leadHuntIds.database
  )) {
    DB.views(store).remove(view.id);
  }
  DB.views(store).remove(leadSchemaIds.view);
  DB.journals(store).remove(leadHuntIds.table);
  for (const table of DB.tables(store).list(
    (entry) => entry.databaseId === leadHuntIds.database
  )) {
    DB.tables(store).remove(table.id);
  }
  DB.tables(store).remove(leadHuntIds.table);
  store
    .table<{ id: string; entityId: string; containerId?: string | null }>(
      TPD.activity
    )
    .list(
      (row) =>
        row.entityId === leadHuntIds.database ||
        row.containerId === leadHuntIds.database
    )
    .forEach((row) => {
      store.table(TPD.activity).remove(row.id);
    });
  DB.databases(store).remove(leadHuntIds.database);
}

export function createDatabaseWriter(
  writerOptions: DatabaseWriterOptions = {}
): DatabaseWriter {
  const storeOf = writerOptions.store ?? getDemoStore;

  return {
    purge() {
      const store = storeOf();
      const existed = schemaExists(store);
      removeAll(store);
      if (existed) {
        emitGateway({
          type: 'database_changed',
          data: { databaseId: leadHuntIds.database },
        });
      }
    },

    create(state) {
      const store = storeOf();
      if (schemaExists(store)) return;
      insertSchema(store, state);
      emitGateway({
        type: 'database_changed',
        data: { databaseId: leadHuntIds.database },
      });
    },

    row(state, lead, phase) {
      const store = storeOf();
      const database = DB.databases(store).get(leadHuntIds.database);
      if (!database) return;
      const rowId = leadHuntIds.row(lead.n);
      const exists = Boolean(DB.rows(store).get(rowId));
      if (phase === 'base' && exists) return;
      if (phase === 'rest' && !exists) return;

      const op =
        phase === 'base'
          ? {
              kind: 'rows',
              table: leadHuntIds.table,
              change: {
                kind: 'insert',
                rows: [baseCells(lead, state.locale)],
                ids: [rowId],
              },
            }
          : {
              kind: 'rows',
              table: leadHuntIds.table,
              change: {
                kind: 'update',
                changes: {
                  kind: 'uniform',
                  rows: [rowId],
                  cells: restCells(lead, state.drafted.has(lead.n)),
                },
              },
            };
      applyOps(store, database, viewerOf(store), [op]);
    },
  };
}
