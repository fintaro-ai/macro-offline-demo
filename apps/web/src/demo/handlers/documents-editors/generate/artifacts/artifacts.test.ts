/**
 * The seeded HTML artifacts: each page is self-contained (nothing it loads
 * from anywhere), its script runs in a real DOM and fills its dashboard in
 * both languages, Agents > Artifacts' own query lists exactly these
 * documents with the same ids in both locales, and the Code block gets their
 * bytes and a plain build.
 *
 *   bunx vitest run --project demo src/demo/handlers/documents-editors/generate/artifacts
 */
import { ARTIFACT_FILE_TYPES } from '@app/features/artifacts/core/artifact';
import { clause } from '@app/features/soup/filters/facets/clause';
import {
  compileClause,
  confine,
} from '@app/features/soup/filters/facets/compile';
import { JSDOM, VirtualConsole } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '../../../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../../../seed';
import { DRIVE_ITEMS } from '../../../../seed/storage-drive-projects/catalog';
import { setDemoStore } from '../../../../store/current';
import { ids } from '../../../../store/ids';
import { DemoStore } from '../../../../store/store';
import type { DemoLocale } from '../../../../store/types';
import { loadDemoDomains } from '../../..';
import { documentBlob } from '../../files/storage';
import { HTML_ARTIFACTS } from '.';
import { supportDays } from './support';

const LOCALES: readonly DemoLocale[] = ['de', 'en'];

/**
 * `artifactsQuery()` from `features/artifacts/queries/artifact-source.ts`,
 * built from the same parts: that module also loads UI (icons) the demo test
 * project cannot load.
 */
function artifactsQuery() {
  return {
    params: { sort_method: 'updated_at', limit: 100 },
    body: compileClause(
      confine({
        df: clause.and(
          clause.or(
            ...ARTIFACT_FILE_TYPES.map((type) => clause.eq('fileType', type))
          ),
          clause.eq('isEmailAttachment', false)
        ),
      })
    ),
  };
}
const KEYS = Object.keys(HTML_ARTIFACTS);

/** jsdom's Blob has no `text()`. */
function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** Runs the page's script in its own window and returns the window. */
function render(html: string, width = 1200) {
  const errors: string[] = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error.message));
  virtualConsole.on('error', (message) => errors.push(String(message)));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole,
  });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => width,
  });
  return { dom, document: dom.window.document, errors };
}

