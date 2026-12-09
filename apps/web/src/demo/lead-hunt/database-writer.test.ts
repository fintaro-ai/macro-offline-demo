/**
 * The Leads database against a real (empty) demo store and the app's own
 * `applyOps`: schema, rows in order, replay equals a single run, purge leaves
 * nothing, the journal moves with every row write, and the open grid is told.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DB,
  tableColumns,
  tableRows,
} from '../handlers/tasks-projects-databases/databases-model';
import { TPD } from '../handlers/tasks-projects-databases/model';
import {
  definitions,
  optionLabel,
  options,
  type PropertyValue,
  valueOf as propertyValueOf,
  propsTable,
  selectIds,
} from '../handlers/tasks-projects-databases/properties';
import { DEMO_PEOPLE } from '../seed/world';
import { setDemoStore } from '../store/current';
import { memoryPersistence } from '../store/persistence';
import { DemoStore } from '../store/store';
import type { DemoWorld } from '../store/types';
import {
  createDatabaseWriter,
  LEAD_COLUMNS,
  leadSchemaIds,
} from './database-writer';
import { leadHuntIds } from './ids';
import type { Lead, LeadProfile } from './types';

const frames: { type: string; data: unknown }[] = [];
vi.mock('../runtime/ws/gateway', () => ({
  emitGateway: (frame: { type: string; data: unknown }) => {
    frames.push(frame);
    return 0;
  },
}));

const t = (de: string, en: string) => ({ de, en });

function lead(n: number, country: Lead['country'], score: number): Lead {
  return {
    n,
    company: `Firma ${n}`,
    city: `Stadt ${n}`,
    country,
    industry: t(`Branche ${n}`, `Industry ${n}`),
    employees: 10 * n,
    score,
    fit: score >= 80 ? 'high' : 'medium',
    contactRole: t('Geschäftsführung', 'Management'),
    email: `vertrieb@firma${n}.example`,
    reason: t('passt', 'fits'),
    subject: t('Betreff', 'Subject'),
    body: t('Text', 'Text'),
  };
}

const LEADS: readonly Lead[] = [
  lead(1, 'AT', 88),
  lead(2, 'AT', 71),
  lead(3, 'AT', 90),
  lead(4, 'DE', 84),
  lead(5, 'DE', 66),
  lead(6, 'CH', 79),
];

const PROFILE: LeadProfile = {
  id: 'default',
  prompt: t('Finde mir Leads', 'Find me leads'),
  intro: t('Intro', 'Intro'),
  sessionName: t('Leads', 'Leads'),
  databaseName: t('Leads', 'Leads'),
  leads: LEADS,
  foundNote: () => t('gefunden', 'found'),
  scoredNote: () => t('bewertet', 'scored'),
  closing: t('Fertig {{count}} {{link}}', 'Done {{count}} {{link}}'),
};

function state(locale: 'de' | 'en', drafted: readonly number[] = []) {
  return { profile: PROFILE, locale, drafted: new Set(drafted) };
}

let store: DemoStore;

async function freshStore(locale: 'de' | 'en'): Promise<DemoStore> {
  const created = new DemoStore(locale);
  const world: DemoWorld = {
    version: 1,
    locale,
    seededAt: new Date().toISOString(),
    session: { signedIn: true, userId: DEMO_PEOPLE[0]!.userId },
    tables: {},
    kv: {},
  };
  await created.load({
    locale,
    version: 1,
    seed: () => world,
    hooks: [],
    persistence: memoryPersistence(),
  });
  setDemoStore(created);
  return created;
}

beforeEach(async () => {
  frames.length = 0;
  store = await freshStore('de');
});

/** Every `tpd_*` row that carries one of the scene's ids, by table. */
function leftovers(target: DemoStore): string[] {
  const mine = new Set<string>([
    leadHuntIds.database,
    leadHuntIds.table,
    leadSchemaIds.view,
    ...Array.from({ length: 6 }, (_, index) => leadHuntIds.row(index + 1)),
    ...LEAD_COLUMNS.flatMap((column) => [
      leadSchemaIds.column(column.key),
      leadSchemaIds.definition(column.key),
      ...(column.options ?? []).map((option) =>
        leadSchemaIds.option(column.key, option.key)
      ),
    ]),
  ]);
  return Object.entries(target.world.tables)
    .filter(([name]) => name.startsWith('tpd_'))
    .flatMap(([name, rows]) =>
      Object.values(rows as Record<string, { id: string; entityId?: string }>)
        .filter((row) => mine.has(row.id) || mine.has(row.entityId ?? ''))
        .map((row) => `${name}:${row.id}`)
    );
}

function cell(
  target: DemoStore,
  n: number,
  column: (typeof LEAD_COLUMNS)[number]['key']
) {
  return propertyValueOf(
    target,
    leadHuntIds.row(n),
    leadSchemaIds.definition(column)
  ) as PropertyValue | null;
}

function cellText(
  target: DemoStore,
  n: number,
  column: (typeof LEAD_COLUMNS)[number]['key']
): string {
  const value = cell(target, n, column);
  if (!value) return '';
  if (value.__typename === 'GraphqlSelectOptionPropertyValue') {
    return selectIds(value)
      .map((id) => optionLabel(target, id))
      .join(',');
  }
  return String(value.value ?? '');
}

