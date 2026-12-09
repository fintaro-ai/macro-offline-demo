/**
 * Databases: discovery, schema, the ops journal (rows, columns, views, card
 * moves), view pages (`databaseViewRows`), rows as Soup entities (board
 * lanes, the SQL engine's row source), changes, sharing, webhooks and the
 * AI question stand-in. Every committed batch bumps the table version and
 * pushes `database_table_changed` on the gateway.
 */
import { propertyDateGroupKey } from '@queries/soup/grouped/date-ranges';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import { registerResolvers } from '../../graphql/resolvers';
import {
  registerSoupEntity,
  type SoupEntity,
} from '../../graphql/soup/entities';
import { json, noContent, status } from '../../runtime/reply';
import { type DemoCtx, defineRoutes, defineSharedRoutes } from '../../runtime/router';
import { emitGateway } from '../../runtime/ws/gateway';
import { DEMO_TEAM } from '../../seed/world';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { recordActivity } from './activity';
import {
  DATA_TYPES,
  type DatabaseRow,
  DB,
  type DbColumnRow,
  type DbRowRow,
  type DbTableRow,
  type DbViewRow,
  seedPosition,
  tableColumns,
  tableRows,
  tableViews,
} from './databases-model';
import { asArray, isFavorite, isRecord, OWNER, viewerId } from './model';
import {
  type DefinitionRow,
  definitions,
  entityProperties,
  matchesPropertyLiteral,
  type OptionRow,
  options,
  optionsOf,
  type PropertyValue,
  propertySortValue,
  propsTable,
  putValue,
  removeAssignment,
  V,
  valueOf,
} from './properties';
import { propertyGroupKeys } from './tasks';

// --- REST shapes ----------------------------------------------------------------

function restDatabase(db: DatabaseRow) {
  return {
    id: db.id,
    name: db.name,
    owner_id: db.ownerId,
    created_at: db.createdAt,
    trashed_at: db.trashedAt,
    project_id: db.projectId,
    appearance: db.appearance ?? null,
  };
}

function restTable(table: DbTableRow) {
  return {
    id: table.id,
    database_id: table.databaseId,
    name: table.name,
    position: table.position,
    version: table.version,
  };
}

function restOption(option: OptionRow) {
  return {
    id: option.id,
    property_definition_id: option.propertyDefinitionId,
    display_order: option.displayOrder,
    value:
      option.value.number !== undefined && option.value.number !== null
        ? { type: 'number', value: option.value.number }
        : { type: 'string', value: option.value.string ?? '' },
    color: option.color,
    created_at: option.createdAt,
    updated_at: option.updatedAt,
  };
}

function restOwner(definition: DefinitionRow) {
  switch (definition.scope) {
    case 'DATABASE':
      return { scope: 'database', database_id: definition.principalId };
    case 'USER':
      return { scope: 'user', user_id: definition.principalId };
    case 'TEAM':
      return { scope: 'team', team_id: definition.principalId };
    default:
      return { scope: 'system' };
  }
}

function restDefinition(store: DemoStore, definition: DefinitionRow) {
  return {
    definition: {
      id: definition.id,
      display_name: definition.displayName,
      data_type: definition.dataType,
      owner: restOwner(definition),
      is_multi_select: definition.isMultiSelect,
      specific_entity_type: definition.specificEntityType,
      is_system: definition.isSystem,
      is_metadata: false,
      created_at: definition.createdAt,
      updated_at: definition.updatedAt,
    },
    property_options: optionsOf(store, definition.id).map(restOption),
  };
}

function quote(name: string) {
  return `"${name.replace(/"/g, '""')}"`;
}

function columnName(store: DemoStore, column: DbColumnRow) {
  return column.displayName ?? definitions(store).get(column.definitionId)?.displayName ?? '';
}

function restColumn(store: DemoStore, column: DbColumnRow) {
  const definition = definitions(store).get(column.definitionId);
  return {
    column: {
      id: column.id,
      table_id: column.tableId,
      property_definition_id: column.definitionId,
      position: column.position,
      config: column.config,
      display_name: column.displayName,
      infer_type: column.inferType,
      nullable: true,
    },
    sql_name: quote(columnName(store, column)),
    writable: true,
    shared_outside_database: definition ? definition.scope !== 'DATABASE' : false,
    definition: definition
      ? restDefinition(store, definition)
      : { definition: null, property_options: [] },
  };
}

function restView(view: DbViewRow) {
  return {
    id: view.id,
    databaseId: view.databaseId,
    tableId: view.tableId,
    name: view.name,
    position: view.position,
    query: view.query,
    layout: view.layout,
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
  };
}

function grantFor(db: DatabaseRow, viewer: string) {
  return db.ownerId === viewer ? 'owner' : db.teamAccess;
}

function databaseDetail(store: DemoStore, db: DatabaseRow, viewer: string) {
  return {
    database: restDatabase(db),
    grant: grantFor(db, viewer),
    tables: db.tableIds.flatMap((tableId) => {
      const table = DB.tables(store).get(tableId);
      if (!table) return [];
      return [
        {
          table: restTable(table),
          sql_name: `${quote(db.name)}.${quote(table.name)}`,
          columns: tableColumns(store, tableId).map((column) => restColumn(store, column)),
          views: tableViews(store, tableId).map(restView),
        },
      ];
    }),
  };
}

function listedDatabase(store: DemoStore, db: DatabaseRow, viewer: string) {
  return {
    database: restDatabase(db),
    grant: grantFor(db, viewer),
    tables: db.tableIds.flatMap((id) => {
      const table = DB.tables(store).get(id);
      return table ? [restTable(table)] : [];
    }),
  };
}

// --- cells ------------------------------------------------------------------------

type CellValue = { type: string; value?: unknown };

function optionByLabel(store: DemoStore, definitionId: string, label: string) {
  const wanted = label.trim().toLocaleLowerCase();
  return optionsOf(store, definitionId).find(
    (option) => (option.value.string ?? '').toLocaleLowerCase() === wanted
  );
}

function addOption(store: DemoStore, definitionId: string, label: string, id = ids.fresh()) {
  const now = new Date().toISOString();
  return options(store).insert({
    id,
    propertyDefinitionId: definitionId,
    displayOrder: optionsOf(store, definitionId).length,
    value: { string: label },
    color: null,
    createdAt: now,
    updatedAt: now,
  });
}

/** A write's `CellValue` as the stored property value. */
function cellToValue(store: DemoStore, column: DbColumnRow, cell: CellValue): PropertyValue | null {
  const value = cell.value;
  switch (cell.type) {
    case 'text':
      return String(value ?? '') === '' ? null : V.string(String(value));
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) ? V.number(value) : null;
    case 'boolean':
      return V.boolean(Boolean(value));
    case 'date':
      return typeof value === 'string' && value ? V.date(value, !value.endsWith('T00:00:00Z') && value.includes('T') && !/T00:00:00(\.000)?Z$/.test(value)) : null;
    case 'date_range':
      return isRecord(value) ? V.range(String(value.start), String(value.end)) : null;
    case 'link':
      return asArray(value as string[]).length ? V.links(...asArray(value as string[])) : null;
    case 'options': {
      const ids = asArray(value as Record<string, unknown>[]).map((ref) => {
        if (typeof ref.id === 'string') return ref.id;
        const label = String(ref.label ?? '');
        return (optionByLabel(store, column.definitionId, label) ?? addOption(store, column.definitionId, label)).id;
      });
      return ids.length ? V.select(...ids) : null;
    }
    case 'entities': {
      const refs = asArray(value as Record<string, unknown>[]);
      if (!refs.length) return null;
      return {
        __typename: 'GraphqlEntityReferencePropertyValue',
        references: refs.map((ref) => ({
          entityId: String(ref.entityId),
          entityType: String(ref.entityType ?? 'USER'),
          specificMessageId: null,
        })),
      };
    }
    case 'rows': {
      const rows = asArray(value as string[]);
      return rows.length ? V.refs('DATABASE_ROW', ...rows) : null;
    }
    default:
      return null;
  }
}

