/**
 * What an agent's edit does to a native spreadsheet's Loro document, and how
 * the workbook is put back to its seed. No page and no room: the document is
 * read back the way the open editor reads it, and a second document stands in
 * for the editor that receives the agent's update.
 */
import {
  readSpreadsheetCells,
  readSpreadsheetLayout,
} from '@macro-inc/spreadsheet/spreadsheet-document';
import {
  readSpreadsheetSheets,
  readSpreadsheetWorkbook,
} from '@macro-inc/spreadsheet/workbook-document';
import { LoroDoc } from 'loro-crdt';
import { describe, expect, it } from 'vitest';
import { spreadsheetSnapshot } from '../../handlers/documents-editors/content/spreadsheet';
import {
  addressesOf,
  applySheetOp,
  buildSeedDoc,
  parseCellBox,
  parseTarget,
  resetToSeed,
  resolveSeed,
  sheetIdAt,
} from './sheet-doc';
import type { SheetSeed } from './sheet-seeds';

const SEED: SheetSeed = {
  sheets: [
    { name: { de: 'Umsatz', en: 'Revenue' } },
    {
      name: { de: 'Notizen', en: 'Notes' },
      cells: { A1: { value: { de: 'Hallo', en: 'Hello' }, bold: true } },
      columnWidths: { 0: 120 },
    },
  ],
};

function freshDoc(locale: 'de' | 'en' = 'en'): LoroDoc {
  const blank = spreadsheetSnapshot('live-edit-test', locale);
  return buildSeedDoc(blank, resolveSeed(SEED, locale));
}

function cellsOf(doc: LoroDoc, index = 0) {
  return readSpreadsheetCells(doc, sheetIdAt(doc, index) as string);
}

describe('addresses', () => {
  it('reads a cell and a range as a box', () => {
    expect(parseCellBox('B3')).toEqual({
      top: 2,
      left: 1,
      bottom: 2,
      right: 1,
    });
    expect(parseCellBox('F1:A2')).toEqual({
      top: 0,
      left: 0,
      bottom: 1,
      right: 5,
    });
    expect(parseCellBox('A0')).toBeUndefined();
    expect(parseCellBox('A1:B2:C3')).toBeUndefined();
  });

  it('lists the addresses of a box row by row', () => {
    expect(addressesOf({ top: 0, left: 0, bottom: 1, right: 1 })).toEqual([
      'A1',
      'B1',
      'A2',
      'B2',
    ]);
  });

  it('reads a typed target with or without a tab', () => {
    expect(parseTarget('C4')).toEqual({ sheet: 0, ref: 'C4' });
    expect(parseTarget('1!C4')).toEqual({ sheet: 1, ref: 'C4' });
    expect(parseTarget('x!C4')).toBeUndefined();
    expect(parseTarget('nope')).toBeUndefined();
  });
});

describe('the seed workbook', () => {
  it('has the seed tabs in the world language, with their cells and widths', () => {
    const de = freshDoc('de');
    expect(readSpreadsheetSheets(de).map((sheet) => sheet.name)).toEqual([
      'Umsatz',
      'Notizen',
    ]);
    expect(cellsOf(de, 1).A1).toMatchObject({ value: 'Hallo', bold: true });
    const en = freshDoc('en');
    expect(readSpreadsheetSheets(en).map((sheet) => sheet.name)).toEqual([
      'Revenue',
      'Notes',
    ]);
    expect(
      readSpreadsheetLayout(en, sheetIdAt(en, 1) as string).columnWidths
    ).toEqual({ 0: 120 });
  });
});