function snapshot(target: DemoStore): string {
  const tables = Object.fromEntries(
    Object.entries(target.world.tables).filter(
      // Activity events get fresh ids; their count is checked on its own.
      ([name]) => name.startsWith('tpd_') && name !== TPD.activity
    )
  );
  // Timestamps differ between runs; everything else must not.
  return JSON.stringify(tables, (name, value) =>
    /At$/.test(name) ? 'time' : value
  );
}

function fillAll(
  writer: ReturnType<typeof createDatabaseWriter>,
  drafted: readonly number[]
) {
  const s = state('de', drafted);
  writer.create(s);
  for (const entry of LEADS) writer.row(s, entry, 'base');
  for (const entry of LEADS) writer.row(s, entry, 'rest');
}

describe('create', () => {
  it('writes nothing until it is called, then an empty Leads database', () => {
    expect(DB.databases(store).list()).toHaveLength(0);
    const writer = createDatabaseWriter();
    writer.create(state('de'));

    const database = DB.databases(store).get(leadHuntIds.database)!;
    expect(database.name).toBe('Leads');
    expect(database.tableIds).toEqual([leadHuntIds.table]);
    expect(database.trashedAt).toBeNull();
    expect(tableRows(store, leadHuntIds.table)).toHaveLength(0);
    expect(DB.tables(store).get(leadHuntIds.table)?.version).toBe(1);
    expect(DB.views(store).get(leadSchemaIds.view)?.layout.kind).toBe('table');
  });

  it('has eight columns in order, typed, the first being the title', () => {
    createDatabaseWriter().create(state('de'));
    const columns = tableColumns(store, leadHuntIds.table);
    expect(columns).toHaveLength(8);
    const names = columns.map(
      (column) => definitions(store).get(column.definitionId)?.displayName
    );
    expect(names).toEqual([
      'Firma',
      'Ort',
      'Land',
      'Branche',
      'Mitarbeitende',
      'Score',
      'Eignung',
      'Status',
    ]);
    const types = columns.map(
      (column) => definitions(store).get(column.definitionId)?.dataType
    );
    expect(types).toEqual([
      'STRING',
      'STRING',
      'SELECT_STRING',
      'STRING',
      'NUMBER',
      'NUMBER',
      'SELECT_STRING',
      'SELECT_STRING',
    ]);
    for (const column of columns) {
      const definition = definitions(store).get(column.definitionId)!;
      expect(definition.scope).toBe('DATABASE');
      expect(definition.principalId).toBe(leadHuntIds.database);
    }
    const labels = (column: Parameters<typeof leadSchemaIds.definition>[0]) =>
      options(store)
        .list(
          (option) =>
            option.propertyDefinitionId === leadSchemaIds.definition(column)
        )
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((option) => option.value.string);
    expect(labels('country')).toEqual(['AT', 'DE', 'CH']);
    expect(labels('fit')).toEqual(['hoch', 'mittel']);
    expect(labels('status')).toEqual(['Gefunden', 'Entwurf bereit']);
  });

  it('labels the schema in English for an English run', async () => {
    store = await freshStore('en');
    createDatabaseWriter().create(state('en'));
    const names = tableColumns(store, leadHuntIds.table).map(
      (column) => definitions(store).get(column.definitionId)?.displayName
    );
    expect(names).toEqual([
      'Company',
      'City',
      'Country',
      'Industry',
      'Employees',
      'Score',
      'Fit',
      'Status',
    ]);
    const status = options(store)
      .list(
        (option) =>
          option.propertyDefinitionId === leadSchemaIds.definition('status')
      )
      .map((option) => option.value.string);
    expect(status).toEqual(['Found', 'Draft ready']);
  });

  it('is idempotent and tells open clients once', () => {
    const writer = createDatabaseWriter();
    writer.create(state('de'));
    writer.create(state('de'));
    expect(DB.databases(store).list()).toHaveLength(1);
    expect(
      frames.filter((frame) => frame.type === 'database_changed')
    ).toHaveLength(1);
  });
});

