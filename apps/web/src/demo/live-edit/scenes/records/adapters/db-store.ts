/**
 * Database storage for the records scenes: a small database (one table) with
 * deterministic ids that a scene fills, and the removal of everything such a
 * database owns. It writes the tables the app's own database handler reads
 * (`tpd_*`); rows and columns are written afterwards through `applyOps` of
 * `handlers/tasks-projects-databases/databases.ts`, the call the grid's own
 * edits take (`lead-hunt/database-writer.ts` does the same for its database).
 *
 * The form scene's form answers into such a database (a form's questions are
 * columns, its responses rows).
 */
import { recordActivity } from '../../../../handlers/tasks-projects-databases/activity';
import {
  DB,
  seedPosition,
  tableRows,
} from '../../../../handlers/tasks-projects-databases/databases-model';
import { TPD } from '../../../../handlers/tasks-projects-databases/model';
import {
  definitions,
  options,
  propsTable,
} from '../../../../handlers/tasks-projects-databases/properties';
import { emitGateway } from '../../../../runtime/ws/gateway';
import { DEMO_PEOPLE } from '../../../../seed/world';
import { ids } from '../../../../store/ids';
import type { DemoStore } from '../../../../store/store';

/** The deterministic ids of a scene's database, by the id of its file. */
export function dbIds(fileId: string) {
  return {
    database: fileId,
    table: ids.uuid(`${fileId}:table`),
    column: (key: string): string => ids.uuid(`${fileId}:column:${key}`),
    option: (column: string, option: string): string =>
      ids.uuid(`${fileId}:option:${column}:${option}`),
    row: (n: number): string => ids.uuid(`${fileId}:row:${n}`),
  };
}

export function viewerOf(store: DemoStore): string {
  return store.session.userId ?? DEMO_PEOPLE[0]!.userId;
}

export function databaseExists(store: DemoStore, databaseId: string): boolean {
  return Boolean(DB.databases(store).get(databaseId));
}

/**
 * Removes the database and everything it owns: rows and their values,
 * column placements, the definitions and options it owns, views, the change
 * journal and its activity. Idempotent.
 */
export function removeDatabase(store: DemoStore, databaseId: string): void {
  const existed = databaseExists(store, databaseId);
  const tables = DB.tables(store).list(
    (table) => table.databaseId === databaseId
  );
  for (const table of tables) {
    for (const row of tableRows(store, table.id)) {
      DB.rows(store).remove(row.id);
      propsTable(store).remove(row.id);
    }
    DB.journals(store).remove(table.id);
  }
  for (const row of DB.rows(store).list(
    (entry) => entry.databaseId === databaseId
  )) {
    DB.rows(store).remove(row.id);
    propsTable(store).remove(row.id);
  }
  const owned = definitions(store).list(
    (definition) =>
      definition.scope === 'DATABASE' && definition.principalId === databaseId
  );
  const definitionIds = new Set(owned.map((definition) => definition.id));
  for (const option of options(store).list((entry) =>
    definitionIds.has(entry.propertyDefinitionId)
  )) {
    options(store).remove(option.id);
  }
  for (const column of DB.columns(store).list(
    (entry) => entry.databaseId === databaseId
  )) {
    DB.columns(store).remove(column.id);
  }
  for (const id of definitionIds) definitions(store).remove(id);
  for (const view of DB.views(store).list(
    (entry) => entry.databaseId === databaseId
  )) {
    DB.views(store).remove(view.id);
  }
  for (const table of tables) DB.tables(store).remove(table.id);
  store
    .table<{ id: string; entityId: string; containerId?: string | null }>(
      TPD.activity
    )
    .list(
      (row) => row.entityId === databaseId || row.containerId === databaseId
    )
    .forEach((row) => {
      store.table(TPD.activity).remove(row.id);
    });
  DB.databases(store).remove(databaseId);
  if (existed) {
    emitGateway({ type: 'database_changed', data: { databaseId } });
  }
}

export type DatabaseShell = {
  databaseId: string;
  tableId: string;
  name: string;
  tableName: string;
  /** The first column every new table has; none when the scene adds every column itself. */
  firstColumn?: { key: string; name: string };
  /** The id the scene's file has: every id of the database derives from it (`dbIds`). */
  fileId: string;
};

/**
 * Inserts an empty database with one table and one text column (the table a
 * new database starts with), under the deterministic ids of `dbIds(fileId)`.
 */
export function insertDatabaseShell(
  store: DemoStore,
  shell: DatabaseShell
): void {
  const now = new Date().toISOString();
  const owner = viewerOf(store);
  const dids = dbIds(shell.fileId);
  DB.databases(store).insert({
    id: shell.databaseId,
    name: shell.name,
    ownerId: owner,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    projectId: null,
    appearance: null,
    tableIds: [shell.tableId],
    teamAccess: 'edit',
  });
  DB.tables(store).insert({
    id: shell.tableId,
    databaseId: shell.databaseId,
    name: shell.tableName,
    position: seedPosition(0),
    version: 1,
  });
  if (shell.firstColumn) {
    const definitionId = ids.uuid(
      `${shell.fileId}:definition:${shell.firstColumn.key}`
    );
    definitions(store).insert({
      id: definitionId,
      scope: 'DATABASE',
      principalId: shell.databaseId,
      displayName: shell.firstColumn.name,
      dataType: 'STRING',
      isMultiSelect: false,
      specificEntityType: null,
      isSystem: false,
      isMetadata: false,
      createdAt: now,
      updatedAt: now,
    });
    DB.columns(store).insert({
      id: dids.column(shell.firstColumn.key),
      tableId: shell.tableId,
      databaseId: shell.databaseId,
      definitionId,
      position: seedPosition(0),
      config: null,
      displayName: null,
      inferType: false,
    });
  }
  recordActivity(store, {
    actorId: owner,
    entityType: 'DATABASE',
    entityId: shell.databaseId,
    action: { __typename: 'GraphqlActivityCreated', nothing: true },
  });
  emitGateway({
    type: 'database_changed',
    data: { databaseId: shell.databaseId },
  });
}
