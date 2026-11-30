/**
 * CRM pipelines on `/dss/crm/pipelines/…`. A pipeline is a database table
 * whose rows name companies or contacts; its table, columns, views, rows
 * and card positions live in the shared database engine (the tasks domain),
 * which applies the board's ops. This module keeps the pipeline itself
 * (name, record type, sharing, money columns, stage requirements) and its
 * seeded deals, and answers `pipelineEntries` on the records.
 */
import { registerResolvers } from '../../../graphql/resolvers';
import { status } from '../../../runtime/reply';
import { type DemoCtx, defineRoutes } from '../../../runtime/router';
import { ids } from '../../../store/ids';
import { registerLoadHook } from '../../../store/hooks';
import type { DemoStore } from '../../../store/store';
import { DEMO_PEOPLE } from '../../../seed/world';
import {
  applyOps,
  createDatabase,
  databaseDetail,
} from '../../tasks-projects-databases/databases';
import {
  type DatabaseRow,
  DB,
  seedPosition,
  tableColumns,
  tableRows,
} from '../../tasks-projects-databases/databases-model';
import {
  definitions,
  options,
  optionsOf,
  propertySortValue,
  putValue,
  referenceIds,
  taggedValue,
  V,
  valueOf,
} from '../../tasks-projects-databases/properties';
import { viewerOf } from '../shared/people';
import { addDays, isoDate, todayIn } from '../shared/time';
import { CRM_TEAM_ID } from './model';
import { setPipelineEntriesSource } from './pipeline-entries';
import { PIPELINE_SEEDS, type PipelineSeed } from './pipeline-seeds';

export const PIPELINES_TABLE = 'crm_pipelines';

export type PipelineRow = {
  id: string;
  key: string;
  name: string;
  recordType: 'company' | 'contact' | null;
  sharing: 'team' | 'private';
  teamId: string;
  userId: string;
  databaseId: string;
  tableId: string;
  primaryColumnId: string;
  commercialFields: { outcome?: string | null; money?: { amount: string; currency: string }[] };
  stageRequirements: { stageColumnId: string; stageId: string; requiredColumnIds: string[] }[];
  teamAccess: 'view' | 'edit';
  createdAt: string;
  trashedAt: string | null;
};

export function pipelinesTable(store: DemoStore) {
  return store.table<PipelineRow>(PIPELINES_TABLE);
}

/** The pipeline as the database engine's database (never listed as one). */
function asDatabase(store: DemoStore, pipeline: PipelineRow): DatabaseRow {
  return {
    id: pipeline.databaseId,
    name: pipeline.name,
    ownerId: pipeline.userId,
    createdAt: pipeline.createdAt,
    updatedAt: pipeline.createdAt,
    trashedAt: pipeline.trashedAt,
    projectId: null,
    tableIds: DB.tables(store).get(pipeline.tableId) ? [pipeline.tableId] : [],
    teamAccess: pipeline.teamAccess === 'view' ? 'view' : 'edit',
  };
}

function grantOf(pipeline: PipelineRow, viewerId: string): 'owner' | 'edit' | 'view' {
  if (pipeline.userId === viewerId) return 'owner';
  return pipeline.teamAccess;
}

function toPipeline(pipeline: PipelineRow, viewerId: string) {
  return {
    id: pipeline.id,
    name: pipeline.name,
    teamId: pipeline.teamId,
    userId: pipeline.userId,
    recordType: pipeline.recordType,
    databaseId: pipeline.databaseId,
    tableId: pipeline.tableId,
    primaryColumnId: pipeline.primaryColumnId,
    commercialFields: pipeline.commercialFields,
    sharing: pipeline.sharing,
    trashedAt: pipeline.trashedAt,
    createdAt: pipeline.createdAt,
    grant: grantOf(pipeline, viewerId),
  };
}