describe('row', () => {
  it('inserts the base cells, then the rest, in the order of the calls', () => {
    const writer = createDatabaseWriter();
    const s = state('de', [1, 2]);
    writer.create(s);
    for (const entry of LEADS) {
      writer.row(s, entry, 'base');
      expect(cellText(store, entry.n, 'company')).toBe(`Firma ${entry.n}`);
      expect(cell(store, entry.n, 'score')).toBeNull();
      writer.row(s, entry, 'rest');
    }
    const rows = tableRows(store, leadHuntIds.table);
    expect(rows.map((row) => row.id)).toEqual(
      LEADS.map((entry) => leadHuntIds.row(entry.n))
    );
    expect(cellText(store, 1, 'country')).toBe('AT');
    expect(cellText(store, 6, 'country')).toBe('CH');
    expect(cellText(store, 4, 'industry')).toBe('Branche 4');
    expect(cellText(store, 3, 'employees')).toBe('30');
    expect(cellText(store, 3, 'score')).toBe('90');
    expect(cellText(store, 3, 'fit')).toBe('hoch');
    expect(cellText(store, 2, 'fit')).toBe('mittel');
  });

  it('sets the status from what is drafted when the rest is written', () => {
    const writer = createDatabaseWriter();
    const s = state('de', [1, 2, 3]);
    writer.create(s);
    for (const entry of LEADS) writer.row(s, entry, 'base');
    for (const entry of LEADS) writer.row(s, entry, 'rest');
    expect([1, 2, 3].map((n) => cellText(store, n, 'status'))).toEqual([
      'Entwurf bereit',
      'Entwurf bereit',
      'Entwurf bereit',
    ]);
    expect([4, 5, 6].map((n) => cellText(store, n, 'status'))).toEqual([
      'Gefunden',
      'Gefunden',
      'Gefunden',
    ]);
  });

  it('bumps the table version and the journal once per call and tells the grid', () => {
    const writer = createDatabaseWriter();
    const s = state('de', [1]);
    writer.create(s);
    frames.length = 0;
    const version = () => DB.tables(store).get(leadHuntIds.table)!.version;
    const before = version();
    writer.row(s, LEADS[0]!, 'base');
    expect(version()).toBe(before + 1);
    writer.row(s, LEADS[0]!, 'rest');
    expect(version()).toBe(before + 2);

    const journal = DB.journals(store).get(leadHuntIds.table)!;
    expect(journal.changes.map((change) => change.rows)).toEqual([
      [{ row: leadHuntIds.row(1), kind: 'insert' }],
      [{ row: leadHuntIds.row(1), kind: 'update' }],
    ]);
    const changed = frames.filter(
      (frame) => frame.type === 'database_table_changed'
    );
    expect(changed).toHaveLength(2);
    expect(changed[1]?.data).toEqual({
      databaseId: leadHuntIds.database,
      tableId: leadHuntIds.table,
      version: before + 2,
    });
  });

  it('writes nothing for a missing database, a rest without its base, or a base twice', () => {
    const writer = createDatabaseWriter();
    const s = state('de');
    writer.row(s, LEADS[0]!, 'base');
    expect(tableRows(store, leadHuntIds.table)).toHaveLength(0);

    writer.create(s);
    const version = () => DB.tables(store).get(leadHuntIds.table)!.version;
    writer.row(s, LEADS[2]!, 'rest');
    expect(version()).toBe(1);
    writer.row(s, LEADS[2]!, 'base');
    writer.row(s, LEADS[2]!, 'base');
    expect(version()).toBe(2);
    expect(tableRows(store, leadHuntIds.table)).toHaveLength(1);
  });
});

describe('purge and replay', () => {
  it('leaves no tpd row with a lead-hunt id', () => {
    const writer = createDatabaseWriter();
    fillAll(writer, [1, 2, 3]);
    expect(leftovers(store).length).toBeGreaterThan(0);
    expect(propsTable(store).list().length).toBe(6);

    writer.purge();
    expect(leftovers(store)).toEqual([]);
    expect(DB.databases(store).list()).toHaveLength(0);
    expect(propsTable(store).list()).toHaveLength(0);
    expect(options(store).list()).toHaveLength(0);
    expect(
      store
        .table(TPD.activity)
        .list(
          (row) =>
            (row as { entityId?: string }).entityId === leadHuntIds.database
        )
    ).toHaveLength(0);
  });

  it('removes what the visitor added to the database too', () => {
    const writer = createDatabaseWriter();
    fillAll(writer, []);
    const extra = '00000000-0000-4000-8000-000000000001';
    DB.rows(store).insert({
      id: extra,
      tableId: leadHuntIds.table,
      databaseId: leadHuntIds.database,
      position: 'ff80',
      ownerId: 'x',
      creatorId: 'x',
      createdAt: 'now',
      updatedAt: 'now',
    });
    writer.purge();
    expect(DB.rows(store).list()).toHaveLength(0);
  });

  it('purging an empty store is a no-op and tells nobody', () => {
    createDatabaseWriter().purge();
    expect(frames).toHaveLength(0);
  });

  it('a purged run replayed equals a single run', () => {
    const writer = createDatabaseWriter();
    fillAll(writer, [1, 2, 3]);
    const once = snapshot(store);
    writer.purge();
    fillAll(writer, [1, 2, 3]);
    expect(snapshot(store)).toBe(once);
    expect(tableRows(store, leadHuntIds.table)).toHaveLength(6);
    expect(store.table(TPD.activity).list()).toHaveLength(1);
  });

  it('a second pass without purge changes nothing', () => {
    const writer = createDatabaseWriter();
    fillAll(writer, [1, 2, 3]);
    const version = DB.tables(store).get(leadHuntIds.table)!.version;
    const once = snapshot(store);
    writer.create(state('de'));
    for (const entry of LEADS) writer.row(state('de'), entry, 'base');
    expect(snapshot(store)).toBe(once);
    expect(DB.tables(store).get(leadHuntIds.table)!.version).toBe(version);
  });
});
