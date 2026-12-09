/**
 * The database adapter against a real demo store and the app's own
 * `applyOps`: the table starts with its one column, columns and rows land in
 * order, two agents interleave without trampling each other, a cell of a row
 * nobody made yet is skipped, a second run starts clean, and the open grid is
 * told through the gateway.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DB,
  tableColumns,
  tableRows,
} from '../../../../handlers/tasks-projects-databases/databases-model';
import {
  optionLabel,
  type PropertyValue,
  valueOf as propertyValueOf,
  selectIds,
} from '../../../../handlers/tasks-projects-databases/properties';
import { ids } from '../../../../store/ids';
import type { AgentSpec, LiveFileRef } from '../../../types';
import {
  cellOf,
  createDatabaseAdapter,
  registerDatabaseScene,
} from './database';
import { dbIds } from './db-store';
import {
  freshWorld,
  loadWorldCode,
  type TestWorld,
  WORLD_LOAD_TIMEOUT_MS,
} from './test-world';

const frames: { type: string; data: unknown }[] = [];
vi.mock('../../../../runtime/ws/gateway', () => ({
  emitGateway: (frame: { type: string; data: unknown }) => {
    frames.push(frame);
    return 0;
  },
}));

const FILE: LiveFileRef = {
  id: ids.uuid('live-edit:test-database'),
  fileType: 'database',
  name: { de: 'Testliste', en: 'Test list' },
  created: true,
  route: () => `/drive/database/${FILE_ID}`,
};
const FILE_ID = FILE.id;

const MARA: AgentSpec = {
  id: 'mara',
  name: 'Mara',
  color: 'blue',
  role: 'analyst',
};
const JONAS: AgentSpec = {
  id: 'jonas',
  name: 'Jonas',
  color: 'orange',
  role: 'editor',
};

registerDatabaseScene(FILE.id, {
  firstColumn: 'name',
  firstColumnName: { de: 'Name', en: 'Name' },
  tableName: { de: 'Kunden', en: 'Customers' },
});

let world: TestWorld;
const dids = dbIds(FILE.id);

// The world's seeds and a fresh store are slow on a busy machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

beforeAll(loadWorldCode, WORLD_LOAD_TIMEOUT_MS);

beforeEach(async () => {
  frames.length = 0;
  world = await freshWorld('en');
});

function cellText(row: number, key: string): string {
  const column = DB.columns(world.store).get(dids.column(key));
  const value = propertyValueOf(
    world.store,
    dids.row(row),
    column?.definitionId ?? ''
  ) as PropertyValue | null;
  if (!value) return '';
  if (value.__typename === 'GraphqlSelectOptionPropertyValue') {
    return selectIds(value)
      .map((id) => optionLabel(world.store, id))
      .join(',');
  }
  return String(value.value ?? '');
}

async function setup() {
  const adapter = createDatabaseAdapter({
    store: () => world.store,
    cellRect: () => undefined,
  });
  await adapter.prepare(FILE, world.env);
  return adapter;
}

const addColumns = async (adapter: Awaited<ReturnType<typeof setup>>) => {
  await adapter.apply(
    {
      kind: 'column',
      key: 'city',
      name: { de: 'Ort', en: 'City' },
      type: 'text',
    },
    MARA,
    world.env
  );
  await adapter.apply(
    {
      kind: 'column',
      key: 'status',
      name: { de: 'Status', en: 'Status' },
      type: 'select',
      options: [
        { key: 'new', label: { de: 'Neu', en: 'New' } },
        { key: 'checked', label: { de: 'Geprüft', en: 'Checked' } },
      ],
    },
    MARA,
    world.env
  );
};

describe('cellOf', () => {
  const options = {
    locale: 'de' as const,
    optionId: (key: string) => `o:${key}`,
  };
  it('maps every value kind to an applyOps cell', () => {
    expect(cellOf('c', { text: { de: 'Hallo', en: 'Hi' } }, options)).toEqual({
      column: 'c',
      value: { type: 'text', value: 'Hallo' },
    });
    expect(cellOf('c', { text: 'x' }, options)?.value).toEqual({
      type: 'text',
      value: 'x',
    });
    expect(cellOf('c', { number: 4 }, options)?.value).toEqual({
      type: 'number',
      value: 4,
    });
    expect(cellOf('c', { option: 'a' }, options)?.value).toEqual({
      type: 'options',
      value: [{ id: 'o:a' }],
    });
    expect(cellOf('c', { date: '2026-01-02' }, options)?.value).toEqual({
      type: 'date',
      value: '2026-01-02',
    });
    expect(cellOf('c', { checked: true }, options)?.value).toEqual({
      type: 'boolean',
      value: true,
    });
  });
});

describe('prepare', () => {
  it('creates the database with one table and its first column', async () => {
    await setup();
    const database = DB.databases(world.store).get(FILE.id);
    expect(database?.name).toBe('Test list');
    const columns = tableColumns(world.store, dids.table);
    expect(columns).toHaveLength(1);
    expect(tableRows(world.store, dids.table)).toHaveLength(0);
  });

  it('starts clean when an earlier run left rows and columns', async () => {
    const adapter = await setup();
    await addColumns(adapter);
    await adapter.apply({ kind: 'row', row: 1 }, MARA, world.env);
    await adapter.prepare(FILE, world.env);
    expect(tableColumns(world.store, dids.table)).toHaveLength(1);
    expect(tableRows(world.store, dids.table)).toHaveLength(0);
  });
});

describe('apply', () => {
  it('renames, adds columns and fills a row cell by cell', async () => {
    const adapter = await setup();
    await adapter.apply(
      {
        kind: 'rename-column',
        key: 'name',
        to: { de: 'Firma', en: 'Company' },
      },
      MARA,
      world.env
    );
    await addColumns(adapter);
    await adapter.apply({ kind: 'row', row: 1 }, MARA, world.env);
    await adapter.apply(
      { kind: 'cell', row: 1, col: 'name', value: { text: 'Alpental Bau' } },
      MARA,
      world.env
    );
    await adapter.apply(
      { kind: 'cell', row: 1, col: 'status', value: { option: 'new' } },
      MARA,
      world.env
    );
    expect(tableColumns(world.store, dids.table)).toHaveLength(3);
    expect(cellText(1, 'name')).toBe('Alpental Bau');
    expect(cellText(1, 'status')).toBe('New');
  });

  it('skips a cell of a row nobody made yet', async () => {
    const adapter = await setup();
    await adapter.apply(
      { kind: 'cell', row: 3, col: 'name', value: { text: 'Zu früh' } },
      JONAS,
      world.env
    );
    expect(tableRows(world.store, dids.table)).toHaveLength(0);
  });

  it('lets two agents write the same row one after the other', async () => {
    const adapter = await setup();
    await addColumns(adapter);
    await adapter.apply({ kind: 'row', row: 1 }, MARA, world.env);
    await adapter.apply(
      { kind: 'cell', row: 1, col: 'city', value: { text: 'hamburg' } },
      MARA,
      world.env
    );
    await adapter.apply(
      { kind: 'cell', row: 1, col: 'city', value: { text: 'Hamburg' } },
      JONAS,
      world.env
    );
    await adapter.apply(
      { kind: 'cell', row: 1, col: 'status', value: { option: 'checked' } },
      JONAS,
      world.env
    );
    expect(cellText(1, 'city')).toBe('Hamburg');
    expect(cellText(1, 'status')).toBe('Checked');
  });

  it('does not make a row twice', async () => {
    const adapter = await setup();
    await adapter.apply({ kind: 'row', row: 1 }, MARA, world.env);
    await adapter.apply({ kind: 'row', row: 1 }, JONAS, world.env);
    expect(tableRows(world.store, dids.table)).toHaveLength(1);
  });

  it('rejects an op it does not know', async () => {
    const adapter = await setup();
    await expect(
      adapter.apply({ kind: 'nope' }, MARA, world.env)
    ).rejects.toThrow(/unknown op/);
  });

  it('writes nothing when the visitor deleted the database', async () => {
    const adapter = await setup();
    DB.databases(world.store).remove(FILE.id);
    await expect(
      adapter.apply({ kind: 'row', row: 1 }, MARA, world.env)
    ).resolves.toBeUndefined();
    expect(tableRows(world.store, dids.table)).toHaveLength(0);
  });
});

describe('presence', () => {
  it('shows a box for the agent after a cell and hides it on finish', async () => {
    const adapter = await setup();
    await addColumns(adapter);
    await adapter.apply({ kind: 'row', row: 1 }, MARA, world.env);
    await adapter.apply(
      { kind: 'cell', row: 1, col: 'city', value: { text: 'Linz' } },
      MARA,
      world.env
    );
    expect(world.overlay.list().map((entry) => entry.agentId)).toContain(
      'mara'
    );
    adapter.finish(FILE, world.env);
    expect(world.overlay.list()).toHaveLength(0);
  });

  it('tells the open grid about the table', async () => {
    const adapter = await setup();
    frames.length = 0;
    await adapter.apply({ kind: 'row', row: 1 }, MARA, world.env);
    expect(
      frames.some((frame) => frame.type === 'database_table_changed')
    ).toBe(true);
  });
});
