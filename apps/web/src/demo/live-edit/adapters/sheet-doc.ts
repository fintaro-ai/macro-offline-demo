/**
 * The sheet adapter's pure part: what an agent's edit does to the Loro
 * document of a native spreadsheet, and how a workbook is put back to its
 * seed. No page, no room, no timers: a test applies an op to a `LoroDoc` and
 * reads the cells back, the way the open editor reads what a collaborator's
 * update brings.
 *
 * The edit vocabulary (what a scene's `op` and `type` steps say). A sheet is
 * named by its position among the tabs (`sheet`, 0 by default), because tab
 * names follow the world's language; an address is A1 style.
 *
 * - `{ kind: 'cell', ref, value?, style?, sheet? }` writes a whole cell:
 *   `value` is text, a number or a formula (`=SUM(B2:B5)`), or a `LiveText`;
 *   `style` is a cell style (`bold`, `fillColor`, `format`, `decimals`, ...).
 * - `{ kind: 'style', range, style, sheet? }` styles the cells of `A1:F1`.
 * - `{ kind: 'widths', widths: { A: 190, B: 90 }, sheet? }` sizes columns.
 * - `{ kind: 'chart', chart, range, orientation, at, title?, width?, height?,
 *   sheet? }` adds a chart over the cells of `range`, its top-left corner at
 *   the cell `at`. `chart` is a type of the chart menu (`column`, `line`, ...).
 * - `insert` / `delete` (typed text) change the end of the cell `target`
 *   (`B3`, or `1!B3` for the second tab). A cell's text is one value, so the
 *   open editor shows each keystroke as the cell's new text.
 */
import {
  type ChartLayout,
  type ChartTypeId,
  chartFromLayout,
} from '@app/features/block-spreadsheet/core/chart-builder';
import type { SheetDrawing } from '@macro-inc/spreadsheet/sheet-drawings';
import {
  columnName,
  parseCellAddress,
  parseColumnName,
  readSpreadsheetCells,
  readSpreadsheetLayout,
  resizeSpreadsheetColumn,
  SPREADSHEET_DEFAULT_STYLE,
  type SpreadsheetCell,
  type SpreadsheetCellEdits,
  type SpreadsheetCellStyle,
  type SpreadsheetCells,
  spreadsheetSheetKey,
  writeSpreadsheetCells,
} from '@macro-inc/spreadsheet/spreadsheet-document';
import { writeSheetMetadata } from '@macro-inc/spreadsheet/table-storage';
import {
  importSpreadsheetSheets,
  readSpreadsheetSheets,
  readSpreadsheetWorkbook,
} from '@macro-inc/spreadsheet/workbook-document';
import { LoroDoc } from 'loro-crdt';
import {
  type EditOp,
  isDeleteOp,
  isInsertOp,
  type LiveLocale,
  type LiveText,
  pickText,
} from '../types';
import type { SheetSeed, SheetText } from './sheet-seeds';

/** A range or cell on one sheet: zero-based corners. */
export type CellBox = {
  top: number;
  left: number;
  bottom: number;
  right: number;
};

/** What an applied op touched, for the cursor and the flash. */
export type SheetWrite = {
  /** The sheet's position among the tabs. */
  sheet: number;
  /** The cell or range the agent is at, A1 style (`B3`, `A1:F1`). */
  ref: string;
  /** Whether the write is worth a flash (a typed keystroke after the first is not). */
  flash: boolean;
};

/** The text of a cell value in the world's language. */
export function resolveSheetText(text: SheetText, locale: LiveLocale): string {
  return typeof text === 'string' ? text : pickText(text, locale);
}

function isLiveText(value: unknown): value is LiveText {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as LiveText).de === 'string' &&
    typeof (value as LiveText).en === 'string'
  );
}

