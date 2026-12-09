/**
 * The sheet adapter against a real demo room: an agent's cell writes arrive in
 * a second Loro document (standing in for the open editor) the way a
 * collaborator's do, parallel agents do not trample each other, the writes are
 * attributed to the agents, and a second run starts from the seed.
 */
import { readSpreadsheetCells } from '@macro-inc/spreadsheet/spreadsheet-document';
import { readSpreadsheetWorkbook } from '@macro-inc/spreadsheet/workbook-document';
import { LoroDoc } from 'loro-crdt';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import {
  openRoom,
  type SyncRoom,
} from '../../handlers/documents-editors/sync/rooms';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import { createOverlayStore } from '../overlay';
import type { AdapterEnv, AgentSpec, LiveFileRef } from '../types';
import { createSheetAdapter } from './sheet';
import { sheetIdAt } from './sheet-doc';
import { registerSheetSeed } from './sheet-seeds';

const FILE: LiveFileRef = {
  id: ids.uuid('live-edit:test-sheet'),
  fileType: 'spreadsheet',
  name: { de: 'Testtabelle', en: 'Test sheet' },
  created: true,
  route: () => '/spreadsheet/x',
};

const MARA: AgentSpec = {
  id: 'mara',
  name: 'Mara',
  color: 'blue',
  role: 'analyst',
};
const ELIAS: AgentSpec = {
  id: 'elias',
  name: 'Elias',
  color: 'green',
  role: 'analyst',
};

registerSheetSeed(FILE.id, {
  sheets: [{ name: { de: 'Umsatz', en: 'Revenue' } }],
});

beforeAll(async () => {
  await Promise.all([loadDemoSeeds(), loadDemoDomains()]);
}, 180_000);

let store: DemoStore;
let env: AdapterEnv;
const overlay = createOverlayStore();

beforeEach(async () => {
  store = new DemoStore('en');
  const world = seedWorld('en', new Date());
  await store.load({
    locale: 'en',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
  overlay.clear();
  env = {
    locale: 'en',
    touch: false,
    signal: new AbortController().signal,
    overlay: overlay.overlay,
  };
});

function cellsOf(doc: LoroDoc) {
  return readSpreadsheetCells(doc, sheetIdAt(doc, 0) as string);
}

/** A second document that receives what the room broadcasts, like an open editor. */
function attachEditor(room: SyncRoom) {
  const editor = new LoroDoc();
  editor.import(room.snapshot());
  const updates: Uint8Array[] = [];
  room.connections.add({
    sendInitialSync: () => undefined,
    sendAwareness: () => undefined,
    sendUpdate: (update) => {
      updates.push(update);
      editor.import(update);
    },
  });
  return { editor, updates };
}

describe('prepare', () => {
  it('creates the spreadsheet in Drive with the seed tab and no cells', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    const row = store
      .table<{ name: string; fileType: string }>('documents')
      .get(FILE.id);
    expect(row).toMatchObject({ name: 'Test sheet', fileType: 'spreadsheet' });
    const room = await openRoom(FILE.id, store);
    expect(room.kind).toBe('spreadsheet');
    expect(
      readSpreadsheetWorkbook(room.doc).map((sheet) => sheet.name)
    ).toEqual(['Revenue']);
    expect(cellsOf(room.doc)).toEqual({});
  });

  it('restores the seed when the sheet holds an earlier run, and then writes nothing', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply(
      { kind: 'cell', ref: 'A1', value: 'old', style: { bold: true } },
      MARA,
      env
    );
    const room = await openRoom(FILE.id, store);
    expect(cellsOf(room.doc).A1?.value).toBe('old');

    await adapter.prepare(FILE, env);
    expect(cellsOf(room.doc)).toEqual({});
    const before = room.doc.oplogVersion().toJSON();
    await adapter.prepare(FILE, env);
    expect(room.doc.oplogVersion().toJSON()).toEqual(before);
  });

  it('brings back a sheet the visitor deleted', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    store.table<{ deletedAt: string | null }>('documents').update(FILE.id, {
      deletedAt: new Date().toISOString(),
    });
    await adapter.prepare(FILE, env);
    expect(
      store.table<{ deletedAt: string | null }>('documents').get(FILE.id)
        ?.deletedAt
    ).toBeNull();
  });
});