// --- rows as Soup entities ----------------------------------------------------------

function toRowEntity(store: DemoStore, row: DbRowRow): SoupEntity {
  const first = tableColumns(store, row.tableId)[0];
  const title = first ? valueOf(store, row.id, first.definitionId) : null;
  const name = title?.__typename === 'GraphqlStringPropertyValue' ? String(title.value) : '';
  return {
    __typename: 'GraphqlSoupDatabaseRow',
    id: row.id,
    entityType: 'DATABASE_ROW',
    tableId: row.tableId,
    databaseId: row.databaseId,
    position: row.position,
    ownerId: row.ownerId,
    creatorId: row.creatorId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    displayName: name,
    name,
    metadata: { ownerId: row.ownerId, ownerType: 'USER', createdAt: row.createdAt, updatedAt: row.updatedAt, viewedAt: null, deletedAt: null },
    properties: entityProperties(store, row.id),
    notifications: [],
    isFavorited: isFavorite(store, store.session.userId ?? '', 'DATABASE_ROW', row.id),
    viewerPermission: { __typename: 'GraphqlAccessLevelPermission', accessLevel: 'EDIT' },
    activity: [],
    frecencyScore: null,
    cacheProjection: null,
  };
}

registerSoupEntity(
  'DATABASE_ROW',
  {
    filterKey: 'databaseRowFilter',
    optIn: true,
    list: (context) => {
      const live = new Set(DB.databases(context.store).list((db) => !db.trashedAt).map((db) => db.id));
      return DB.rows(context.store)
        .list((row) => live.has(row.databaseId))
        .map((row) => toRowEntity(context.store, row));
    },
    literals: {
      tableId: (entity, value) => entity.tableId === value,
      property: (entity, value, context) =>
        matchesPropertyLiteral(context.store, entity.id, 'DATABASE_ROW', value),
    },
    sortValue: (entity, method, context, propertyDefinitionId) =>
      method === 'PROPERTY'
        ? propertySortValue(context.store, entity.id, propertyDefinitionId)
        : undefined,
    groupKeys: (entity, groupBy, context) =>
      propertyGroupKeys(context.store, entity.id, 'DATABASE_ROW', groupBy as Record<string, unknown>, propertyDateGroupKey),
  },
  { owner: OWNER }
);

// --- view pages -----------------------------------------------------------------------

type FilterGroup = { conjunction?: string; conditions?: Record<string, unknown>[] };

function cellText(value: PropertyValue | null): string {
  if (!value) return '';
  switch (value.__typename) {
    case 'GraphqlStringPropertyValue':
      return String(value.value);
    case 'GraphqlNumberPropertyValue':
      return String(value.value);
    case 'GraphqlLinkPropertyValue':
      return asArray(value.urls as string[]).join(' ');
    default:
      return '';
  }
}

function isEmpty(value: PropertyValue | null): boolean {
  if (!value) return true;
  if (value.__typename === 'GraphqlStringPropertyValue') return String(value.value) === '';
  if (value.__typename === 'GraphqlSelectOptionPropertyValue') return !asArray(value.optionIds as string[]).length;
  if (value.__typename === 'GraphqlEntityReferencePropertyValue') return !asArray(value.references as unknown[]).length;
  if (value.__typename === 'GraphqlLinkPropertyValue') return !asArray(value.urls as unknown[]).length;
  return false;
}

function setTest(operator: string, have: string[], wanted: string[]): boolean {
  const any = wanted.some((id) => have.includes(id));
  switch (operator) {
    case 'IS_ANY_OF':
    case 'HAS_ANY':
      return any;
    case 'IS_NONE_OF':
    case 'HAS_NONE':
      return !any;
    case 'HAS_ALL':
      return wanted.every((id) => have.includes(id));
    default:
      return true;
  }
}

function testCell(value: PropertyValue | null, test: Record<string, unknown>): boolean {
  const [kind, raw] = Object.entries(test).find(([, entry]) => entry !== null && entry !== undefined) ?? [];
  const spec = isRecord(raw) ? raw : {};
  const operator = String(spec.operator ?? '');
  switch (kind) {
    case 'presence':
      return operator === 'IS_EMPTY' ? isEmpty(value) : !isEmpty(value);
    case 'text': {
      const have = cellText(value).toLocaleLowerCase();
      const want = String(spec.value ?? '').toLocaleLowerCase();
      if (operator === 'IS') return have === want;
      if (operator === 'IS_NOT') return have !== want;
      if (operator === 'CONTAINS') return have.includes(want);
      if (operator === 'DOES_NOT_CONTAIN') return !have.includes(want);
      if (operator === 'STARTS_WITH') return have.startsWith(want);
      if (operator === 'ENDS_WITH') return have.endsWith(want);
      return true;
    }
    case 'number': {
      if (value?.__typename !== 'GraphqlNumberPropertyValue') return false;
      const have = Number(value.value);
      const want = Number(spec.value);
      return (
        ({
          IS: have === want,
          IS_NOT: have !== want,
          GREATER_THAN: have > want,
          GREATER_THAN_OR_EQUAL: have >= want,
          LESS_THAN: have < want,
          LESS_THAN_OR_EQUAL: have <= want,
        } as Record<string, boolean>)[operator] ?? true
      );
    }
    case 'date': {
      if (value?.__typename !== 'GraphqlDatePropertyValue') return false;
      const have = Date.parse(String(value.value));
      const want = Date.parse(String(spec.value));
      return (
        ({ BEFORE: have < want, AFTER: have > want, ON_OR_BEFORE: have <= want, ON_OR_AFTER: have >= want } as Record<string, boolean>)[operator] ?? true
      );
    }
    case 'dateRange': {
      if (value?.__typename !== 'GraphqlDateRangePropertyValue') return false;
      const start = Date.parse(String(value.start));
      const end = Date.parse(String(value.end));
      const want = Date.parse(String(spec.value));
      return (
        ({
          CONTAINS: start <= want && want <= end,
          DOES_NOT_CONTAIN: !(start <= want && want <= end),
          ENDS_BEFORE: end < want,
          ENDS_ON_OR_AFTER: end >= want,
          STARTS_AFTER: start > want,
          STARTS_ON_OR_BEFORE: start <= want,
        } as Record<string, boolean>)[operator] ?? true
      );
    }
    case 'checkbox':
      return (value?.__typename === 'GraphqlBooleanPropertyValue' && value.value === true) === Boolean(spec.checked);
    case 'options':
      return setTest(
        operator,
        value?.__typename === 'GraphqlSelectOptionPropertyValue' ? asArray(value.optionIds as string[]) : [],
        asArray(spec.options as string[])
      );
    case 'entities':
      return setTest(
        operator,
        value?.__typename === 'GraphqlEntityReferencePropertyValue'
          ? asArray(value.references as { entityId: string }[]).map((ref) => ref.entityId)
          : [],
        asArray(spec.entities as string[])
      );
    default:
      return true;
  }
}