/** The box of `A1` or `A1:F2`, or undefined when it is no address. */
export function parseCellBox(ref: string): CellBox | undefined {
  const [first, second, ...rest] = ref.split(':');
  if (rest.length > 0 || !first) return undefined;
  const from = parseCellAddress(first);
  const to = second === undefined ? from : parseCellAddress(second);
  if (!from || !to) return undefined;
  return {
    top: Math.min(from.row, to.row),
    bottom: Math.max(from.row, to.row),
    left: Math.min(from.column, to.column),
    right: Math.max(from.column, to.column),
  };
}

/** Every address of a box, row by row. */
export function addressesOf(box: CellBox): string[] {
  const result: string[] = [];
  for (let row = box.top; row <= box.bottom; row += 1) {
    for (let column = box.left; column <= box.right; column += 1) {
      result.push(`${columnName(column)}${row + 1}`);
    }
  }
  return result;
}

/** The sheet and address a typed `target` names: `B3`, or `1!B3` for the second tab. */
export function parseTarget(
  target: string
): { sheet: number; ref: string } | undefined {
  const bang = target.indexOf('!');
  const sheet = bang < 0 ? 0 : Number(target.slice(0, bang));
  const ref = bang < 0 ? target : target.slice(bang + 1);
  if (!Number.isInteger(sheet) || sheet < 0 || !parseCellAddress(ref)) {
    return undefined;
  }
  return { sheet, ref };
}

/** The id of the sheet at a tab position; undefined when the workbook has fewer tabs. */
export function sheetIdAt(doc: LoroDoc, index: number): string | undefined {
  return readSpreadsheetSheets(doc)[index]?.id;
}

function sheetOf(op: EditOp): number {
  return typeof op.sheet === 'number' && Number.isInteger(op.sheet)
    ? op.sheet
    : 0;
}

function styleOf(value: unknown): SpreadsheetCellStyle {
  return typeof value === 'object' && value !== null
    ? (value as SpreadsheetCellStyle)
    : {};
}

/** The text a cell holds now. */
function valueAt(doc: LoroDoc, sheetId: string, ref: string): string {
  const value = doc
    .getMap('spreadsheetValues')
    .get(spreadsheetSheetKey(ref, sheetId));
  return typeof value === 'string' ? value : '';
}

function commit(doc: LoroDoc): void {
  doc.commit({ origin: 'live-edit' });
}

/** The cells of a `cell` op as the edits the document takes, or undefined for a bad address. */
export function cellEditOf(
  op: EditOp,
  locale: LiveLocale
): { ref: string; edit: Partial<SpreadsheetCell> } | undefined {
  if (typeof op.ref !== 'string' || !parseCellAddress(op.ref)) return undefined;
  const raw = op.value;
  const value =
    typeof raw === 'string'
      ? raw
      : typeof raw === 'number'
        ? String(raw)
        : isLiveText(raw)
          ? pickText(raw, locale)
          : undefined;
  return {
    ref: op.ref,
    edit: { ...(value !== undefined ? { value } : {}), ...styleOf(op.style) },
  };
}

function widthsOf(op: EditOp): [number, number][] {
  const widths = op.widths;
  if (typeof widths !== 'object' || widths === null) return [];
  const result: [number, number][] = [];
  for (const [letters, width] of Object.entries(widths)) {
    const column = parseColumnName(letters);
    if (column !== undefined && typeof width === 'number') {
      result.push([column, width]);
    }
  }
  return result;
}

const CHART_TYPES_ASKED = new Set<string>([
  'column',
  'column-stacked',
  'bar',
  'line',
  'area',
  'pie',
  'doughnut',
  'scatter',
]);