describe('applySheetOp', () => {
  it('writes a whole cell with its style and says where', () => {
    const doc = freshDoc();
    const write = applySheetOp(
      doc,
      {
        kind: 'cell',
        ref: 'B2',
        value: { de: 'zwei', en: 'two' },
        style: { bold: true, fillColor: '#FFEEAA' },
      },
      'en'
    );
    expect(write).toEqual({ sheet: 0, ref: 'B2', flash: true });
    expect(cellsOf(doc).B2).toEqual({
      value: 'two',
      bold: true,
      fillColor: '#FFEEAA',
    });
  });

  it('writes formulas and numbers as text', () => {
    const doc = freshDoc();
    applySheetOp(doc, { kind: 'cell', ref: 'A1', value: 118 }, 'en');
    applySheetOp(doc, { kind: 'cell', ref: 'A2', value: '=SUM(A1:A1)' }, 'en');
    expect(cellsOf(doc).A1?.value).toBe('118');
    expect(cellsOf(doc).A2?.value).toBe('=SUM(A1:A1)');
  });

  it('types into the end of a cell and takes characters back', () => {
    const doc = freshDoc();
    const first = applySheetOp(
      doc,
      { kind: 'insert', target: 'A1', text: 'Sta' },
      'en'
    );
    // Only the first key into an empty cell is worth a flash.
    expect(first?.flash).toBe(true);
    expect(
      applySheetOp(doc, { kind: 'insert', target: 'A1', text: 'rte' }, 'en')
        ?.flash
    ).toBe(false);
    applySheetOp(doc, { kind: 'insert', target: 'A1', text: 'rz' }, 'en');
    applySheetOp(doc, { kind: 'delete', target: 'A1', count: 2 }, 'en');
    expect(cellsOf(doc).A1?.value).toBe('Starte');
  });

  it('types into another tab', () => {
    const doc = freshDoc();
    applySheetOp(doc, { kind: 'insert', target: '1!B1', text: 'x' }, 'en');
    expect(cellsOf(doc, 1).B1?.value).toBe('x');
    expect(cellsOf(doc, 0).B1).toBeUndefined();
  });

  it('styles every cell of a range, even empty ones', () => {
    const doc = freshDoc();
    applySheetOp(
      doc,
      {
        kind: 'style',
        range: 'A1:C1',
        style: { bold: true, fillColor: '#1F4E79' },
      },
      'en'
    );
    for (const ref of ['A1', 'B1', 'C1']) {
      expect(cellsOf(doc)[ref]).toMatchObject({
        bold: true,
        fillColor: '#1F4E79',
      });
    }
    expect(cellsOf(doc).D1).toBeUndefined();
  });

  it('sizes columns', () => {
    const doc = freshDoc();
    const write = applySheetOp(
      doc,
      { kind: 'widths', widths: { A: 190, C: 84 } },
      'en'
    );
    expect(write?.flash).toBe(false);
    expect(
      readSpreadsheetLayout(doc, sheetIdAt(doc, 0) as string).columnWidths
    ).toEqual({ 0: 190, 2: 84 });
  });

  it('adds a chart over a range, naming the tab it reads, and replaces it on a second call', () => {
    const doc = freshDoc();
    for (const [ref, value] of [
      ['A1', 'x'],
      ['B1', 'Q1'],
      ['C1', 'Q2'],
      ['A2', 'Revenue'],
      ['B2', '1'],
      ['C2', '2'],
    ] as const) {
      applySheetOp(doc, { kind: 'cell', ref, value }, 'en');
    }
    const chart = {
      kind: 'chart',
      chart: 'column',
      range: 'A1:C2',
      orientation: 'rows',
      at: 'F1',
      title: { de: 'Titel', en: 'Title' },
    };
    expect(applySheetOp(doc, chart, 'en')).toEqual({
      sheet: 0,
      ref: 'F1',
      flash: true,
    });
    applySheetOp(doc, chart, 'en');
    const drawings = readSpreadsheetWorkbook(doc)[0]?.metadata?.drawings ?? [];
    expect(drawings).toHaveLength(1);
    const [drawing] = drawings;
    expect(drawing).toMatchObject({
      type: 'chart',
      from: { row: 0, column: 5 },
    });
    if (drawing?.type !== 'chart') throw new Error('not a chart');
    expect(drawing.chart.title).toBe('Title');
    expect(
      drawing.chart.references.every((each) => each.startsWith("'Revenue'!"))
    ).toBe(true);
  });

  it('refuses a chart of an unknown type and edits of a tab that is not there', () => {
    const doc = freshDoc();
    expect(
      applySheetOp(
        doc,
        { kind: 'chart', chart: 'hologram', range: 'A1:B2', at: 'D1' },
        'en'
      )
    ).toBeUndefined();
    expect(
      applySheetOp(doc, { kind: 'cell', sheet: 5, ref: 'A1', value: 'x' }, 'en')
    ).toBeUndefined();
    expect(
      applySheetOp(doc, { kind: 'cell', ref: 'nope', value: 'x' }, 'en')
    ).toBeUndefined();
  });

  it('throws on an op it does not know', () => {
    expect(() => applySheetOp(freshDoc(), { kind: 'fly' }, 'en')).toThrow(
      /unknown op "fly"/
    );
  });

  it('reaches a second document (the open editor) as an update', () => {
    const agent = freshDoc();
    const editor = new LoroDoc();
    editor.import(agent.export({ mode: 'snapshot' }));
    const before = agent.oplogVersion();
    agent.setPeerId(42n);
    applySheetOp(
      agent,
      { kind: 'cell', ref: 'B2', value: 'Hi', style: { bold: true } },
      'en'
    );
    editor.import(agent.export({ mode: 'update', from: before }));
    expect(cellsOf(editor).B2).toEqual({ value: 'Hi', bold: true });
  });

  it('keeps two agents writing at once without losing a cell', () => {
    const room = freshDoc();
    const mara = new LoroDoc();
    const elias = new LoroDoc();
    mara.import(room.export({ mode: 'snapshot' }));
    elias.import(room.export({ mode: 'snapshot' }));
    mara.setPeerId(101n);
    elias.setPeerId(202n);
    applySheetOp(mara, { kind: 'cell', ref: 'A1', value: 'Mara' }, 'en');
    applySheetOp(elias, { kind: 'cell', ref: 'A7', value: 'Elias' }, 'en');
    room.import(mara.export({ mode: 'update' }));
    room.import(elias.export({ mode: 'update' }));
    expect(cellsOf(room).A1?.value).toBe('Mara');
    expect(cellsOf(room).A7?.value).toBe('Elias');
  });
});

