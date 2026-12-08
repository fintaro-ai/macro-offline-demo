import { describe, expect, it } from 'vitest';
import {
  type BlockNode,
  createEvaluator,
  mergeStatements,
  parseProgram,
  rootInfo,
  setRoot,
  toolCalls,
} from './program';

const PROGRAM = [
  'root = Dashboard("Guten Tag", [k_pipeline, t_volumen, l_termine], "Übersicht")',
  'pl = Query("pipeline", {}, {rows: [], gewichtet: 0, ziel: 0})',
  'te = Query("termine_heute", {}, {rows: []})',
  'k_pipeline = Kennzahl("Gewichtete Pipeline", pl.gewichtet, "€", "Ziel: " + pl.ziel + " €", pl.gewichtet >= pl.ziel ? "auf" : "ab", "m")',
  't_volumen = Tabelle("Volumen", pl.rows, ["kunde", "volumen"], ["Kunde", "Volumen"], [null, "€"], "l")',
  'l_termine = Liste("Heute", te.rows, "titel", "ort", null, "zeit", "m")',
  'b_projekt = Fortschritt("Nordlicht", 58, "Go-live " + "15.01.", "gelb", "m")',
].join('\n');

const PIPELINE = {
  rows: [
    { kunde: 'A', volumen: 10 },
    { kunde: 'B', volumen: 20 },
  ],
  gewichtet: 3_900_000,
  ziel: 5_000_000,
};

describe('dashboard programs', () => {
  it('parses every statement without errors', () => {
    const program = parseProgram(PROGRAM);
    expect(program.errors).toEqual([]);
    expect(program.statements.map((s) => s.name)).toContain('k_pipeline');
  });

  it('evaluates blocks against tool data, with fallbacks while loading', () => {
    const program = parseProgram(PROGRAM);
    const loaded = createEvaluator(program, {
      query: (call, fallback) =>
        call.tool === 'pipeline' ? PIPELINE : fallback,
    });
    const root = loaded.statement('root') as BlockNode;
    expect(root.name).toBe('Dashboard');
    const tiles = root.props.kacheln as BlockNode[];
    expect(tiles.map((t) => t.key)).toEqual([
      'k_pipeline',
      't_volumen',
      'l_termine',
    ]);
    expect(tiles[0]!.props).toMatchObject({
      wert: 3_900_000,
      hinweis: 'Ziel: 5000000 €',
      trend: 'ab',
      breite: 'm',
    });
    expect(tiles[2]!.props.daten).toEqual([]);
  });

  it('reads a field of every row', () => {
    const program = parseProgram(
      'root = Dashboard("x", [b])\nb = Balken("t", pl.rows.kunde, pl.rows.volumen)\npl = Query("pipeline", {}, {rows: []})'
    );
    const ev = createEvaluator(program, { query: () => PIPELINE });
    const b = ev.statement('b') as BlockNode;
    expect(b.props.beschriftungen).toEqual(['A', 'B']);
    expect(b.props.werte).toEqual([10, 20]);
  });

  it('lists tool calls once', () => {
    expect(toolCalls(parseProgram(PROGRAM)).map((c) => c.tool)).toEqual([
      'pipeline',
      'termine_heute',
    ]);
  });

  it('skips an unfinished last statement', () => {
    const partial = PROGRAM.slice(0, PROGRAM.indexOf('"Heute", te.rows'));
    const program = parseProgram(partial);
    expect(program.errors.map((e) => e.code)).toEqual(['parse-failed']);
    expect(
      program.statements.find((s) => s.name === 'root')?.expr
    ).toBeTruthy();
  });

  it('reports unknown components and a missing root', () => {
    const program = parseProgram('a = Karte("x")');
    expect(program.errors.map((e) => e.code).sort()).toEqual([
      'no-root',
      'unknown-component',
    ]);
  });

  it('reads and rewrites the tile order', () => {
    expect(rootInfo(PROGRAM)?.ids).toEqual([
      'k_pipeline',
      't_volumen',
      'l_termine',
    ]);
    const moved = setRoot(PROGRAM, ['l_termine', 'k_pipeline']);
    expect(rootInfo(moved)).toEqual({
      titel: 'Guten Tag',
      ids: ['l_termine', 'k_pipeline'],
      untertitel: 'Übersicht',
    });
  });

  it('merges changed statements in place and appends new ones', () => {
    const merged = mergeStatements(
      'root = Dashboard("x", [a])\na = Notiz("A", "1")',
      'a = Notiz("A", "2")\nb = Notiz("B", "3")'
    );
    expect(merged).toBe(
      'root = Dashboard("x", [a])\na = Notiz("A", "2")\nb = Notiz("B", "3")'
    );
  });
});