/** Adds (or replaces) a chart over `range`; false when the chart cannot be built. */
function writeChart(
  doc: LoroDoc,
  sheetId: string,
  sheetName: string,
  op: EditOp,
  locale: LiveLocale
): boolean {
  const type = typeof op.chart === 'string' ? op.chart : 'column';
  const range =
    typeof op.range === 'string' ? parseCellBox(op.range) : undefined;
  const at = typeof op.at === 'string' ? parseCellAddress(op.at) : undefined;
  if (!CHART_TYPES_ASKED.has(type) || !range || !at) return false;
  const layout: ChartLayout = {
    range,
    orientation: op.orientation === 'columns' ? 'columns' : 'rows',
    firstRow: true,
    firstColumn: true,
  };
  const chart = chartFromLayout(type as ChartTypeId, sheetName, layout);
  if (!chart) return false;
  const title =
    typeof op.title === 'string'
      ? op.title
      : isLiveText(op.title)
        ? pickText(op.title, locale)
        : undefined;
  const id = `live-chart-${String(op.at)}`;
  const drawing: SheetDrawing = {
    id,
    type: 'chart',
    name: 'Chart 1',
    from: { row: at.row, column: at.column, x: 0, y: 0 },
    width: typeof op.width === 'number' ? op.width : 480,
    height: typeof op.height === 'number' ? op.height : 288,
    chart: { ...chart, ...(title ? { title } : {}) },
  };
  const metadata = readSpreadsheetWorkbook(doc).find(
    (sheet) => sheet.id === sheetId
  )?.metadata;
  const others = (metadata?.drawings ?? []).filter((each) => each.id !== id);
  writeSheetMetadata(doc, sheetId, {
    ...metadata,
    drawings: [...others, drawing],
  });
  return true;
}

/**
 * Applies one op to the workbook as one commit and says what it touched;
 * undefined when it changed nothing (a tab or an address that is not there).
 */
export function applySheetOp(
  doc: LoroDoc,
  op: EditOp,
  locale: LiveLocale
): SheetWrite | undefined {
  if (isInsertOp(op) || isDeleteOp(op)) {
    const target = parseTarget(op.target);
    const sheetId = target && sheetIdAt(doc, target.sheet);
    if (!target || !sheetId) return undefined;
    const before = valueAt(doc, sheetId, target.ref);
    const next = isInsertOp(op)
      ? `${before}${op.text}`
      : before.slice(0, Math.max(0, before.length - op.count));
    writeSpreadsheetCells(
      doc,
      { [target.ref]: { value: next } },
      sheetId,
      false
    );
    commit(doc);
    return { sheet: target.sheet, ref: target.ref, flash: before === '' };
  }

  const sheet = sheetOf(op);
  const sheetId = sheetIdAt(doc, sheet);
  if (!sheetId) return undefined;

  if (op.kind === 'cell') {
    const cell = cellEditOf(op, locale);
    if (!cell) return undefined;
    writeSpreadsheetCells(doc, { [cell.ref]: cell.edit }, sheetId, false);
    commit(doc);
    return { sheet, ref: cell.ref, flash: true };
  }

  if (op.kind === 'style') {
    const box =
      typeof op.range === 'string' ? parseCellBox(op.range) : undefined;
    if (!box) return undefined;
    const style = styleOf(op.style);
    const edits: SpreadsheetCellEdits = {};
    for (const address of addressesOf(box)) edits[address] = { ...style };
    writeSpreadsheetCells(doc, edits, sheetId, false);
    commit(doc);
    return { sheet, ref: String(op.range), flash: true };
  }

  if (op.kind === 'widths') {
    const widths = widthsOf(op);
    if (widths.length === 0) return undefined;
    for (const [column, width] of widths) {
      resizeSpreadsheetColumn(doc, column, width, sheetId, false);
    }
    commit(doc);
    const first = widths[0]?.[0] ?? 0;
    return { sheet, ref: `${columnName(first)}1`, flash: false };
  }

  if (op.kind === 'chart') {
    const name = readSpreadsheetSheets(doc)[sheet]?.name ?? '';
    if (!writeChart(doc, sheetId, name, op, locale)) return undefined;
    commit(doc);
    return { sheet, ref: String(op.at), flash: true };
  }

  throw new Error(`live-edit sheet: unknown op "${op.kind}"`);
}