function matchesGroup(
  store: DemoStore,
  rowId: string,
  columns: Map<string, DbColumnRow>,
  group: FilterGroup
): boolean {
  const results = asArray(group.conditions).map((node) => {
    if (isRecord(node.group)) return matchesGroup(store, rowId, columns, node.group as FilterGroup);
    if (isRecord(node.condition)) {
      const condition = node.condition;
      const column = columns.get(String(condition.column));
      if (!column) return true;
      return testCell(valueOf(store, rowId, column.definitionId), isRecord(condition.test) ? condition.test : {});
    }
    return true;
  });
  if (!results.length) return true;
  return group.conjunction === 'OR' ? results.some(Boolean) : results.every(Boolean);
}

function viewRows(
  context: DemoGraphqlContext,
  databaseId: string,
  input: Record<string, unknown>
) {
  const store = context.store;
  const tableId = String(input.tableId);
  const table = DB.tables(store).get(tableId);
  if (!table || table.databaseId !== databaseId) {
    return { items: [], nextCursor: null, version: table?.version ?? 0 };
  }
  const query = isRecord(input.query) ? input.query : {};
  const columns = new Map(tableColumns(store, tableId).map((column) => [column.id, column]));
  let rows = tableRows(store, tableId);
  if (isRecord(query.filter)) {
    rows = rows.filter((row) => matchesGroup(store, row.id, columns, query.filter as FilterGroup));
  }
  const sort = asArray(query.sort as { column: string; direction: string }[]);
  if (sort.length) {
    rows = [...rows].sort((a, b) => {
      for (const key of sort) {
        const column = columns.get(key.column);
        if (!column) continue;
        const left = propertySortValue(store, a.id, column.definitionId);
        const right = propertySortValue(store, b.id, column.definitionId);
        if (left === right) continue;
        if (left === null) return 1;
        if (right === null) return -1;
        const order =
          typeof left === 'number' && typeof right === 'number'
            ? left - right
            : String(left).localeCompare(String(right), 'de');
        if (order !== 0) return key.direction === 'DESCENDING' ? -order : order;
      }
      return 0;
    });
  }
  const offset = Number(input.cursor ?? 0) || 0;
  const limit = Math.min(typeof input.limit === 'number' ? input.limit : 500, 500);
  const next = offset + limit;
  return {
    items: rows.slice(offset, next).map((row) => toRowEntity(store, row)),
    nextCursor: next < rows.length ? String(next) : null,
    version: table.version,
  };
}

registerResolvers(
  {
    GraphqlUser: {
      databaseViewRows: (_source, args, context) =>
        viewRows(context, String(args.databaseId), isRecord(args.input) ? args.input : {}),
    },
  },
  OWNER
);

// --- ops --------------------------------------------------------------------------------

class Refusal extends Error {
  constructor(readonly body: Record<string, unknown>) {
    super(String(body.message ?? 'refused'));
  }
}

type Batch = {
  store: DemoStore;
  db: DatabaseRow;
  viewer: string;
  touched: Map<string, { rows: Map<string, 'insert' | 'update' | 'delete'>; columns: { column: string; kind: string }[] }>;
  schemaChanged: boolean;
  keyBetween?: (before: string | null, after: string | null) => string;
};

function touch(batch: Batch, tableId: string) {
  let entry = batch.touched.get(tableId);
  if (!entry) {
    entry = { rows: new Map(), columns: [] };
    batch.touched.set(tableId, entry);
  }
  return entry;
}

function bumpVersion(batch: Batch, tableId: string): number {
  const table = DB.tables(batch.store).get(tableId);
  if (!table) return 0;
  touch(batch, tableId);
  return table.version + 1;
}

function requireTable(batch: Batch, tableId: string): DbTableRow {
  const table = DB.tables(batch.store).get(tableId);
  if (!table || table.databaseId !== batch.db.id) {
    throw new Refusal({ message: 'Unknown table', taken: null });
  }
  return table;
}

function nextColumnPosition(store: DemoStore, tableId: string, after?: string | null) {
  const columns = tableColumns(store, tableId);
  if (after) {
    const index = columns.findIndex((column) => column.id === after);
    if (index >= 0) {
      const before = columns[index]!.position;
      const following = columns[index + 1]?.position;
      return midKey(before, following ?? null);
    }
  }
  return midKey(columns.at(-1)?.position ?? null, null);
}

/** A fractional key between two hex keys (enough for the demo's edits). */
export function midKey(before: string | null, after: string | null): string {
  const strip = (key: string) => key.replace(/80$/, '');
  const toBytes = (key: string) => (strip(key).match(/../g) ?? []).map((byte) => Number.parseInt(byte, 16));
  const low = before ? toBytes(before) : [];
  const high = after ? toBytes(after) : null;
  const out: number[] = [];
  for (let index = 0; ; index += 1) {
    const lo = low[index] ?? (before ? 0x80 : 0x00);
    const hi = high ? (high[index] ?? 0x80) : 0x100;
    if (hi - lo > 1) {
      out.push(Math.floor((lo + hi) / 2));
      break;
    }
    out.push(lo);
    if (index > 12) break;
  }
  if (!before && !after) return '80';
  return `${out.map((byte) => byte.toString(16).padStart(2, '0')).join('')}80`;
}

const COLUMN_TYPES: Record<string, keyof typeof DATA_TYPES> = {
  text: 'text',
  number: 'number',
  percentage: 'percentage',
  boolean: 'boolean',
  date: 'date',
  date_range: 'date_range',
  link: 'link',
};

