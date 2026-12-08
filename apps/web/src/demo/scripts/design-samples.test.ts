/**
 * The shipped design samples open in Macro's own engines (the wasm the
 * Photoshop, Illustrator and Figma blocks run) in both languages, with the
 * layers, artboards and screens `design-samples.ts` builds, under the size
 * the demo allows a sample.
 *
 *   bunx vitest run --project demo src/demo/scripts/design-samples.test.ts
 */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as ai from '../../lib/core/ai-engine/wasm/ai_engine.js';
import * as fig from '../../lib/core/fig-engine/wasm/fig_engine.js';
import * as psd from '../../lib/core/psd-engine/wasm/psd_engine.js';

const SRC = join(__dirname, '../..');
const ASSETS = join(SRC, 'demo/assets/documents-editors');
const MAX_BYTES = 400 * 1024;

const asset = (name: string) => {
  const path = join(ASSETS, name);
  expect(statSync(path).size).toBeLessThan(MAX_BYTES);
  return new Uint8Array(readFileSync(path));
};

beforeAll(() => {
  const wasm = (path: string) => readFileSync(join(SRC, 'lib/core', path));
  psd.initSync({ module: wasm('psd-engine/wasm/psd_engine_bg.wasm') });
  ai.initSync({ module: wasm('ai-engine/wasm/ai_engine_bg.wasm') });
  fig.initSync({ module: wasm('fig-engine/wasm/fig_engine_bg.wasm') });
});

describe.each([
  ['de', 'Ihre Software. Aus den Alpen.', 'Farben', 'Lieferungen'],
  ['en', 'Your software. From the Alps.', 'Colours', 'Deliveries'],
] as const)('design samples (%s)', (locale, headline, colors, list) => {
  it('opens the banner as a layered Photoshop document', () => {
    const file = new psd.PsdFile(asset(`messebanner-hannover.${locale}.psd`));
    const summary = JSON.parse(file.summary());
    expect([summary.width, summary.height]).toEqual([1500, 600]);
    const layers = JSON.parse(file.layers()) as {
      kind: string;
      name: string;
    }[];
    const kinds = new Set(layers.map((layer) => layer.kind));
    expect(kinds).toEqual(new Set(['pixel', 'group', 'fill', 'shape', 'text']));
    expect(layers.filter((layer) => layer.kind === 'group')).toHaveLength(5);
    expect(file.describe()).toContain(headline);
    expect(JSON.parse(file.warnings())).toEqual([]);
    file.free();
  });

  it('opens the logo sheet as an Illustrator file with three artboards', () => {
    const file = new ai.AiFile(asset(`logo-bogen-2027.${locale}.ai`));
    const summary = JSON.parse(file.summary()) as {
      artboards: { name: string }[];
    };
    expect(summary.artboards.map((board) => board.name)).toEqual([
      'Logo',
      colors,
      'Icon',
    ]);
    const rows = JSON.parse(file.rows()) as { kind: string }[];
    expect(rows.filter((row) => row.kind === 'layer')).toHaveLength(3);
    expect(file.describe()).toContain('Alpenblick');
    file.free();
  });

  it('opens the app file as a Figma file with three screens', () => {
    const file = new fig.FigFile(asset(`kundenportal-app.${locale}.fig`));
    file.openPage(0);
    const screens = JSON.parse(file.layers(0, null)) as {
      name: string;
      type: string;
      childCount: number;
    }[];
    expect(screens.map((screen) => screen.type)).toEqual([
      'FRAME',
      'FRAME',
      'FRAME',
    ]);
    expect(screens.map((screen) => screen.name)).toContain(list);
    for (const screen of screens) expect(screen.childCount).toBeGreaterThan(10);
    file.free();
  });
});
