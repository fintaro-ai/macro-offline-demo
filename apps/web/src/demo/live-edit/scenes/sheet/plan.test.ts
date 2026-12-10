/**
 * The sheet scenes' operation plans, played against a real workbook document
 * in both languages: every step is a valid edit, the agents of a parallel
 * scene never write the same cell, every formula points at cells somebody
 * fills, each sum covers exactly its block, and the registry lists the
 * scenes with titles in both languages.
 */
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import {
  parseCellAddress,
  readSpreadsheetCells,
} from '@macro-inc/spreadsheet/spreadsheet-document';
import { readSpreadsheetWorkbook } from '@macro-inc/spreadsheet/workbook-document';
import type { LoroDoc } from 'loro-crdt';
import { describe, expect, it } from 'vitest';
import { spreadsheetSnapshot } from '../../../handlers/documents-editors/content/spreadsheet';
import {
  applySheetOp,
  buildSeedDoc,
  resolveSeed,
  sheetIdAt,
} from '../../adapters/sheet-doc';
import { sheetSeedFor } from '../../adapters/sheet-seeds';
import { agentCountFor, liveScene, liveSceneCards } from '../../registry';
import type { EditOp, LiveLocale, LiveScene, PlanStep } from '../../types';
import { pickText } from '../../types';
import './sheet-revenue.scene';
import './sheet-team.scene';
import { SHEET_REVENUE } from './sheet-revenue.scene';
import { SHEET_TEAM } from './sheet-team.scene';

const SCENES: readonly LiveScene[] = [SHEET_REVENUE, SHEET_TEAM];

/** The ops one agent's steps turn into: a typed text arrives as one insert. */
function opsOf(steps: readonly PlanStep[], locale: LiveLocale): EditOp[] {
  const ops: EditOp[] = [];
  for (const step of steps) {
    if (step.kind === 'op') ops.push(step.op);
    if (step.kind === 'type') {
      ops.push({
        kind: 'insert',
        target: step.target,
        text: pickText(step.text, locale),
      });
    }
  }
  return ops;
}

/** The cells an op writes, A1 style. */
function cellsWritten(op: EditOp): string[] {
  if (op.kind === 'insert' || op.kind === 'delete') return [String(op.target)];
  if (op.kind === 'cell') return [String(op.ref)];
  return [];
}

function agentsOf(scene: LiveScene, count: number) {
  const names = new Set(scene.agents.slice(0, count).map((agent) => agent.id));
  return scene.timelines.filter((timeline) => names.has(timeline.agent));
}

/** Plays the scene's agents (one after the other is enough: they share no cell) into a fresh workbook. */
function play(scene: LiveScene, locale: LiveLocale, count: number): LoroDoc {
  const doc = buildSeedDoc(
    spreadsheetSnapshot(scene.file.id, locale),
    resolveSeed(sheetSeedFor(scene.file.id), locale)
  );
  for (const timeline of agentsOf(scene, count)) {
    for (const op of opsOf(timeline.steps, locale)) {
      const written = applySheetOp(doc, op, locale);
      expect(written, JSON.stringify(op)).toBeDefined();
    }
  }
  return doc;
}

/** Every cell reference of a formula (`$F$6` counts as `F6`). */
function referencesOf(formula: string): string[] {
  return [...formula.matchAll(/\$?([A-Z]{1,3})\$?(\d+)/g)].map(
    (match) => `${match[1]}${match[2]}`
  );
}

/** The cells a range `B2:E2` covers. */
function expand(range: string): string[] {
  const [from, to] = range.split(':') as [string, string | undefined];
  const a = parseCellAddress(from.replaceAll('$', ''));
  const b = parseCellAddress((to ?? from).replaceAll('$', ''));
  if (!a || !b) return [];
  const result: string[] = [];
  for (let row = a.row; row <= b.row; row += 1) {
    for (let column = a.column; column <= b.column; column += 1) {
      result.push(`${String.fromCharCode(65 + column)}${row + 1}`);
    }
  }
  return result;
}

