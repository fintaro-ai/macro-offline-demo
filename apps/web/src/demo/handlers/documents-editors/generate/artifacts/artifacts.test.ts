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
import { DEALS } from './pipeline';
import { POLL_ELIGIBLE, POLL_OPTIONS } from './poll';
import { pipelineByRegion, REGIONS } from './regions';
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

describe('Bar chart dashboard (regions)', () => {
  const key = 'artefakt-regionen';

  for (const locale of LOCALES) {
    it(`switches the metric and the region (${locale})`, () => {
      const { dom, document, errors } = render(HTML_ARTIFACTS[key]!(locale));
      const chart = () => document.querySelector('#monthly')!.innerHTML;
      const title = () => document.querySelector('#chart-title')!.textContent;
      const revenueChart = chart();
      const revenueTitle = title();
      expect(revenueChart).toContain('data-tip');
      // One stacked segment per region and month.
      expect(document.querySelectorAll('#monthly .seg')).toHaveLength(
        REGIONS.length * 12
      );

      document
        .querySelector<HTMLButtonElement>('#metric [data-value="deals"]')!
        .click();
      expect(chart()).not.toBe(revenueChart);
      expect(title()).not.toBe(revenueTitle);
      expect(
        document
          .querySelector('#metric [data-value="deals"]')!
          .getAttribute('aria-pressed')
      ).toBe('true');
      expect(
        document
          .querySelector('#metric [data-value="revenue"]')!
          .getAttribute('aria-pressed')
      ).toBe('false');

      const allRows = document.querySelectorAll('#table tr').length;
      expect(allRows).toBe(REGIONS.length);
      expect(document.querySelectorAll('#table-foot tr')).toHaveLength(1);
      document
        .querySelector<HTMLButtonElement>('#region [data-value="nord"]')!
        .click();
      expect(document.querySelectorAll('#table tr')).toHaveLength(1);
      expect(document.querySelectorAll('#table-foot tr')).toHaveLength(0);
      expect(document.querySelectorAll('#monthly .seg').length).toBeLessThan(
        REGIONS.length * 12
      );
      expect(errors).toEqual([]);
      expect(document.body.textContent).not.toMatch(/NaN|undefined/);
      dom.window.close();
    });
  }

  it('counts the open deals of the sales pipeline', () => {
    const pipeline = pipelineByRegion();
    const total = Object.values(pipeline).reduce(
      (sum, region) => sum + region.count,
      0
    );
    expect(total).toBe(DEALS.length);
    const { dom, document } = render(HTML_ARTIFACTS[key]!('en'));
    expect(document.querySelector('#t-deals')!.textContent).toBe(String(total));
    dom.window.close();
  });
});

describe('Poll', () => {
  const key = 'artefakt-umfrage';
  const seeded = POLL_OPTIONS.reduce((sum, option) => sum + option.votes, 0);

  for (const locale of LOCALES) {
    it(`counts one vote per visit and resets (${locale})`, () => {
      const { dom, document, errors } = render(HTML_ARTIFACTS[key]!(locale));
      const votes = () => document.querySelector('#t-votes')!.textContent;
      const options = () => [
        ...document.querySelectorAll<HTMLButtonElement>('#opts .opt'),
      ];
      const fill = (index: number) =>
        parseFloat(
          options()[index]!.querySelector<HTMLElement>('.fill')!.style.width
        );
      const chart = () => document.querySelector('#chart')!.innerHTML;

      // The page's first draw ran before the test fixed the frame's width, so
      // draw once at that width and compare from there.
      options()[0]!.click();
      document.querySelector<HTMLButtonElement>('#reset')!.click();

      expect(options()).toHaveLength(POLL_OPTIONS.length);
      expect(votes()).toBe(String(seeded));
      expect(document.querySelector('#t-open')!.textContent).toBe(
        String(POLL_ELIGIBLE - seeded)
      );
      expect(
        document.querySelector<HTMLButtonElement>('#reset')!.disabled
      ).toBe(true);
      expect(options().every((option) => !option.disabled)).toBe(true);

      // Berlin is the third option; voting for it raises its bar.
      const berlin = 2;
      const barBefore = fill(berlin);
      const chartBefore = chart();
      const percentBefore =
        options()[berlin]!.querySelector('.pct')!.textContent;
      options()[berlin]!.click();
      expect(votes()).toBe(String(seeded + 1));
      expect(fill(berlin)).toBeGreaterThan(barBefore);
      expect(options()[berlin]!.querySelector('.pct')!.textContent).not.toBe(
        percentBefore
      );
      expect(options()[berlin]!.getAttribute('aria-checked')).toBe('true');
      expect(chart()).not.toBe(chartBefore);
      expect(document.querySelector('#status')!.textContent).not.toBe('');
      // One vote per visit: every option is locked, a second click counts nothing.
      expect(options().every((option) => option.disabled)).toBe(true);
      options()[0]!.click();
      expect(votes()).toBe(String(seeded + 1));
      expect(
        document.querySelector<HTMLButtonElement>('#reset')!.disabled
      ).toBe(false);

      // The shares add up to the whole.
      const shares = options().map((option) =>
        parseFloat(option.querySelector<HTMLElement>('.fill')!.style.width)
      );
      expect(shares.reduce((a, b) => a + b, 0)).toBeGreaterThan(99.5);
      expect(shares.reduce((a, b) => a + b, 0)).toBeLessThan(100.5);

      document.querySelector<HTMLButtonElement>('#reset')!.click();
      expect(votes()).toBe(String(seeded));
      expect(fill(berlin)).toBe(barBefore);
      expect(chart()).toBe(chartBefore);
      expect(options().every((option) => !option.disabled)).toBe(true);
      expect(errors).toEqual([]);
      expect(document.body.textContent).not.toMatch(/NaN|undefined/);
      dom.window.close();
    });
  }

  it('addresses the team formally in German', () => {
    const html = HTML_ARTIFACTS[key]!('de');
    expect(html).toContain('Ihre Stimme');
    expect(html).toContain('wählen Sie');
    expect(html).not.toMatch(/\b(deine|dein|du)\b/i);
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
