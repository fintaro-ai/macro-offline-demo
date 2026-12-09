/**
 * The code scenes: the plan writes exactly the module it describes in both
 * languages (every place the agent goes to or selects exists), the scripted
 * run output is what that module really prints when run (the test runs it),
 * the first run fails on the two checks the bug breaks and the second passes,
 * and the scenes register with the gallery's data.
 */
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { LIVE_SCENES, liveSceneCards } from '../../registry';
import type { LiveLocale } from '../../types';
import { pickText } from '../../types';
import { CODE_PARALLEL } from './code-parallel.scene';
import { CODE_SINGLE } from './code-single.scene';
import {
  BUGGY_COMPARE,
  discountSource,
  FIXED_COMPARE,
} from './discount-source';
import {
  CODE_PARALLEL_DOCS_AGENTS,
  CODE_PARALLEL_DOCS_FILE,
  CODE_PARALLEL_FILE_ID,
  CODE_SINGLE_FILE_ID,
} from './ids';
import { replayAgent } from './replay';

// Loading the TypeScript compiler for the run is slow on a loaded machine.
vi.setConfig({ testTimeout: 30_000 });

const LOCALES: LiveLocale[] = ['de', 'en'];

/** Runs a TypeScript module and returns what it printed, line by line. */
function runModule(source: string): string[] {
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const printed: string[] = [];
  const consoleLike = { log: (line: string) => printed.push(line) };
  new Function('exports', 'console', js)({}, consoleLike);
  return printed;
}

describe('the discount module', () => {
  for (const locale of LOCALES) {
    it(`prints a failing run with the bug and a passing one with the fix (${locale})`, () => {
      const failed = runModule(discountSource(BUGGY_COMPARE)[locale]);
      expect(failed.filter((line) => line.startsWith('FAIL'))).toHaveLength(2);
      const passed = runModule(discountSource(FIXED_COMPARE)[locale]);
      expect(passed.every((line) => line.startsWith('ok'))).toBe(true);
      expect(passed).toHaveLength(5);
    });
  }
});

describe('code-single', () => {
  for (const locale of LOCALES) {
    it(`writes the module, fails, fixes the line and passes (${locale})`, () => {
      const replay = replayAgent(CODE_SINGLE, 'mara', locale);
      expect(replay.misses).toEqual([]);
      expect(replay.text).toBe(discountSource(FIXED_COMPARE)[locale]);
      expect(replay.text).not.toContain(BUGGY_COMPARE);

      const [running, failed, runningAgain, passed] = replay.panels;
      expect(running?.panel.state).toBe('running');
      expect(failed?.panel.state).toBe('failed');
      expect(runningAgain?.panel.state).toBe('running');
      expect(passed?.panel.state).toBe('passed');

      // The panels show what the file at that moment really printed.
      const output = (lines: { text: string }[]) =>
        lines.map((line) => line.text).slice(1);
      const failedOutput = runModule(discountSource(BUGGY_COMPARE)[locale]);
      expect(failed?.text).toContain(BUGGY_COMPARE);
      expect(output(failed?.panel.lines ?? []).slice(0, -1)).toEqual(
        failedOutput
      );
      expect(passed?.text).toContain(FIXED_COMPARE);
      expect(output(passed?.panel.lines ?? []).slice(0, -1)).toEqual(
        runModule(discountSource(FIXED_COMPARE)[locale])
      );
    });
  }

  it('creates its file as a typescript file named in both languages', () => {
    expect(CODE_SINGLE.file.id).toBe(CODE_SINGLE_FILE_ID);
    expect(CODE_SINGLE.file.fileType).toBe('ts');
    expect(CODE_SINGLE.file.route({ touch: true })).toBe(
      `/code/${CODE_SINGLE_FILE_ID}`
    );
    expect(CODE_SINGLE.file.route({ touch: false })).toBe(
      `/drive/code/${CODE_SINGLE_FILE_ID}`
    );
  });
});

describe('code-parallel', () => {
  for (const locale of LOCALES) {
    it(`Mara writes the passing module while Jonas writes the note (${locale})`, () => {
      const replay = replayAgent(CODE_PARALLEL, 'mara', locale);
      expect(replay.misses).toEqual([]);
      expect(replay.text).toBe(discountSource(FIXED_COMPARE)[locale]);
      expect(replay.panels.at(-1)?.panel.state).toBe('passed');
    });
  }

  it('gives the documentation to Jonas only, and the code to the others', () => {
    expect(CODE_PARALLEL_DOCS_AGENTS).toEqual(['jonas']);
    const agents = CODE_PARALLEL.agents.map((agent) => agent.id);
    expect(agents).toEqual(['mara', 'jonas']);
    expect(CODE_PARALLEL.parallel).toBe(true);
    expect(CODE_PARALLEL.minAgents).toBe(2);
  });

  it('opens two panes on a desktop and the code alone on a phone', () => {
    expect(CODE_PARALLEL.file.id).toBe(CODE_PARALLEL_FILE_ID);
    expect(CODE_PARALLEL.file.route({ touch: false })).toContain('/~/md/');
    expect(CODE_PARALLEL.file.route({ touch: true })).toBe(
      `/code/${CODE_PARALLEL_FILE_ID}`
    );
    expect(CODE_PARALLEL_DOCS_FILE.route({ touch: false })).toContain('/md/');
  });

  it('starts Jonas after Mara, so both are visibly at work together', () => {
    const jonas = CODE_PARALLEL.timelines.find(
      (timeline) => timeline.agent === 'jonas'
    );
    expect(jonas?.startDelayMs).toBeGreaterThan(0);
  });
});

describe('registration', () => {
  it('lists both code scenes with titles in both languages', () => {
    const ids = LIVE_SCENES.map((scene) => scene.id);
    expect(ids).toContain('code-single');
    expect(ids).toContain('code-parallel');
    const cards = liveSceneCards();
    for (const id of ['code-single', 'code-parallel']) {
      const card = cards.find((each) => each.id === id);
      expect(card?.kind).toBe('code');
    }
    expect(cards.find((card) => card.id === 'code-parallel')?.parallel).toBe(
      true
    );
  });

  it('writes the same names to both languages', () => {
    for (const scene of [CODE_SINGLE, CODE_PARALLEL]) {
      for (const locale of LOCALES) {
        expect(pickText(scene.file.name, locale).length).toBeGreaterThan(0);
      }
    }
  });
});
