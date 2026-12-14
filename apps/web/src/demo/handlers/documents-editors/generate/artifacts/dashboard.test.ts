import { JSDOM, VirtualConsole } from 'jsdom';
import { describe, expect, it } from 'vitest';
import {
  currentCategory,
  metricDifference,
} from '../../../../my-dashboards/comparison';
import { DASHBOARD_BLOCKS, dashboardArtifact } from './dashboard';
import { MODULE_BLOCKS } from './dashboard-catalog';

describe('Composed Macro HTML dashboard', () => {
  for (const locale of ['de', 'en'] as const) {
    it(`renders all blocks in the chosen order and toggles only one chart (${locale})`, () => {
      const blocks = DASHBOARD_BLOCKS.map((b) => b.id).reverse();
      const values = Object.fromEntries(
        MODULE_BLOCKS.map((b) => [
          b.id,
          { labels: ['a', 'b'], values: [3, 1], value: '4', note: 'Test' },
        ])
      );
      const html = dashboardArtifact(locale, 'Test', blocks, values);
      expect(html).not.toMatch(
        /https?:|<iframe|\bsrc\s*=|@import|\bfetch\s*\(/i
      );
      const errors: string[] = [];
      const virtualConsole = new VirtualConsole().on('jsdomError', (e) =>
        errors.push(e.message)
      );
      const dom = new JSDOM(html, {
        runScripts: 'dangerously',
        virtualConsole,
      });
      const doc = dom.window.document;
      expect(errors).toEqual([]);
      const cards = [...doc.querySelectorAll('article')];
      expect(cards.map((card) => card.dataset.block)).toEqual(blocks);
      for (const card of cards) {
        expect(card.querySelector('.chart svg, .chart .hbars')).toBeTruthy();
        expect(card.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
        expect(card.querySelector('tbody tr')).toBeTruthy();
      }
      doc
        .querySelector<HTMLButtonElement>('#view-montage [data-value=table]')
        ?.click();
      expect(doc.getElementById('table-montage')?.hidden).toBe(false);
      expect(doc.getElementById('chart-montage')?.hidden).toBe(true);
      expect(doc.getElementById('chart-stornos')?.hidden).toBe(false);
      expect(doc.querySelectorAll('#table-montage tbody tr')).toHaveLength(8);
      expect(
        doc.querySelector('[data-block=montage] .value')?.textContent
      ).toMatch(/227/);
      expect(
        doc.querySelector('[data-block=montage] .legend')?.textContent
      ).toMatch(/1[.,]087.*860/);
      expect(
        [...doc.querySelectorAll('#table-stornos tbody tr td.num')].map((td) =>
          Number(td.textContent)
        )
      ).toEqual([14, 17, 13, 15, 18, 11]);
      doc
        .querySelector<HTMLButtonElement>('#view-montage [data-value=chart]')
        ?.click();
      expect(doc.getElementById('chart-montage')?.hidden).toBe(false);
      expect(errors).toEqual([]);
      dom.window.close();
    });
  }

  it('filters cards and shortcuts together without losing the selected table', () => {
    const blocks = ['stornos', 'mail', 'montage', 'tasks', 'pipeline'];
    const metric = { labels: ['A'], values: [1], value: '1', note: 'Test' };
    const html = dashboardArtifact('de', 'Test', blocks, {
      mail: metric,
      tasks: metric,
    });
    const dom = new JSDOM(html, { runScripts: 'dangerously' });
    const doc = dom.window.document;
    const visible = (ids: string[]) => {
      const tiles = doc.querySelectorAll<HTMLElement>('article:not([hidden])');
      const jumps = doc.querySelectorAll<HTMLElement>(
        '[data-jump]:not([hidden])'
      );
      expect([...tiles].map((e) => e.dataset.block)).toEqual(ids);
      expect([...jumps].map((e) => e.dataset.jump)).toEqual(ids);
      expect(doc.getElementById('block-count')?.textContent).toBe(
        `${ids.length} / 5`
      );
    };
    const search = doc.querySelector<HTMLInputElement>('#block-search')!;
    const setQuery = (text: string) => {
      search.value = text;
      search.dispatchEvent(new dom.window.Event('input'));
    };
    visible(blocks);
    doc
      .querySelector<HTMLButtonElement>('#view-mail [data-value=table]')
      ?.click();
    doc
      .querySelector<HTMLButtonElement>('#block-kinds [data-value=module]')
      ?.click();
    visible(['mail', 'tasks']);
    setQuery('  MAIL ');
    visible(['mail']);
    doc
      .querySelector<HTMLButtonElement>('#block-kinds [data-value=example]')
      ?.click();
    visible([]);
    expect(doc.getElementById('block-empty')?.hidden).toBe(false);
    doc.getElementById('block-reset')?.click();
    expect(doc.activeElement).toBe(search);
    expect(search.value).toBe('');
    expect(doc.getElementById('block-empty')?.hidden).toBe(true);
    expect(doc.getElementById('table-mail')?.hidden).toBe(false);
    visible(blocks);
    dom.window.close();
  });

  it('only offers relevant filters on compact or single-source dashboards', () => {
    const blocks = ['stornos', 'montage', 'pipeline', 'roi', 'support'];
    const single = new JSDOM(dashboardArtifact('en', 'Test', blocks), {
      runScripts: 'dangerously',
    });
    const doc = single.window.document;
    expect(doc.getElementById('block-kinds')).toBeNull();
    expect(
      doc.getElementById('block-search')?.getAttribute('placeholder')
    ).toBe('Search blocks');
    expect(doc.getElementById('block-count')?.textContent).toBe('5 / 5');
    single.window.close();
    const compact = new JSDOM(dashboardArtifact('en', 'Test', blocks.slice(1)));
    expect(compact.window.document.getElementById('block-search')).toBeNull();
    compact.window.close();
  });

  it('keeps the title as text and leaves unselected data out of the artifact', () => {
    const title = '</title><script>1</script><img src=x>';
    const html = dashboardArtifact('de', title, [
      'stornos',
      'unknown',
      'stornos',
    ]);
    const dom = new JSDOM(html);
    const doc = dom.window.document;
    expect(doc.title).toBe(title);
    expect(doc.querySelector('h1')?.textContent).toBe(title);
    expect(doc.querySelectorAll('script')).toHaveLength(1);
    expect(doc.querySelector('img')).toBeNull();
    expect(doc.querySelectorAll('article')).toHaveLength(1);
    expect(html).not.toContain('Filiale A');
    dom.window.close();
  });
});

it('compares record categories across language and date changes without modifying snapshots', () => {
  const mail = {
    labels: ['Ungelesen', 'Gelesen'],
    values: [8, 7],
    value: '15',
    note: '',
  };
  const en = { ...mail, labels: ['Unread', 'Read'] };
  expect(currentCategory('mail', mail, en, 0)).toEqual(0);
  expect(metricDifference('mail', mail, en)).toBeUndefined();
  expect(metricDifference('mail', mail, { ...en, values: [7, 8] })).toEqual({
    category: 'Unread',
    before: 8,
    now: 7,
  });
  const dated = { ...mail, labels: ['31.12.', '01.01.'] };
  const next = { ...en, labels: ['01/01', '02/01'] };
  expect(currentCategory('calendar', dated, next, 1)).toEqual(0);
  expect(currentCategory('calendar', dated, next, 0)).toEqual(-1);
  expect(metricDifference('calendar', dated, next)).toEqual('period');
  expect(
    metricDifference('calendar', dated, { ...next, labels: ['31/12', '01/01'] })
  ).toBeUndefined();
});