function visiblePipelines(store: DemoStore, viewerId: string): PipelineRow[] {
  return pipelinesTable(store)
    .list(
      (pipeline) =>
        !pipeline.trashedAt &&
        (pipeline.sharing === 'team' || pipeline.userId === viewerId)
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// --- rows on the wire ------------------------------------------------------------

function storageRows(store: DemoStore, pipeline: PipelineRow, rowIds?: string[]) {
  const columns = tableColumns(store, pipeline.tableId);
  const rows = tableRows(store, pipeline.tableId).filter(
    (row) => !rowIds || rowIds.includes(row.id)
  );
  const version = DB.tables(store).get(pipeline.tableId)?.version ?? 0;
  return {
    version,
    rows: rows.map((row) => ({
      rowId: row.id,
      cells: Object.fromEntries(
        columns.flatMap((column) => {
          const value = taggedValue(valueOf(store, row.id, column.definitionId));
          return value ? [[column.id, value]] : [];
        })
      ),
    })),
    next: null,
  };
}

type SortKey = { column: string; direction?: string };

function sortedRows(
  store: DemoStore,
  pipeline: PipelineRow,
  sort: readonly SortKey[]
): ReturnType<typeof storageRows> {
  const all = storageRows(store, pipeline);
  if (!sort.length) return all;
  const columns = new Map(
    tableColumns(store, pipeline.tableId).map((column) => [column.id, column])
  );
  const rows = [...all.rows].sort((a, b) => {
    for (const key of sort) {
      const column = columns.get(key.column);
      if (!column) continue;
      const left = propertySortValue(store, a.rowId, column.definitionId);
      const right = propertySortValue(store, b.rowId, column.definitionId);
      if (left === right) continue;
      if (left === null) return 1;
      if (right === null) return -1;
      const order =
        typeof left === 'number' && typeof right === 'number'
          ? left - right
          : String(left).localeCompare(String(right), 'de');
      if (order) return /desc/i.test(key.direction ?? '') ? -order : order;
    }
    return 0;
  });
  return { ...all, rows };
}

// --- creation -------------------------------------------------------------------

function newPipeline(
  store: DemoStore,
  input: { name: string; recordType: 'company' | 'contact' | null; sharing: 'team' | 'private' },
  viewerId: string
): PipelineRow {
  const created = createDatabase(store, viewerId, input.name, store.locale === 'de' ? 'Deals' : 'Deals');
  // The engine lists what it creates; this pipeline's database stays out of Databases.
  const db = DB.databases(store).get(created.id) ?? (created as unknown as DatabaseRow);
  const tableId = db.tableIds[0]!;
  DB.databases(store).remove(db.id);
  const now = new Date().toISOString();
  let primaryColumnId = tableColumns(store, tableId)[0]?.id ?? '';
  if (input.recordType) {
    // The first column names the record instead of free text.
    const column = tableColumns(store, tableId)[0];
    if (column) {
      definitions(store).update(column.definitionId, {
        displayName:
          input.recordType === 'company'
            ? store.locale === 'de' ? 'Unternehmen' : 'Company'
            : store.locale === 'de' ? 'Kontakt' : 'Contact',
        dataType: 'ENTITY',
        specificEntityType: input.recordType === 'company' ? 'COMPANY' : 'CONTACT',
      });
      primaryColumnId = column.id;
    }
  }
  const row: PipelineRow = {
    id: ids.fresh(),
    key: ids.fresh(),
    name: input.name,
    recordType: input.recordType,
    sharing: input.sharing,
    teamId: CRM_TEAM_ID,
    userId: viewerId,
    databaseId: db.id,
    tableId,
    primaryColumnId,
    commercialFields: {},
    stageRequirements: [],
    teamAccess: 'edit',
    createdAt: now,
    trashedAt: null,
  };
  pipelinesTable(store).insert(row);
  return row;
}

// --- seeding (into the shared database tables, on load) ---------------------------

function seedPipeline(store: DemoStore, seed: PipelineSeed): void {
  const key = (part: string) => ids.uuid(`crm-pipeline:${seed.key}:${part}`);
  const pipelineId = key('pipeline');
  const databaseId = key('database');
  const tableId = key('table');
  const now = store.world.seededAt;
  const owner = DEMO_PEOPLE.find((person) => person.key === seed.owner)!.userId;
  const today = todayIn(new Date());
  const de = store.locale === 'de';
  const text = (value: { de: string; en: string }) => (de ? value.de : value.en);

  DB.tables(store).upsert({ id: tableId, databaseId, name: text(seed.tableName), position: seedPosition(0), version: 1 });
  const columnIds: Record<string, string> = {};
  const definitionIds: Record<string, string> = {};
  seed.columns.forEach((column, index) => {
    const columnId = key(`column:${column.key}`);
    const definitionId = key(`definition:${column.key}`);
    columnIds[column.key] = columnId;
    definitionIds[column.key] = definitionId;
    definitions(store).upsert({
      id: definitionId,
      scope: 'DATABASE',
      principalId: databaseId,
      displayName: text(column.name),
      dataType: column.dataType,
      isMultiSelect: false,
      specificEntityType: column.entity ?? null,
      isSystem: false,
      isMetadata: false,
      createdAt: now,
      updatedAt: now,
    });
    column.options?.forEach((option, displayOrder) => {
      options(store).upsert({
        id: key(`option:${column.key}:${option.key}`),
        propertyDefinitionId: definitionId,
        displayOrder,
        value: { string: typeof option.label === 'string' ? option.label : text(option.label) },
        color: option.color ?? null,
        createdAt: now,
        updatedAt: now,
      });
    });
    DB.columns(store).upsert({
      id: columnId,
      tableId,
      databaseId,
      definitionId,
      position: seedPosition(index),
      config: column.percentage ? { kind: 'percentage' } : null,
      displayName: null,
      inferType: false,
    });
  });

  seed.rows.forEach((cells, index) => {
    const rowId = key(`row:${index}`);
    DB.rows(store).upsert({
      id: rowId,
      tableId,
      databaseId,
      position: seedPosition(index),
      ownerId: owner,
      creatorId: owner,
      createdAt: now,
      updatedAt: now,
    });
    for (const column of seed.columns) {
      const cell = cells[column.key];
      if (cell === undefined || cell === null) continue;
      const definitionId = definitionIds[column.key]!;
      let value;
      if (column.dataType === 'ENTITY') {
        const entityType = column.entity ?? 'USER';
        const entityId =
          entityType === 'USER'
            ? DEMO_PEOPLE.find((person) => person.key === cell)?.userId ?? String(cell)
            : entityType === 'COMPANY'
              ? ids.uuid(`company:${cell}`)
              : ids.uuid(`crm-contact:${cell}`);
        value = V.refs(entityType, entityId);
      } else if (column.dataType === 'SELECT_STRING') {
        value = V.select(key(`option:${column.key}:${cell}`));
      } else if (column.dataType === 'NUMBER') {
        value = V.number(Number(cell));
      } else if (column.dataType === 'DATE') {
        value = V.date(isoDate(addDays(today, Number(cell))));
      } else {
        value = V.string(typeof cell === 'object' ? text(cell) : String(cell));
      }
      putValue(store, 'DATABASE_ROW', rowId, definitionId, value);
    }
  });

  seed.views.forEach((view, index) => {
    const viewId = key(`view:${view.key}`);
    const layout =
      view.kind === 'board'
        ? {
            kind: 'board',
            groupBy: columnIds[view.groupBy!],
            title: columnIds[seed.columns[0]!.key],
            lanes: (seed.columns.find((column) => column.key === view.groupBy)?.options ?? []).map(
              (option) => ({ key: { kind: 'option', id: key(`option:${view.groupBy}:${option.key}`) } })
            ),
            cardFields: (view.cardFields ?? []).map((field) => columnIds[field]),
            hideEmptyLanes: false,
          }
        : {
            kind: 'table',
            columns: (view.columns ?? seed.columns.map((column) => column.key)).map((field) => ({
              column: columnIds[field],
              width: null,
            })),
          };
    DB.views(store).upsert({
      id: viewId,
      databaseId,
      tableId,
      name: text(view.name),
      position: seedPosition(index),
      query: {
        filter: null,
        sort: (view.sort ?? []).map((entry) => ({
          column: columnIds[entry.column]!,
          direction: entry.direction,
        })),
      },
      layout,
      createdAt: now,
      updatedAt: now,
      positions: [],
    });
  });

  const money = seed.money
    ? [{ amount: columnIds[seed.money.amount]!, currency: columnIds[seed.money.currency]! }]
    : undefined;
  pipelinesTable(store).upsert({
    id: pipelineId,
    key: seed.key,
    name: text(seed.name),
    recordType: seed.recordType,
    sharing: seed.sharing,
    teamId: CRM_TEAM_ID,
    userId: owner,
    databaseId,
    tableId,
    primaryColumnId: columnIds[seed.columns[0]!.key]!,
    commercialFields: money ? { money, outcome: null } : {},
    stageRequirements: (seed.requirements ?? []).map((requirement) => ({
      stageColumnId: columnIds[requirement.stageColumn]!,
      stageId: key(`option:${requirement.stageColumn}:${requirement.stage}`),
      requiredColumnIds: requirement.required.map((field) => columnIds[field]!),
    })),
    teamAccess: 'edit',
    createdAt: now,
    trashedAt: null,
  });
}

registerLoadHook((store) => {
  try {
    for (const seed of PIPELINE_SEEDS) {
      const tableId = ids.uuid(`crm-pipeline:${seed.key}:table`);
      const pipelineId = ids.uuid(`crm-pipeline:${seed.key}:pipeline`);
      if (DB.tables(store).get(tableId) && pipelinesTable(store).get(pipelineId)) continue;
      if (store.kv.get<boolean>(`crm:pipeline-removed:${seed.key}`)) continue;
      seedPipeline(store, seed);
    }
  } catch (error) {
    console.error('[demo] CRM pipelines could not be prepared', error);
  }
});

// --- pipeline entries on records ---------------------------------------------------

function graphqlOption(option: ReturnType<typeof optionsOf>[number]) {
  return {
    __typename: 'GraphqlPropertyOption',
    id: option.id,
    color: option.color,
    value: { __typename: 'GraphqlStringPropertyOptionValue', value: option.value.string ?? '' },
  };
}

setPipelineEntriesSource((store, recordId, recordType) => {
  const viewer = viewerOf(store);
  if (!viewer) return [];
  return visiblePipelines(store, viewer.userId)
    .filter((pipeline) => pipeline.recordType === recordType)
    .flatMap((pipeline) => {
      const columns = tableColumns(store, pipeline.tableId);
      const primary = columns.find((column) => column.id === pipeline.primaryColumnId);
      if (!primary) return [];
      return tableRows(store, pipeline.tableId)
        .filter((row) =>
          referenceIds(valueOf(store, row.id, primary.definitionId)).includes(recordId)
        )
        .map((row) => ({
          __typename: 'GraphqlCrmPipelineEntry',
          id: row.id,
          pipeline: {
            __typename: 'GraphqlCrmPipeline',
            id: pipeline.id,
            name: pipeline.name,
            recordType: pipeline.recordType === 'company' ? 'COMPANY' : 'CONTACT',
            sharing: pipeline.sharing === 'team' ? 'TEAM' : 'PRIVATE',
            tableId: pipeline.tableId,
            canEdit: grantOf(pipeline, viewer.userId) !== 'view',
          },
          cells: columns
            .filter((column) => column.id !== pipeline.primaryColumnId)
            .map((column) => {
              const definition = definitions(store).get(column.definitionId);
              const money = pipeline.commercialFields.money?.find(
                (pair) => pair.amount === column.id
              );
              return {
                __typename: 'GraphqlCrmPipelineCell',
                column: {
                  __typename: 'GraphqlCrmPipelineColumn',
                  id: column.id,
                  name: column.displayName ?? definition?.displayName ?? '',
                  dataType: definition?.dataType ?? 'STRING',
                  isMultiSelect: definition?.isMultiSelect ?? false,
                  specificEntityType: definition?.specificEntityType ?? null,
                  writable: true,
                  currencyColumnId: money?.currency ?? null,
                  systemDefault: null,
                  propertyDefinitionId: column.definitionId,
                  options: optionsOf(store, column.definitionId).map(graphqlOption),
                },
                value: valueOf(store, row.id, column.definitionId),
              };
            }),
        }));
    });
});

// --- routes -------------------------------------------------------------------------

function pipelineOf(ctx: DemoCtx): PipelineRow | undefined {
  const pipeline = pipelinesTable(ctx.store).get(ctx.params.id ?? '');
  return pipeline && !pipeline.trashedAt ? pipeline : undefined;
}

function viewerIdOf(ctx: DemoCtx): string {
  return ctx.store.session.userId ?? '';
}

function notFound() {
  return status(404, { message: 'Pipeline not found' });
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/crm/pipelines', (ctx) =>
      visiblePipelines(ctx.store, viewerIdOf(ctx)).map((pipeline) =>
        toPipeline(pipeline, viewerIdOf(ctx))
      )
    );

    r.post('/crm/pipelines', async (ctx) => {
      const body = await ctx.json<{
        name?: string;
        recordType?: 'company' | 'contact' | null;
        sharing?: 'team' | 'private';
      }>();
      const name = body?.name?.trim();
      if (!name) return status(400, { message: 'A pipeline needs a name.' });
      const pipeline = newPipeline(
        ctx.store,
        {
          name,
          recordType: body?.recordType ?? null,
          sharing: body?.sharing === 'private' ? 'private' : 'team',
        },
        viewerIdOf(ctx)
      );
      return toPipeline(pipeline, viewerIdOf(ctx));
    });

    r.get('/crm/pipelines/:id', (ctx) => {
      const pipeline = pipelineOf(ctx);
      return pipeline ? toPipeline(pipeline, viewerIdOf(ctx)) : notFound();
    });

    r.get('/crm/pipelines/:id/table', (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      const detail = databaseDetail(ctx.store, asDatabase(ctx.store, pipeline), viewerIdOf(ctx));
      const table = detail.tables[0];
      return table ?? notFound();
    });

    r.get('/crm/pipelines/:id/views/:viewId/positions', (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      return DB.views(ctx.store).get(ctx.params.viewId ?? '')?.positions ?? [];
    });

    r.get('/crm/pipelines/:id/rows', (ctx) => {
      const pipeline = pipelineOf(ctx);
      return pipeline ? storageRows(ctx.store, pipeline) : notFound();
    });

    r.post('/crm/pipelines/:id/rows', async (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      const body = await ctx.json<{
        rowIds?: string[] | null;
        query?: { sort?: SortKey[] } | null;
      }>();
      if (body?.rowIds?.length) return storageRows(ctx.store, pipeline, body.rowIds);
      return sortedRows(ctx.store, pipeline, body?.query?.sort ?? []);
    });

    r.post('/crm/pipelines/:id/ops', async (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      if (grantOf(pipeline, viewerIdOf(ctx)) === 'view') {
        return status(403, { message: 'You can only view this pipeline.' });
      }
      const body = await ctx.json<{ ops?: Record<string, unknown>[] }>();
      try {
        return applyOps(
          ctx.store,
          asDatabase(ctx.store, pipeline),
          viewerIdOf(ctx),
          body?.ops ?? []
        );
      } catch (error) {
        const refusal = (error as { body?: Record<string, unknown> }).body;
        if (refusal) return status(400, { op: 0, ...refusal });
        throw error;
      }
    });

    r.put('/crm/pipelines/:id/name', async (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      const body = await ctx.json<{ name?: string }>();
      if (!body?.name?.trim()) return status(400, { message: 'A pipeline needs a name.' });
      pipelinesTable(ctx.store).update(pipeline.id, { name: body.name.trim() });
      return undefined;
    });

    r.put('/crm/pipelines/:id/sharing', async (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      const body = await ctx.json<{ sharing?: 'team' | 'private' }>();
      pipelinesTable(ctx.store).update(pipeline.id, {
        sharing: body?.sharing === 'private' ? 'private' : 'team',
      });
      return undefined;
    });

    r.get('/crm/pipelines/:id/permissions', (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      return {
        id: pipeline.id,
        owner: pipeline.userId,
        teamShareAccessLevel: pipeline.sharing === 'team' ? pipeline.teamAccess : null,
        channelSharePermissions: [],
        linkShare: null,
        linkShareAccessLevel: null,
      };
    });

    r.patch('/crm/pipelines/:id/permissions', async (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      const body = await ctx.json<{ teamShareAccessLevel?: string | null }>();
      if (body?.teamShareAccessLevel !== undefined) {
        pipelinesTable(ctx.store).update(pipeline.id, {
          sharing: body.teamShareAccessLevel ? 'team' : 'private',
          teamAccess: body.teamShareAccessLevel === 'view' ? 'view' : 'edit',
        });
      }
      const next = pipelinesTable(ctx.store).get(pipeline.id)!;
      return {
        id: next.id,
        owner: next.userId,
        teamShareAccessLevel: next.sharing === 'team' ? next.teamAccess : null,
        channelSharePermissions: [],
        linkShare: null,
        linkShareAccessLevel: null,
      };
    });

    r.put('/crm/pipelines/:id/trash', (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      pipelinesTable(ctx.store).update(pipeline.id, { trashedAt: ctx.now().toISOString() });
      ctx.store.kv.set(`crm:pipeline-removed:${pipeline.key}`, true);
      return undefined;
    });

    r.get('/crm/pipelines/:id/stage-requirements', (ctx) => {
      const pipeline = pipelineOf(ctx);
      return pipeline ? pipeline.stageRequirements : notFound();
    });

    r.put('/crm/pipelines/:id/stage-requirements', async (ctx) => {
      const pipeline = pipelineOf(ctx);
      if (!pipeline) return notFound();
      const rule = await ctx.json<PipelineRow['stageRequirements'][number]>();
      if (!rule?.stageId) return status(400, { message: 'Choose a stage.' });
      const rest = pipeline.stageRequirements.filter(
        (entry) => entry.stageId !== rule.stageId
      );
      pipelinesTable(ctx.store).update(pipeline.id, {
        stageRequirements: rule.requiredColumnIds.length ? [...rest, rule] : rest,
      });
      return undefined;
    });
  },
  'calendar-contacts-crm'
);