function createColumn(batch: Batch, tableId: string, columnId: string, change: Record<string, unknown>) {
  const store = batch.store;
  const definition = isRecord(change.definition) ? change.definition : {};
  const now = new Date().toISOString();
  let definitionId: string;
  let config: Record<string, unknown> | null = null;
  if (definition.source === 'existing') {
    definitionId = String(definition.property);
  } else {
    const kind = isRecord(definition.type) ? definition.type : { type: 'text' };
    const type = String(kind.type);
    const name = String(definition.name ?? 'Spalte');
    if (tableColumns(store, tableId).some((column) => columnName(store, column).toLocaleLowerCase() === name.toLocaleLowerCase())) {
      throw new Refusal({ message: `A column named “${name}” already exists.`, column: columnId });
    }
    let dataType = DATA_TYPES[COLUMN_TYPES[type] ?? 'text'].dataType;
    let multi = false;
    let entity: string | null = null;
    if (type === 'select' || type === 'select_number') {
      dataType = type === 'select' ? 'SELECT_STRING' : 'SELECT_NUMBER';
      multi = Boolean(kind.multi);
    } else if (type === 'tag') {
      dataType = 'TAG';
      multi = true;
    } else if (type === 'entity') {
      dataType = 'ENTITY';
      multi = Boolean(kind.multi);
      entity = String(kind.target ?? 'USER');
    } else if (type === 'relation') {
      dataType = 'ENTITY';
      multi = true;
      entity = 'DATABASE_ROW';
      config = { kind: 'link', database_id: kind.database, table_id: kind.table };
    } else if (type === 'percentage') {
      config = { kind: 'percentage' };
    }
    if (definition.source === 'derived') config = { kind: 'derived', formula: definition.formula };
    definitionId = ids.fresh();
    definitions(store).insert({
      id: definitionId,
      scope: 'DATABASE',
      principalId: batch.db.id,
      displayName: name,
      dataType,
      isMultiSelect: multi,
      specificEntityType: entity,
      isSystem: false,
      isMetadata: false,
      createdAt: now,
      updatedAt: now,
    });
    asArray(definition.options as Record<string, unknown>[]).forEach((option) => {
      addOption(store, definitionId, String(option.label ?? ''), String(option.id ?? ids.fresh()));
    });
  }
  DB.columns(store).insert({
    id: columnId,
    tableId,
    databaseId: batch.db.id,
    definitionId,
    position: nextColumnPosition(store, tableId, change.after as string | null),
    config,
    displayName: null,
    inferType: Boolean(definition.inferType),
  });
  touch(batch, tableId).columns.push({ column: columnId, kind: 'created' });
  batch.schemaChanged = true;
}

function applyColumn(batch: Batch, op: Record<string, unknown>) {
  const store = batch.store;
  const tableId = String(op.table);
  requireTable(batch, tableId);
  const columnId = String(op.column);
  const change = isRecord(op.change) ? op.change : {};
  const kind = String(change.kind);
  if (kind === 'create') {
    createColumn(batch, tableId, columnId, change);
    return { kind: 'created' };
  }
  const column = DB.columns(store).get(columnId);
  if (!column) throw new Refusal({ message: 'Unknown column', column: columnId });
  batch.schemaChanged = true;
  touch(batch, tableId).columns.push({ column: columnId, kind });
  switch (kind) {
    case 'rename': {
      const name = String(change.name ?? '').trim();
      if (!name) throw new Refusal({ message: 'A column needs a name.', column: columnId });
      const definition = definitions(store).get(column.definitionId);
      if (definition?.scope === 'DATABASE') {
        definitions(store).update(definition.id, { displayName: name, updatedAt: new Date().toISOString() });
        DB.columns(store).update(columnId, { displayName: null });
      } else {
        DB.columns(store).update(columnId, { displayName: name });
      }
      return { kind: 'renamed' };
    }
    case 'change_type': {
      const to = isRecord(change.to) ? change.to : {};
      const type = String(to.type);
      const definition = definitions(store).get(column.definitionId);
      const mapped =
        type === 'select' || type === 'select_number'
          ? { dataType: type === 'select' ? 'SELECT_STRING' : 'SELECT_NUMBER', multi: Boolean(to.multi) }
          : type === 'tag'
            ? { dataType: 'TAG', multi: true }
            : type === 'entity'
              ? { dataType: 'ENTITY', multi: Boolean(to.multi) }
              : { dataType: DATA_TYPES[COLUMN_TYPES[type] ?? 'text'].dataType, multi: false };
      if (definition) {
        definitions(store).update(definition.id, {
          dataType: mapped.dataType,
          isMultiSelect: mapped.multi,
          specificEntityType: type === 'entity' ? String(to.target ?? 'USER') : null,
          updatedAt: new Date().toISOString(),
        });
      }
      // Cells that do not fit the new type are converted to text or options.
      for (const row of tableRows(store, tableId)) {
        const value = valueOf(store, row.id, column.definitionId);
        if (!value) continue;
        const text = cellText(value);
        let next: PropertyValue | null = null;
        if (mapped.dataType === 'STRING') next = text ? V.string(text) : null;
        else if (mapped.dataType === 'NUMBER') next = Number.isFinite(Number(text)) && text ? V.number(Number(text)) : null;
        else if (mapped.dataType.startsWith('SELECT') || mapped.dataType === 'TAG') {
          next = text
            ? V.select((optionByLabel(store, column.definitionId, text) ?? addOption(store, column.definitionId, text)).id)
            : value.__typename === 'GraphqlSelectOptionPropertyValue'
              ? value
              : null;
        } else next = value;
        putValue(store, 'DATABASE_ROW', row.id, column.definitionId, next);
        touch(batch, tableId).rows.set(row.id, 'update');
      }
      return { kind: 'type_changed' };
    }
    case 'delete': {
      DB.columns(store).remove(columnId);
      for (const row of tableRows(store, tableId)) {
        removeAssignment(store, row.id, (definitionId) => definitionId === column.definitionId);
      }
      for (const view of tableViews(store, tableId)) {
        const layout = view.layout;
        if (Array.isArray(layout.columns)) {
          DB.views(store).update(view.id, {
            layout: { ...layout, columns: (layout.columns as { column: string }[]).filter((entry) => entry.column !== columnId) },
          });
        }
      }
      return { kind: 'deleted' };
    }
    case 'add_options': {
      const added: string[] = [];
      for (const option of asArray(change.options as Record<string, unknown>[])) {
        const label = String(option.label ?? '');
        if (optionByLabel(store, column.definitionId, label)) continue;
        added.push(addOption(store, column.definitionId, label, String(option.id ?? ids.fresh())).id);
      }
      return { kind: 'options_added', added };
    }
    case 'update_option': {
      const optionId = String(change.option);
      const current = options(store).get(optionId);
      if (current) {
        options(store).update(optionId, {
          value: typeof change.label === 'string' ? { string: change.label } : current.value,
          color: 'color' in change ? ((change.color as string | null) ?? null) : current.color,
          updatedAt: new Date().toISOString(),
        });
      }
      return { kind: 'option_updated' };
    }
    case 'delete_option': {
      const optionId = String(change.option);
      options(store).remove(optionId);
      for (const row of tableRows(store, tableId)) {
        const value = valueOf(store, row.id, column.definitionId);
        if (value?.__typename !== 'GraphqlSelectOptionPropertyValue') continue;
        const rest = asArray(value.optionIds as string[]).filter((id) => id !== optionId);
        putValue(store, 'DATABASE_ROW', row.id, column.definitionId, rest.length ? V.select(...rest) : null);
        touch(batch, tableId).rows.set(row.id, 'update');
      }
      return { kind: 'option_deleted' };
    }
    case 'set_formula':
      DB.columns(store).update(columnId, { config: { kind: 'derived', formula: change.formula } });
      return { kind: 'formula_set' };
    default:
      throw new Refusal({ message: `Unsupported column change ${kind}`, column: columnId });
  }
}

function writeCells(batch: Batch, tableId: string, rowId: string, cells: Record<string, unknown>[]) {
  const store = batch.store;
  for (const cell of cells) {
    const column = DB.columns(store).get(String(cell.column));
    if (!column || column.tableId !== tableId) {
      throw new Refusal({ message: 'Unknown column', column: cell.column, row: rowId });
    }
    putValue(store, 'DATABASE_ROW', rowId, column.definitionId, cellToValue(store, column, (cell.value ?? { type: 'clear' }) as CellValue));
  }
}