/** One tab of a seed with its texts in the world's language. */
export type ResolvedSeedSheet = {
  name: string;
  cells: SpreadsheetCells;
  columnWidths: Record<number, number>;
};

/** The seed with each text chosen for `locale`. */
export function resolveSeed(
  seed: SheetSeed,
  locale: LiveLocale
): ResolvedSeedSheet[] {
  return seed.sheets.map((sheet) => ({
    name: pickText(sheet.name, locale),
    columnWidths: { ...(sheet.columnWidths ?? {}) },
    cells: Object.fromEntries(
      Object.entries(sheet.cells ?? {}).map(([address, cell]) => [
        address,
        { ...cell, value: resolveSheetText(cell.value, locale) },
      ])
    ),
  }));
}

/**
 * The workbook a new file starts from: the backend's blank workbook with the
 * seed's tabs in place of its first. `blank` is that workbook's snapshot.
 */
export function buildSeedDoc(
  blank: Uint8Array,
  sheets: readonly ResolvedSeedSheet[]
): LoroDoc {
  const doc = new LoroDoc();
  doc.import(blank);
  importSpreadsheetSheets(
    doc,
    sheets.map((sheet) => ({
      name: sheet.name,
      cells: sheet.cells,
      rowCount: 100,
      columnWidths: sheet.columnWidths,
    })),
    true
  );
  doc.commit();
  return doc;
}

function sameCell(a: SpreadsheetCell | undefined, b: SpreadsheetCell): boolean {
  if (!a) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (Reflect.get(a, key) !== Reflect.get(b, key)) return false;
  }
  return true;
}

/**
 * Puts the tabs the seed names back to the seed: its cells, its column widths
 * and no drawings; what an agent added goes. Tabs are matched by position, a
 * tab the seed has no entry for is left alone. Writes nothing (and says false)
 * when the workbook already is the seed.
 */
export function resetToSeed(
  doc: LoroDoc,
  sheets: readonly ResolvedSeedSheet[]
): boolean {
  const tabs = readSpreadsheetSheets(doc);
  let changed = false;
  sheets.forEach((seed, index) => {
    const tab = tabs[index];
    if (!tab) return;
    const cells = readSpreadsheetCells(doc, tab.id);
    const edits: SpreadsheetCellEdits = {};
    for (const address of Object.keys(cells)) {
      const wanted = seed.cells[address];
      if (!wanted) edits[address] = null;
      else if (!sameCell(cells[address], wanted)) {
        edits[address] = { ...SPREADSHEET_DEFAULT_STYLE, ...wanted };
      }
    }
    for (const [address, cell] of Object.entries(seed.cells)) {
      if (!(address in cells)) edits[address] = { ...cell };
    }
    if (Object.keys(edits).length > 0) {
      writeSpreadsheetCells(doc, edits, tab.id, false);
      changed = true;
    }

    const widths = readSpreadsheetLayout(doc, tab.id).columnWidths;
    for (const key of Object.keys(widths)) {
      const column = Number(key);
      if (seed.columnWidths[column] === undefined) {
        doc
          .getMap('spreadsheetColumnWidths')
          .delete(spreadsheetSheetKey(String(column), tab.id));
        changed = true;
      }
    }
    for (const [key, width] of Object.entries(seed.columnWidths)) {
      if (widths[Number(key)] !== width) {
        resizeSpreadsheetColumn(doc, Number(key), width, tab.id, false);
        changed = true;
      }
    }

    const metadata = readSpreadsheetWorkbook(doc).find(
      (sheet) => sheet.id === tab.id
    )?.metadata;
    if (metadata?.drawings?.length) {
      writeSheetMetadata(doc, tab.id, { ...metadata, drawings: undefined });
      changed = true;
    }
  });
  if (changed) commit(doc);
  return changed;
}