registerResolvers(
  {
    Mutation: {
      insertCrmPipelineRows: (_source, args, context) => {
        const input = args.input as {
          pipelineId: string;
          tableId: string;
          rows: { cells: { columnId: string; value: unknown }[] }[];
        };
        const pipeline = pipelinesTable(context.store).get(input.pipelineId);
        if (!pipeline) return { rowIds: [], rows: [] };
        const rowIds = input.rows.map(() => ids.fresh());
        applyOps(context.store, asDatabase(context.store, pipeline), context.viewerId, [
          {
            kind: 'rows',
            table: pipeline.tableId,
            change: {
              kind: 'insert',
              ids: rowIds,
              rows: input.rows.map((row) =>
                row.cells.map((cell) => ({ column: cell.columnId, value: cell.value }))
              ),
            },
          },
        ]);
        return {
          rowIds,
          rows: rowIds.map((rowId) => ({
            __typename: 'GraphqlCrmPipelineRow',
            id: rowId,
            pipelineId: pipeline.id,
            cells: tableColumns(context.store, pipeline.tableId).flatMap((column) => {
              const value = valueOf(context.store, rowId, column.definitionId);
              return value ? [{ columnId: column.id, value }] : [];
            }),
          })),
        };
      },
    },
  },
  'calendar-contacts-crm'
);