function applyRows(batch: Batch, op: Record<string, unknown>) {
  const store = batch.store;
  const tableId = String(op.table);
  requireTable(batch, tableId);
  const change = isRecord(op.change) ? op.change : {};
  const now = new Date().toISOString();
  switch (change.kind) {
    case 'insert': {
      const rows = asArray(change.rows as Record<string, unknown>[][]);
      const given = asArray(change.ids as string[]);
      let last = tableRows(store, tableId).at(-1)?.position ?? null;
      const inserted: string[] = [];
      rows.forEach((cells, index) => {
        const id = given[index] ?? ids.fresh();
        last = midKey(last, null);
        DB.rows(store).insert({
          id,
          tableId,
          databaseId: batch.db.id,
          position: last,
          ownerId: batch.db.ownerId,
          creatorId: batch.viewer,
          createdAt: now,
          updatedAt: now,
        });
        writeCells(batch, tableId, id, asArray(cells));
        touch(batch, tableId).rows.set(id, 'insert');
        inserted.push(id);
      });
      return { kind: 'inserted', rows: inserted };
    }
    case 'update': {
      const changes = isRecord(change.changes) ? change.changes : {};
      const perRow: { row: string; cells: Record<string, unknown>[] }[] =
        changes.kind === 'uniform'
          ? asArray(changes.rows as string[]).map((row) => ({ row, cells: asArray(changes.cells as Record<string, unknown>[]) }))
          : asArray(changes.rows as { row: string; cells: Record<string, unknown>[] }[]);
      for (const entry of perRow) {
        if (!DB.rows(store).get(entry.row)) throw new Refusal({ message: 'Unknown row', row: entry.row });
        writeCells(batch, tableId, entry.row, entry.cells);
        DB.rows(store).update(entry.row, { updatedAt: now });
        const entryTouch = touch(batch, tableId).rows;
        if (entryTouch.get(entry.row) !== 'insert') entryTouch.set(entry.row, 'update');
      }
      return { kind: 'updated', affected: perRow.length };
    }
    case 'delete': {
      const rows = asArray(change.rows as string[]);
      for (const id of rows) {
        DB.rows(store).remove(id);
        removeAssignment(store, id, () => true);
        touch(batch, tableId).rows.set(id, 'delete');
      }
      return { kind: 'deleted', affected: rows.length };
    }
    default:
      throw new Refusal({ message: 'Unsupported rows change' });
  }
}

function layoutOf(requested: Record<string, unknown>, store: DemoStore, tableId: string): Record<string, unknown> {
  const kind = requested.kind;
  const first = tableColumns(store, tableId)[0]?.id ?? '';
  if (kind === 'board') {
    return {
      kind: 'board',
      groupBy: requested.groupBy,
      title: requested.title ?? first,
      lanes: requested.lanes ?? [],
      cardFields: requested.cardFields ?? [],
      hideEmptyLanes: Boolean(requested.hideEmptyLanes),
    };
  }
  if (kind === 'timeline') {
    return {
      kind: 'timeline',
      range: requested.range,
      title: requested.title ?? first,
      groupBy: requested.groupBy ?? null,
      barFields: requested.barFields ?? [],
      colorBy: requested.colorBy ?? null,
    };
  }
  return { kind: 'table', columns: requested.columns ?? [] };
}

function laneOf(store: DemoStore, view: DbViewRow, rowId: string): Record<string, unknown> {
  const column = DB.columns(store).get(String(view.layout.groupBy));
  const value = column ? valueOf(store, rowId, column.definitionId) : null;
  if (value?.__typename === 'GraphqlSelectOptionPropertyValue') {
    const id = asArray(value.optionIds as string[])[0];
    if (id) return { kind: 'option', id };
  }
  if (value?.__typename === 'GraphqlEntityReferencePropertyValue') {
    const id = asArray(value.references as { entityId: string }[])[0]?.entityId;
    if (id) return { kind: 'user', id };
  }
  return { kind: 'none' };
}

function sameLane(a: Record<string, unknown>, b: Record<string, unknown>) {
  return a.kind === b.kind && (a.kind === 'none' || a.id === b.id);
}

function applyView(batch: Batch, op: Record<string, unknown>) {
  const store = batch.store;
  const tableId = String(op.table);
  requireTable(batch, tableId);
  const viewId = String(op.view);
  const change = isRecord(op.change) ? op.change : {};
  const now = new Date().toISOString();
  switch (change.kind) {
    case 'create': {
      const spec = isRecord(change.view) ? change.view : {};
      const view: DbViewRow = {
        id: viewId,
        databaseId: batch.db.id,
        tableId,
        name: String(spec.name ?? 'Ansicht'),
        position: midKey(tableViews(store, tableId).at(-1)?.position ?? null, null),
        query: isRecord(spec.query) ? (spec.query as DbViewRow['query']) : { filter: null, sort: [] },
        layout: layoutOf(isRecord(spec.layout) ? spec.layout : { kind: 'table' }, store, tableId),
        createdAt: now,
        updatedAt: now,
        positions: [],
      };
      DB.views(store).insert(view);
      batch.schemaChanged = true;
      return { kind: 'created', view: restView(view) };
    }
    case 'update': {
      const view = DB.views(store).get(viewId);
      if (!view) throw new Refusal({ message: 'Unknown view' });
      const next = DB.views(store).update(viewId, {
        name: typeof change.name === 'string' ? change.name : view.name,
        query: isRecord(change.query) ? (change.query as DbViewRow['query']) : view.query,
        layout: isRecord(change.layout) ? layoutOf(change.layout, store, tableId) : view.layout,
        updatedAt: now,
      })!;
      batch.schemaChanged = true;
      return { kind: 'updated', view: restView(next) };
    }
    case 'delete':
      DB.views(store).remove(viewId);
      batch.schemaChanged = true;
      return { kind: 'deleted' };
    case 'move_card': {
      const view = DB.views(store).get(viewId);
      if (!view) throw new Refusal({ message: 'Unknown view' });
      const lane = (isRecord(change.lane) ? change.lane : { kind: 'none' }) as DbViewRow['positions'][number]['lane'];
      const row = String(change.row);
      // Moving to another lane writes the grouped cell, as the server does.
      const column = DB.columns(store).get(String(view.layout.groupBy));
      if (column && !sameLane(laneOf(store, view, row), lane)) {
        const value =
          lane.kind === 'option'
            ? V.select(lane.id)
            : lane.kind === 'user'
              ? V.refs('USER', lane.id)
              : null;
        putValue(store, 'DATABASE_ROW', row, column.definitionId, value);
        DB.rows(store).update(row, { updatedAt: now });
        touch(batch, tableId).rows.set(row, 'update');
      }
      const inLane = view.positions.filter((entry) => sameLane(entry.lane, lane) && entry.row !== row);
      const before = change.before ? inLane.find((entry) => entry.row === change.before)?.position ?? null : null;
      const after = change.after ? inLane.find((entry) => entry.row === change.after)?.position ?? null : null;
      let position: string;
      if (before !== null || after !== null) {
        // `before` is the card above, `after` the one below.
        position = midKey(before, after);
      } else {
        position = midKey(inLane.map((entry) => entry.position).sort().at(-1) ?? null, null);
      }
      const positions = [...view.positions.filter((entry) => entry.row !== row), { row, lane, position }];
      DB.views(store).update(viewId, { positions, updatedAt: now });
      return { kind: 'card_moved', positions };
    }
    default:
      throw new Refusal({ message: 'Unsupported view change' });
  }
}