describe.each(SCENES)('$id', (scene) => {
  const locales: LiveLocale[] = ['de', 'en'];

  it('is registered with a sheet kind, a created spreadsheet file and both languages', () => {
    expect(liveScene(scene.id)).toBe(scene);
    expect(scene.kind).toBe('sheet');
    expect(scene.file.fileType).toBe('spreadsheet');
    expect(scene.file.created).toBe(true);
    expect(scene.file.name.de).not.toBe(scene.file.name.en);
    expect(scene.file.route({ touch: false })).toBe(
      `/drive/spreadsheet/${scene.file.id}`
    );
    expect(scene.file.route({ touch: true })).toBe(
      `/spreadsheet/${scene.file.id}`
    );
    for (const key of [scene.titleKey, scene.descriptionKey]) {
      const [namespace, name] = key.split('.') as [string, string];
      const english = (en as Record<string, Record<string, unknown>>)[
        namespace
      ]?.[name];
      const german = (de as Record<string, Record<string, unknown>>)[
        namespace
      ]?.[name];
      expect(typeof english, key).toBe('string');
      expect(typeof german, key).toBe('string');
    }
  });

  it('appears in the gallery list with its agents and mode', () => {
    const card = liveSceneCards().find((each) => each.id === scene.id);
    expect(card).toMatchObject({
      kind: 'sheet',
      fileType: 'spreadsheet',
      agentCount: scene.agents.length,
      parallel: scene.parallel,
    });
  });

  it('gives every agent a timeline with a status, cell writes and cursor moves', () => {
    for (const agent of scene.agents) {
      const timeline = scene.timelines.find((each) => each.agent === agent.id);
      expect(timeline, agent.id).toBeDefined();
      const kinds = new Set(timeline?.steps.map((step) => step.kind));
      expect(kinds.has('status')).toBe(true);
      expect(kinds.has('move')).toBe(true);
      expect(kinds.has('op') || kinds.has('type')).toBe(true);
    }
  });

  it.each(locales)('plays every step as a valid edit in %s', (locale) => {
    const doc = play(scene, locale, scene.agents.length);
    const sheetId = sheetIdAt(doc, 0) as string;
    expect(
      Object.keys(readSpreadsheetCells(doc, sheetId)).length
    ).toBeGreaterThan(20);
  });

  it('has no step that is not a plan step with the fields its kind needs', () => {
    for (const timeline of scene.timelines) {
      for (const step of timeline.steps) {
        if (step.kind === 'wait') expect(step.ms).toBeGreaterThan(0);
        if (step.kind === 'type') {
          expect(step.text.de.length).toBeGreaterThan(0);
          expect(step.text.en.length).toBeGreaterThan(0);
          expect(step.text.de.startsWith('=')).toBe(false);
        }
        if (step.kind === 'move') {
          expect(step.position.target).toMatch(/^[A-Z]+\d+(:[A-Z]+\d+)?$/);
        }
      }
    }
  });

  it.each(locales)(
    'keeps every formula pointing at filled cells and whole blocks in %s',
    (locale) => {
      const doc = play(scene, locale, scene.agents.length);
      const cells = readSpreadsheetCells(doc, sheetIdAt(doc, 0) as string);
      const formulas = Object.entries(cells).filter(([, cell]) =>
        cell.value.startsWith('=')
      );
      expect(formulas.length).toBeGreaterThan(8);
      for (const [address, cell] of formulas) {
        for (const reference of referencesOf(cell.value)) {
          expect(
            cells[reference]?.value,
            `${address} ${cell.value} -> ${reference}`
          ).toBeTruthy();
          expect(reference).not.toBe(address);
        }
        const sum = /^=SUM\((.+)\)$/.exec(cell.value);
        if (sum?.[1]) {
          // A sum adds numbers or other sums, never a label.
          for (const covered of expand(sum[1])) {
            const value = cells[covered]?.value ?? '';
            expect(
              Number.isFinite(Number(value)) || value.startsWith('='),
              `${address} sums ${covered}`
            ).toBe(true);
          }
        }
      }
    }
  );
});

describe('sheet-revenue', () => {
  it('builds a formatted table: header style, number formats, a total row and widths', () => {
    const doc = play(SHEET_REVENUE, 'en', 1);
    const sheetId = sheetIdAt(doc, 0) as string;
    const cells = readSpreadsheetCells(doc, sheetId);
    expect(cells.A1).toMatchObject({
      value: 'Revenue (k€)',
      bold: true,
      fillColor: '#1F4E79',
    });
    expect(cells.F2?.value).toBe('=SUM(B2:E2)');
    expect(cells.B6?.value).toBe('=SUM(B2:B5)');
    expect(cells.F6).toMatchObject({
      value: '=SUM(F2:F5)',
      bold: true,
      borderTop: true,
    });
    expect(cells.G2).toMatchObject({ value: '=F2/$F$6', format: 'percent' });
    expect(cells.B2).toMatchObject({
      value: '118',
      format: 'number',
      decimals: 0,
    });
    expect(readSpreadsheetWorkbook(doc)[0]?.name).toBe('Revenue');
  });

  it('writes German labels in German', () => {
    const doc = play(SHEET_REVENUE, 'de', 1);
    const cells = readSpreadsheetCells(doc, sheetIdAt(doc, 0) as string);
    expect(cells.A1?.value).toBe('Umsatz (T€)');
    expect(cells.F1?.value).toBe('Summe');
    expect(readSpreadsheetWorkbook(doc)[0]?.name).toBe('Umsatz');
  });
});