describe('resetToSeed', () => {
  it('says nothing changed for a workbook that is the seed', () => {
    const doc = freshDoc();
    expect(resetToSeed(doc, resolveSeed(SEED, 'en'))).toBe(false);
  });

  it('puts cells, styles, widths and charts back, and a second run writes nothing', () => {
    const doc = freshDoc();
    const seed = resolveSeed(SEED, 'en');
    applySheetOp(
      doc,
      { kind: 'cell', ref: 'A1', value: 'x', style: { bold: true } },
      'en'
    );
    applySheetOp(doc, { kind: 'cell', ref: 'B2', value: '2' }, 'en');
    applySheetOp(doc, { kind: 'widths', widths: { A: 200 } }, 'en');
    applySheetOp(
      doc,
      { kind: 'cell', sheet: 1, ref: 'A1', value: 'Changed' },
      'en'
    );
    applySheetOp(
      doc,
      { kind: 'cell', sheet: 1, ref: 'C3', value: 'extra' },
      'en'
    );
    applySheetOp(
      doc,
      { kind: 'chart', chart: 'column', range: 'A1:B2', at: 'F1' },
      'en'
    );

    expect(resetToSeed(doc, seed)).toBe(true);
    expect(cellsOf(doc, 0)).toEqual({});
    expect(cellsOf(doc, 1)).toEqual({ A1: { value: 'Hello', bold: true } });
    expect(
      readSpreadsheetLayout(doc, sheetIdAt(doc, 0) as string).columnWidths
    ).toEqual({});
    expect(
      readSpreadsheetLayout(doc, sheetIdAt(doc, 1) as string).columnWidths
    ).toEqual({ 0: 120 });
    expect(readSpreadsheetWorkbook(doc)[0]?.metadata?.drawings ?? []).toEqual(
      []
    );
    expect(resetToSeed(doc, seed)).toBe(false);
  });
});