function applyTable(batch: Batch, op: Record<string, unknown>) {
  const store = batch.store;
  const tableId = String(op.table);
  const change = isRecord(op.change) ? op.change : {};
  batch.schemaChanged = true;
  switch (change.kind) {
    case 'create': {
      const name = String(change.name ?? 'Tabelle');
      const last = batch.db.tableIds.map((id) => DB.tables(store).get(id)?.position ?? '80').sort().at(-1) ?? null;
      DB.tables(store).insert({ id: tableId, databaseId: batch.db.id, name, position: midKey(last, null), version: 0 });
      batch.db = DB.databases(store).update(batch.db.id, { tableIds: [...batch.db.tableIds, tableId] })!;
      touch(batch, tableId);
      return { kind: 'created' };
    }
    case 'rename':
      requireTable(batch, tableId);
      DB.tables(store).update(tableId, { name: String(change.name ?? '') });
      touch(batch, tableId);
      return { kind: 'renamed' };
    case 'delete':
      requireTable(batch, tableId);
      for (const row of tableRows(store, tableId)) {
        DB.rows(store).remove(row.id);
        removeAssignment(store, row.id, () => true);
      }
      for (const column of tableColumns(store, tableId)) DB.columns(store).remove(column.id);
      for (const view of tableViews(store, tableId)) DB.views(store).remove(view.id);
      DB.tables(store).remove(tableId);
      batch.db = DB.databases(store).update(batch.db.id, { tableIds: batch.db.tableIds.filter((id) => id !== tableId) })!;
      return { kind: 'deleted' };
    case 'reorder_columns': {
      requireTable(batch, tableId);
      asArray(change.order as string[]).forEach((id, index) => {
        if (DB.columns(store).get(id)) DB.columns(store).update(id, { position: seedPosition(index) });
      });
      touch(batch, tableId);
      return { kind: 'columns_reordered' };
    }
    case 'reorder_views': {
      requireTable(batch, tableId);
      const positions = asArray(change.order as string[]).map((view, index) => {
        DB.views(store).update(view, { position: seedPosition(index) });
        return { view, position: seedPosition(index) };
      });
      touch(batch, tableId);
      return { kind: 'views_reordered', positions };
    }
    default:
      throw new Refusal({ message: 'Unsupported table change' });
  }
}

function journal(store: DemoStore, tableId: string) {
  return DB.journals(store).get(tableId) ?? { id: tableId, changes: [], next: 1 };
}

function commit(batch: Batch) {
  const store = batch.store;
  const changes: { table: string; version: number; change: number }[] = [];
  const versions = new Map<string, number>();
  for (const [tableId, entry] of batch.touched) {
    const table = DB.tables(store).get(tableId);
    if (!table) continue;
    const version = table.version + 1;
    DB.tables(store).update(tableId, { version });
    const log = journal(store, tableId);
    const change = log.next;
    DB.journals(store).upsert({
      id: tableId,
      next: change + 1,
      changes: [
        ...log.changes.slice(-200),
        {
          change,
          version,
          rows: [...entry.rows.entries()].map(([row, kind]) => ({ row, kind })),
          columns: entry.columns,
        },
      ],
    });
    versions.set(tableId, version);
    changes.push({ table: tableId, version, change });
  }
  DB.databases(store).update(batch.db.id, { updatedAt: new Date().toISOString() });
  for (const [tableId, version] of versions) {
    emitGateway({ type: 'database_table_changed', data: { databaseId: batch.db.id, tableId, version } });
  }
  if (batch.schemaChanged) emitGateway({ type: 'database_changed', data: { databaseId: batch.db.id } });
  return { changes, versions };
}

/** Applies `ops` atomically; a refusal rolls nothing back but writes nothing first. */
export function applyOps(store: DemoStore, db: DatabaseRow, viewer: string, ops: Record<string, unknown>[]) {
  // Validate cheaply up front, so a refused batch leaves no partial write.
  const snapshot = JSON.stringify({
    tables: Object.fromEntries(
      Object.entries(store.world.tables).filter(([name]) => name.startsWith('tpd_'))
    ),
  });
  const batch: Batch = { store, db, viewer, touched: new Map(), schemaChanged: false };
  const results: Record<string, unknown>[] = [];
  try {
    for (const op of ops) {
      const kind = String(op.kind);
      if (kind === 'rows') results.push({ kind, table: op.table, change: applyRows(batch, op) });
      else if (kind === 'column') results.push({ kind, table: op.table, column: op.column, change: applyColumn(batch, op) });
      else if (kind === 'view') results.push({ kind, table: op.table, view: op.view, change: applyView(batch, op) });
      else if (kind === 'table') results.push({ kind, table: op.table, change: applyTable(batch, op) });
      else if (kind === 'reorder_tables') {
        const order = asArray(op.order as string[]);
        batch.db = DB.databases(store).update(db.id, { tableIds: order })!;
        order.forEach((id, index) => DB.tables(store).update(id, { position: seedPosition(index) }));
        batch.schemaChanged = true;
        results.push({ kind, tables: [] });
      } else throw new Refusal({ message: `Unsupported op ${kind}` });
    }
  } catch (error) {
    // Restore the tables this batch may have written.
    const saved = JSON.parse(snapshot) as { tables: typeof store.world.tables };
    for (const name of Object.keys(store.world.tables)) {
      if (name.startsWith('tpd_')) store.world.tables[name] = saved.tables[name] ?? {};
    }
    throw error;
  }
  const { changes, versions } = commit(batch);
  return {
    results: results.map((result) => {
      const table = String(result.table ?? '');
      if (result.kind === 'reorder_tables') {
        return { kind: 'reorder_tables', tables: batch.db.tableIds.map((id) => ({ table: id, version: DB.tables(store).get(id)?.version ?? 0 })) };
      }
      return { ...result, tableVersion: versions.get(table) ?? DB.tables(store).get(table)?.version ?? 0 };
    }),
    changes,
  };
}

// --- creation ---------------------------------------------------------------------------

export function createDatabase(store: DemoStore, viewer: string, name: string, firstTable?: string | null) {
  const now = new Date().toISOString();
  const id = ids.fresh();
  const tableId = ids.fresh();
  const db: DatabaseRow = {
    id,
    name: name.trim() || (store.locale === 'de' ? 'Neue Datenbank' : 'New database'),
    ownerId: viewer,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    projectId: null,
    tableIds: [tableId],
    teamAccess: 'edit',
  };
  DB.databases(store).insert(db);
  DB.tables(store).insert({ id: tableId, databaseId: id, name: firstTable || (store.locale === 'de' ? 'Tabelle 1' : 'Table 1'), position: '80', version: 1 });
  const definitionId = ids.fresh();
  definitions(store).insert({
    id: definitionId,
    scope: 'DATABASE',
    principalId: id,
    displayName: 'Name',
    dataType: 'STRING',
    isMultiSelect: false,
    specificEntityType: null,
    isSystem: false,
    isMetadata: false,
    createdAt: now,
    updatedAt: now,
  });
  DB.columns(store).insert({ id: ids.fresh(), tableId, databaseId: id, definitionId, position: '80', config: null, displayName: null, inferType: false });
  recordActivity(store, { actorId: viewer, entityType: 'DATABASE', entityId: id, action: { __typename: 'GraphqlActivityCreated', nothing: true } });
  return db;
}

