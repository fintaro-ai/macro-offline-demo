/**
 * What a sheet scene's workbook holds before the agents write: a registry of
 * seeds by file id. It is data only (no editor code), so a scene file can
 * register its seed without loading the sheet adapter, and the adapter reads
 * it when it prepares or restores the file.
 */
import type { SpreadsheetCell } from '@macro-inc/spreadsheet/spreadsheet-document';
import type { LiveText } from '../types';

/** A cell's text: the same in every language, or one per language. */
export type SheetText = string | LiveText;

export type SheetSeedSheet = {
  /** The tab's name, in the world's language. */
  name: LiveText;
  /** Cells the sheet starts with, by A1 address; none by default (an empty sheet). */
  cells?: Record<string, Omit<SpreadsheetCell, 'value'> & { value: SheetText }>;
  /** Column widths in pixels by zero-based column index. */
  columnWidths?: Record<number, number>;
};

/** The workbook a file starts from, in tab order. */
export type SheetSeed = { sheets: readonly SheetSeedSheet[] };

const seeds = new Map<string, SheetSeed>();

/** Says what the file `fileId` holds before a run. A second call for an id replaces the first. */
export function registerSheetSeed(fileId: string, seed: SheetSeed): void {
  if (seed.sheets.length === 0) {
    throw new Error(`live sheet seed "${fileId}": it has no sheets`);
  }
  seeds.set(fileId, seed);
}

/** The seed of a file; an empty one-sheet workbook for a file nobody registered. */
export function sheetSeedFor(fileId: string): SheetSeed {
  return (
    seeds.get(fileId) ?? {
      sheets: [{ name: { de: 'Tabelle1', en: 'Sheet1' } }],
    }
  );
}