describe('sheet-team', () => {
  it('is a parallel scene of up to three agents that needs at least two', () => {
    expect(SHEET_TEAM.parallel).toBe(true);
    expect(SHEET_TEAM.agents.map((agent) => agent.name)).toEqual([
      'Mara',
      'Elias',
      'Noor',
    ]);
    expect(new Set(SHEET_TEAM.agents.map((agent) => agent.color)).size).toBe(3);
    expect(agentCountFor(SHEET_TEAM, 1)).toBe(2);
    expect(agentCountFor(SHEET_TEAM, undefined)).toBe(3);
  });

  it('lets the agents write different cells: none is written by two of them', () => {
    const owners = new Map<string, string>();
    for (const timeline of SHEET_TEAM.timelines) {
      for (const op of opsOf(timeline.steps, 'en')) {
        if (op.kind === 'insert') continue;
        for (const cell of cellsWritten(op)) {
          const owner = owners.get(cell);
          expect(owner === undefined || owner === timeline.agent, cell).toBe(
            true
          );
          owners.set(cell, timeline.agent);
        }
      }
      // A typed label's cell is written by its agent only, too.
      for (const op of opsOf(timeline.steps, 'en')) {
        if (op.kind !== 'insert') continue;
        const cell = String(op.target);
        const owner = owners.get(cell);
        expect(owner === undefined || owner === timeline.agent, cell).toBe(
          true
        );
        owners.set(cell, timeline.agent);
      }
    }
    expect(new Set(owners.values())).toEqual(
      new Set(['mara', 'elias', 'noor'])
    );
  });

  it('starts the chart agent after the others and gives it a chart over both blocks', () => {
    const noor = SHEET_TEAM.timelines.find((each) => each.agent === 'noor');
    expect(noor?.startDelayMs ?? 0).toBeGreaterThan(5000);
    const chart = opsOf(noor?.steps ?? [], 'en').find(
      (op) => op.kind === 'chart'
    );
    expect(chart).toMatchObject({ chart: 'column', orientation: 'rows' });
  });

  it('with two agents writes the two blocks and no evaluation or chart', () => {
    const doc = play(SHEET_TEAM, 'en', 2);
    const sheetId = sheetIdAt(doc, 0) as string;
    const cells = readSpreadsheetCells(doc, sheetId);
    expect(cells.A1?.value).toBe('Revenue (k€)');
    expect(cells.A7?.value).toBe('Costs (k€)');
    expect(cells.A13).toBeUndefined();
    expect(readSpreadsheetWorkbook(doc)[0]?.metadata?.drawings ?? []).toEqual(
      []
    );
  });

  it('with three agents links the evaluation to both totals and draws a chart over it', () => {
    const doc = play(SHEET_TEAM, 'de', 3);
    const sheetId = sheetIdAt(doc, 0) as string;
    const cells = readSpreadsheetCells(doc, sheetId);
    expect(cells.B14?.value).toBe('=B5');
    expect(cells.B15?.value).toBe('=B11');
    expect(cells.B16?.value).toBe('=B14-B15');
    expect(cells.A13?.value).toBe('Auswertung (T€)');
    const [drawing] = readSpreadsheetWorkbook(doc)[0]?.metadata?.drawings ?? [];
    expect(drawing?.type).toBe('chart');
    if (drawing?.type !== 'chart') throw new Error('no chart');
    expect(drawing.chart.title).toBe('Umsatz und Kosten je Quartal');
    // Under the evaluation (rows 13 to 16), in the first column and small
    // enough for a phone's three columns, not in a far-away column.
    expect(drawing.from).toMatchObject({ row: 17, column: 0 });
    expect(drawing.width).toBeLessThanOrEqual(360);
    expect(
      drawing.chart.references.every((each) =>
        each.startsWith("'Quartalsplan'!")
      )
    ).toBe(true);
  });
});