function duplicateDatabase(store: DemoStore, viewer: string, source: DatabaseRow, name?: string) {
  const now = new Date().toISOString();
  const id = ids.fresh();
  const tableMap = new Map<string, string>();
  const defMap = new Map<string, string>();
  const optionMap = new Map<string, string>();
  const columnMap = new Map<string, string>();
  for (const tableId of source.tableIds) tableMap.set(tableId, ids.fresh());
  DB.databases(store).insert({
    ...source,
    id,
    name: name || (store.locale === 'de' ? `Kopie von ${source.name}` : `Copy of ${source.name}`),
    ownerId: viewer,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    tableIds: source.tableIds.map((tableId) => tableMap.get(tableId)!),
    starter: false,
  });
  for (const [from, to] of tableMap) {
    const table = DB.tables(store).get(from)!;
    DB.tables(store).insert({ ...table, id: to, databaseId: id, version: 1 });
    for (const column of tableColumns(store, from)) {
      const definition = definitions(store).get(column.definitionId);
      let definitionId = column.definitionId;
      if (definition?.scope === 'DATABASE') {
        definitionId = defMap.get(definition.id) ?? ids.fresh();
        defMap.set(definition.id, definitionId);
        definitions(store).upsert({ ...definition, id: definitionId, principalId: id });
        for (const option of optionsOf(store, definition.id)) {
          const optionId = ids.fresh();
          optionMap.set(option.id, optionId);
          options(store).insert({ ...option, id: optionId, propertyDefinitionId: definitionId });
        }
      }
      const columnId = ids.fresh();
      columnMap.set(column.id, columnId);
      DB.columns(store).insert({ ...column, id: columnId, tableId: to, databaseId: id, definitionId });
    }
    for (const row of tableRows(store, from)) {
      const rowId = ids.fresh();
      DB.rows(store).insert({ ...row, id: rowId, tableId: to, databaseId: id, createdAt: now, updatedAt: now });
      const values = propsTable(store).get(row.id)?.values ?? {};
      for (const [definitionId, assignment] of Object.entries(values)) {
        let value = assignment.value;
        if (value?.__typename === 'GraphqlSelectOptionPropertyValue') {
          value = V.select(...asArray(value.optionIds as string[]).map((option) => optionMap.get(option) ?? option));
        }
        putValue(store, 'DATABASE_ROW', rowId, defMap.get(definitionId) ?? definitionId, value);
      }
    }
    for (const view of tableViews(store, from)) {
      const remap = (key: unknown) => (typeof key === 'string' ? columnMap.get(key) ?? key : key);
      const layout = { ...view.layout } as Record<string, unknown>;
      for (const field of ['groupBy', 'title', 'range', 'colorBy']) layout[field] = remap(layout[field]);
      DB.views(store).insert({ ...view, id: ids.fresh(), databaseId: id, tableId: to, layout, positions: [], createdAt: now, updatedAt: now });
    }
  }
  return DB.databases(store).get(id)!;
}

// --- routes --------------------------------------------------------------------------

function findDb(ctx: DemoCtx): DatabaseRow | undefined {
  return DB.databases(ctx.store).get(ctx.params.id ?? '');
}