describe('HTML artifact pages', () => {
  it('registers one page per Drive html item', () => {
    const seeded = DRIVE_ITEMS.filter((item) => item.fileType === 'html').map(
      (item) => item.key
    );
    expect(seeded.sort()).toEqual([...KEYS].sort());
  });

  for (const key of KEYS) {
    for (const locale of LOCALES) {
      describe(`${key} (${locale})`, () => {
        const html = HTML_ARTIFACTS[key]!(locale);

        it('is a self-contained document', () => {
          expect(html.startsWith('<!doctype html>')).toBe(true);
          expect(html).toContain(`<html lang="${locale}">`);
          expect(html).toContain('<meta charset="utf-8">');
          expect(html).toContain('prefers-color-scheme:dark');
          for (const forbidden of [
            /https?:\/\//i,
            /\/\/[a-z0-9-]+\.[a-z]/i,
            /<link\b/i,
            /<iframe\b/i,
            /<img\b/i,
            /\bsrc\s*=/i,
            /\bhref\s*=/i,
            /@import/i,
            /url\(/i,
            /\bfetch\s*\(/,
            /XMLHttpRequest/,
            /WebSocket/,
            /\bimport\s*\(/,
          ]) {
            expect(html, String(forbidden)).not.toMatch(forbidden);
          }
          expect(html.match(/<script>/g)).toHaveLength(1);
        });

        it('renders its dashboard without errors', () => {
          const { dom, document, errors } = render(html);
          expect(errors).toEqual([]);
          expect(document.title.length).toBeGreaterThan(3);
          const tiles = [...document.querySelectorAll('.tile .value')];
          expect(tiles.length).toBeGreaterThanOrEqual(4);
          for (const tile of tiles) {
            expect(tile.textContent?.trim(), tile.id).not.toBe('');
            expect(tile.textContent).not.toMatch(/NaN|undefined|Infinity/);
          }
          const charts = [...document.querySelectorAll('.chart')];
          expect(charts.length).toBeGreaterThanOrEqual(1);
          for (const chart of charts) {
            expect(chart.innerHTML, chart.id).not.toBe('');
            expect(chart.innerHTML).not.toMatch(/NaN|undefined/);
          }
          expect(document.body.textContent).not.toMatch(/NaN|undefined/);
          // Every German page formats numbers the German way.
          const text = tiles.map((tile) => tile.textContent).join(' ');
          if (locale === 'de' && /€/.test(text)) expect(text).toMatch(/\d\s€/);
          if (locale === 'en' && /€/.test(text)) expect(text).toMatch(/€\d/);
          dom.window.close();
        });

        it('keeps working when its filters and inputs change', () => {
          const { dom, document, errors } = render(html, 380);
          for (const chip of document.querySelectorAll<HTMLButtonElement>(
            '.chip'
          )) {
            chip.click();
            expect(chip.getAttribute('aria-pressed')).toBe('true');
          }
          for (const input of document.querySelectorAll<HTMLInputElement>(
            'input[type=range]'
          )) {
            input.value = input.max;
            input.dispatchEvent(new dom.window.Event('input'));
            input.value = input.min;
            input.dispatchEvent(new dom.window.Event('input'));
          }
          for (const box of document.querySelectorAll<HTMLInputElement>(
            'input[type=checkbox]'
          )) {
            box.click();
          }
          for (const select of document.querySelectorAll<HTMLSelectElement>(
            'select'
          )) {
            select.value = select.options[1]!.value;
            select.dispatchEvent(new dom.window.Event('change'));
          }
          expect(errors).toEqual([]);
          expect(document.body.textContent).not.toMatch(/NaN|undefined/);
          dom.window.close();
        });
      });
    }
  }

  it('filters the pipeline by owner', () => {
    const { dom, document } = render(
      HTML_ARTIFACTS['artefakt-pipeline']!('en')
    );
    const rows = () => document.querySelectorAll('#deals tr').length;
    const all = rows();
    document
      .querySelector<HTMLButtonElement>('#owner [data-value="jonas"]')!
      .click();
    expect(rows()).toBeLessThan(all);
    expect(document.querySelector('#deals')!.textContent).toContain(
      'Bergwerk Outdoor GmbH'
    );
    expect(document.querySelector('#deals')!.textContent).not.toContain(
      'Donautal'
    );
    dom.window.close();
  });

  it('agrees with the Drive ticket statistics', () => {
    const days = supportDays();
    // November 2026 has 21 working days; none of them falls on a weekend.
    expect(days).toHaveLength(21);
    for (const { day } of days) {
      expect([0, 6]).not.toContain(new Date(2026, 10, day).getDay());
    }
    const { dom, document } = render(
      HTML_ARTIFACTS['artefakt-support-kpis']!('en')
    );
    const created = days.reduce((sum, day) => sum + day.created, 0);
    expect(document.querySelector('#t-new')!.textContent).toBe(
      created.toLocaleString('en-US')
    );
    dom.window.close();
  });
});

describe('Agents > Artifacts over the demo backend', () => {
  beforeAll(async () => {
    for (const failures of await Promise.all([
      loadDemoSeeds(),
      loadDemoDomains(),
    ])) {
      expect(
        failures.filter(({ module }) =>
          /storage-drive-projects|documents-editors|ai-agents/.test(module)
        )
      ).toEqual([]);
    }
  }, 120_000);

  const request = (path: string, init?: RequestInit) =>
    handleDemoRequest(new Request(`https://demo.invalid${path}`, init));

  for (const locale of LOCALES) {
    it(`lists the seeded artifacts and serves them (${locale})`, async () => {
      const store = new DemoStore(locale);
      const world = seedWorld(locale, new Date());
      await store.load({
        locale,
        version: world.version,
        seed: () => world,
        hooks: [],
      });
      setDemoStore(store);

      const { params, body } = artifactsQuery();
      const response = await request('/dss/items/soup/ast', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, ...params }),
      });
      expect(response.status, await response.clone().text()).toBe(200);
      const page = (await response.json()) as {
        items: {
          tag: string;
          data: { id: string; name: string; fileType?: string };
        }[];
      };
      expect(page.items.every((item) => item.tag === 'document')).toBe(true);
      expect(page.items.every((item) => item.data.fileType === 'html')).toBe(
        true
      );
      const expected = KEYS.map((key) => ids.uuid(`doc:${key}`));
      expect(page.items.map((item) => item.data.id).sort()).toEqual(
        [...expected].sort()
      );
      // Newest first: the pipeline was updated most recently.
      expect(page.items[0]!.data.id).toBe(ids.uuid('doc:artefakt-pipeline'));

      for (const key of KEYS) {
        const blob = await documentBlob(store, ids.uuid(`doc:${key}`));
        expect(await readText(blob!)).toBe(HTML_ARTIFACTS[key]!(locale));
      }

      const build = await request(
        `/agent-harness/documents/${expected[0]}/build`
      );
      expect(await build.json()).toMatchObject({ status: 'plain' });
      // Seeding the whole world takes several seconds under load.
    }, 120_000);
  }
});