describe('writing', () => {
  it('reaches an open editor cell by cell and keystroke by keystroke', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    const room = await openRoom(FILE.id, store);
    const { editor, updates } = attachEditor(room);

    const seen: string[] = [];
    for (const char of 'Plan') {
      await adapter.apply(
        { kind: 'insert', target: 'A1', text: char },
        MARA,
        env
      );
      seen.push(cellsOf(editor).A1?.value ?? '');
    }
    expect(seen).toEqual(['P', 'Pl', 'Pla', 'Plan']);
    await adapter.apply({ kind: 'cell', ref: 'B1', value: '42' }, MARA, env);
    expect(cellsOf(editor).B1?.value).toBe('42');
    expect(updates).toHaveLength(5);
    expect(cellsOf(room.doc)).toEqual(cellsOf(editor));
  });

  it('attributes the writes to the agents in the room', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply({ kind: 'cell', ref: 'A1', value: 'x' }, MARA, env);
    await adapter.apply({ kind: 'cell', ref: 'A2', value: 'y' }, ELIAS, env);
    const room = await openRoom(FILE.id, store);
    const accounts = Object.values(room.peers);
    expect(accounts).toContain('macro|mara@agents.demo.invalid');
    expect(accounts).toContain('macro|elias@agents.demo.invalid');
  });

  it('keeps two agents writing at once, even into the same cell order', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    const room = await openRoom(FILE.id, store);
    const { editor } = attachEditor(room);
    await Promise.all([
      (async () => {
        for (const char of 'Revenue') {
          await adapter.apply(
            { kind: 'insert', target: 'A1', text: char },
            MARA,
            env
          );
        }
      })(),
      (async () => {
        for (const char of 'Costs') {
          await adapter.apply(
            { kind: 'insert', target: 'A7', text: char },
            ELIAS,
            env
          );
        }
      })(),
    ]);
    expect(cellsOf(editor).A1?.value).toBe('Revenue');
    expect(cellsOf(editor).A7?.value).toBe('Costs');
    expect(cellsOf(room.doc)).toEqual(cellsOf(editor));
  });

  it('takes the visitor’s own edit into account before writing on', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    const room = await openRoom(FILE.id, store);
    await adapter.apply({ kind: 'cell', ref: 'A1', value: 'one' }, MARA, env);

    // The visitor types into another cell through their own peer.
    const visitor = new LoroDoc();
    visitor.import(room.snapshot());
    visitor.setPeerId(999n);
    const before = visitor.oplogVersion();
    visitor
      .getMap('spreadsheetValues')
      .set(`${sheetIdAt(visitor, 0)}!C3`, 'mine');
    visitor.commit();
    room.applyUpdates([visitor.export({ mode: 'update', from: before })], 'v');

    await adapter.apply({ kind: 'cell', ref: 'A2', value: 'two' }, MARA, env);
    expect(cellsOf(room.doc)).toMatchObject({
      A1: { value: 'one' },
      A2: { value: 'two' },
      C3: { value: 'mine' },
    });
  });

  it('draws the agent’s cursor around the cell and hides it again', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    await adapter.apply({ kind: 'cell', ref: 'B2', value: '1' }, MARA, env);
    expect(overlay.list().map((placed) => placed.agentId)).toEqual(['mara']);
    expect(overlay.list()[0]?.anchor.kind).toBe('box');
    adapter.presence(MARA, undefined, env);
    expect(overlay.list()).toEqual([]);
    adapter.presence(MARA, { target: 'A1:F1' }, env);
    expect(overlay.list()).toHaveLength(1);
    adapter.finish(FILE, env);
    expect(overlay.list()).toEqual([]);
  });
});

describe('reset', () => {
  it('puts the sheet back to its seed while an editor is open, and the editor follows', async () => {
    const adapter = createSheetAdapter();
    await adapter.prepare(FILE, env);
    const room = await openRoom(FILE.id, store);
    const { editor } = attachEditor(room);
    await adapter.apply({ kind: 'cell', ref: 'A1', value: 'x' }, MARA, env);
    await adapter.apply({ kind: 'widths', widths: { A: 200 } }, MARA, env);
    expect(cellsOf(editor).A1?.value).toBe('x');

    await adapter.reset(FILE, env);
    expect(cellsOf(editor)).toEqual({});
    expect(cellsOf(room.doc)).toEqual({});
  });
});