function share(db: DatabaseRow) {
  return {
    id: db.id,
    owner: db.ownerId,
    is_public: false,
    public_access_level: null,
    team_share_permissions: [
      {
        team_id: ids.uuid(`team:${DEMO_TEAM.key}`),
        access_level: db.teamAccess,
      },
    ],
    channel_share_permissions: [],
  };
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/databases', (ctx) => {
      const viewer = viewerId(ctx);
      return DB.databases(ctx.store)
        .list((db) => !db.trashedAt)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((db) => listedDatabase(ctx.store, db, viewer));
    });

    r.post('/databases/starter', (ctx) => {
      const starter = DB.databases(ctx.store).list((db) => Boolean(db.starter))[0];
      return {
        created: false,
        databaseId: starter?.id ?? null,
        tableId: null,
        viewId: null,
      };
    });

    r.post('/databases', async (ctx) => {
      const body = (await ctx.json<{ name?: string; firstTable?: string | null }>()) ?? {};
      const db = createDatabase(ctx.store, viewerId(ctx), body.name ?? '', body.firstTable);
      return restDatabase(db);
    });

    r.get('/databases/:id', (ctx) => {
      const db = findDb(ctx);
      if (!db) return status(404, { message: 'Database not found' });
      return databaseDetail(ctx.store, db, viewerId(ctx));
    });

    r.post('/databases/:id/duplicate', async (ctx) => {
      const db = findDb(ctx);
      if (!db) return status(404, { message: 'Database not found' });
      const body = (await ctx.json<{ name?: string }>()) ?? {};
      return restDatabase(duplicateDatabase(ctx.store, viewerId(ctx), db, body.name));
    });

    r.post('/databases/:id/ops', async (ctx) => {
      const db = findDb(ctx);
      if (!db) return status(404, { message: 'Database not found' });
      const body = (await ctx.json<{ ops?: Record<string, unknown>[]; baseVersions?: Record<string, number> }>()) ?? {};
      for (const [tableId, version] of Object.entries(body.baseVersions ?? {})) {
        const table = DB.tables(ctx.store).get(tableId);
        if (table && version > table.version) {
          return status(409, { message: 'The table moved on; reload and try again.', code: 'CONFLICT' });
        }
      }
      try {
        return applyOps(ctx.store, db, viewerId(ctx), asArray(body.ops));
      } catch (error) {
        if (error instanceof Refusal) {
          return status(400, { op: 0, ...error.body, message: error.message });
        }
        throw error;
      }
    });

    r.post('/databases/:id/changes/:change/undo', () =>
      status(400, { message: 'Diese Änderung kann nicht mehr rückgängig gemacht werden.' })
    );

    r.get('/databases/:id/tables/:tableId/changes', (ctx) => {
      const table = DB.tables(ctx.store).get(ctx.params.tableId ?? '');
      if (!table) return status(404, { message: 'Table not found' });
      const since = Number(ctx.query.get('since') ?? 0);
      const log = journal(ctx.store, table.id);
      const relevant = log.changes.filter((change) => change.version > since);
      const complete = relevant.length > 0 ? relevant[0]!.version === since + 1 : since === table.version;
      const rows = new Map<string, string>();
      const columns: { column: string; kind: string }[] = [];
      for (const change of relevant) {
        for (const entry of change.rows) {
          const previous = rows.get(entry.row);
          if (previous === 'insert' && entry.kind === 'delete') rows.delete(entry.row);
          else if (previous === 'insert') continue;
          else rows.set(entry.row, entry.kind);
        }
        columns.push(...change.columns);
      }
      return {
        columns: columns.map((entry) => ({ column: entry.column, kind: entry.kind === 'deleted' || entry.kind === 'delete' ? 'deleted' : entry.kind === 'created' ? 'created' : 'changed' })),
        complete,
        rows: [...rows.entries()].map(([row, kind]) => ({ row, kind })),
        truncated: false,
        version: table.version,
      };
    });

    r.get('/databases/:id/views/:viewId/positions', (ctx) => {
      const view = DB.views(ctx.store).get(ctx.params.viewId ?? '');
      return { positions: view?.positions ?? [] };
    });

    r.get('/databases/:id/permissions', (ctx) => {
      const db = findDb(ctx);
      return db ? share(db) : status(404, { message: 'Database not found' });
    });

    r.patch('/databases/:id/permissions', async (ctx) => {
      const db = findDb(ctx);
      if (!db) return status(404, { message: 'Database not found' });
      const body = (await ctx.json<Record<string, unknown>>()) ?? {};
      const team = asArray(body.team_share_permissions as Record<string, unknown>[])[0];
      const level = team?.access_level;
      const next = DB.databases(ctx.store).update(db.id, {
        teamAccess: level === 'view' || level === 'comment' || level === 'edit' ? level : db.teamAccess,
      })!;
      return share(next);
    });

    r.put('/databases/:id/appearance', async (ctx) => {
      const db = findDb(ctx);
      if (db) DB.databases(ctx.store).update(db.id, { appearance: (await ctx.json()) ?? null, updatedAt: new Date().toISOString() });
      emitGateway({ type: 'database_changed', data: { databaseId: ctx.params.id } });
      return {};
    });

    r.put('/databases/:id/awareness', () => noContent());

    r.get('/databases/:id/webhooks', (ctx) => ({
      webhooks: ctx.store
        .table<{ id: string; databaseId: string; name: string; url: string; createdAt: string; token: string }>('tpd_database_webhooks')
        .list((hook) => hook.databaseId === ctx.params.id)
        .map((hook) => ({ id: hook.id, name: hook.name, created_at: hook.createdAt, url_hint: hook.token.slice(0, 6) })),
    }));

    r.post('/databases/:id/webhooks', async (ctx) => {
      const body = (await ctx.json<{ name?: string }>()) ?? {};
      const token = ids.fresh().replace(/-/g, '');
      const hook = {
        id: ids.fresh(),
        databaseId: ctx.params.id ?? '',
        name: body.name ?? 'Webhook',
        url: `https://demo.invalid/dss/databases/webhooks/${token}`,
        createdAt: new Date().toISOString(),
        token,
      };
      ctx.store.table<typeof hook>('tpd_database_webhooks').insert(hook);
      return { id: hook.id, name: hook.name, created_at: hook.createdAt, token, url: hook.url };
    });

    r.delete('/databases/:id/webhooks/:webhookId', (ctx) => {
      ctx.store.table('tpd_database_webhooks').remove(ctx.params.webhookId ?? '');
      return noContent();
    });

    r.get('/databases/:id/tables/:tableId/columns/:columnId/casts', () => ({ casts: [] }));
    r.post('/databases/:id/tables/:tableId/columns/:columnId/conversion', () => ({ cells: [], misfits: [] }));
    r.post('/databases/:id/tables/:tableId/columns/:columnId/infer-type', () => ({ type: { type: 'text' } }));

    r.post('/databases/:id/import', async (ctx) => {
      const db = findDb(ctx);
      if (!db) return status(404, { message: 'Database not found' });
      const body = (await ctx.json<Record<string, unknown>>()) ?? {};
      const tableId = ids.fresh();
      const columns = asArray(body.columns as Record<string, unknown>[]);
      const rows = asArray(body.rows as unknown[][]);
      const columnIds = columns.map(() => ids.fresh());
      const ops: Record<string, unknown>[] = [
        { kind: 'table', table: tableId, change: { kind: 'create', name: String(body.name ?? 'Import') } },
        ...columns.map((column, index) => ({
          kind: 'column',
          table: tableId,
          column: columnIds[index],
          change: { kind: 'create', definition: { source: 'new', name: String(column.name ?? `Spalte ${index + 1}`), type: { type: 'text' } } },
        })),
        {
          kind: 'rows',
          table: tableId,
          change: {
            kind: 'insert',
            rows: rows.map((row) => row.map((cell, index) => ({ column: columnIds[index], value: { type: 'text', value: String(cell ?? '') } }))),
          },
        },
      ];
      applyOps(ctx.store, db, viewerId(ctx), ops);
      return restTable(DB.tables(ctx.store).get(tableId)!);
    });
  },
  OWNER
);

// AI questions about a database: canned SQL the local engine runs.
defineSharedRoutes('cognition', (r) => {
  // What a table can be synced from. The offline demo has no Granola or
  // Notion connection, so both are offered as not connected.
  r.get('/databases/syncs/sources', () => ({
    granola: { connected: false },
    notion: { connected: false, dataSources: [] },
  }));

  r.post('/database-query', async (ctx) => {
    const body = (await ctx.json<Record<string, unknown>>()) ?? {};
    const question = String(body.question ?? body.prompt ?? '').toLocaleLowerCase();
    const databaseId = typeof body.databaseId === 'string' ? body.databaseId : typeof body.database_id === 'string' ? body.database_id : null;
    const db = databaseId ? DB.databases(ctx.store).get(databaseId) : DB.databases(ctx.store).list()[0];
    const table = db ? DB.tables(ctx.store).get(db.tableIds[0] ?? '') : undefined;
    if (!db || !table) {
      return { answerable: false, sql: null, title: '', explanation: ctx.locale === 'de' ? 'Dazu finde ich keine passende Tabelle.' : 'I could not find a matching table.', displayMode: 'table', chart: null, databaseId };
    }
    const columns = tableColumns(ctx.store, table.id);
    const groupColumn = columns.find((column) => definitions(ctx.store).get(column.definitionId)?.dataType === 'SELECT_STRING');
    const from = `${quote(db.name)}.${quote(table.name)}`;
    const wantsCount = /wie viele|anzahl|count|how many|pro|per|nach|by/.test(question) && groupColumn;
    const sql = wantsCount
      ? `SELECT ${quote(columnName(ctx.store, groupColumn))}, COUNT(*) AS ${quote(ctx.locale === 'de' ? 'Anzahl' : 'Count')} FROM ${from} GROUP BY 1 ORDER BY 2 DESC`
      : `SELECT * FROM ${from} LIMIT 50`;
    return {
      answerable: true,
      sql,
      title: wantsCount
        ? ctx.locale === 'de' ? `${table.name} nach ${columnName(ctx.store, groupColumn)}` : `${table.name} by ${columnName(ctx.store, groupColumn)}`
        : table.name,
      explanation: wantsCount
        ? ctx.locale === 'de' ? 'Ich habe die Einträge gruppiert und gezählt.' : 'I grouped and counted the records.'
        : ctx.locale === 'de' ? 'Hier sind die Einträge der Tabelle.' : 'Here are the table’s records.',
      displayMode: wantsCount ? 'chart' : 'table',
      chart: wantsCount ? { kind: 'bar', x: 0, y: 1 } : null,
      databaseId: db.id,
    };
  });
}, OWNER);

export { cellToValue, databaseDetail, listedDatabase, restDatabase };
