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
    const blocks = [
      'stornos',
      'mail',
      'montage',
      'tasks',
      'pipeline',
      'umsatz',
      'support',
      'roi',
    ];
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
        ids.length === 8 ? '8 Bausteine' : `${ids.length} von 8 Bausteinen`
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
    const blocks = [
      'stornos',
      'montage',
      'pipeline',
      'roi',
      'support',
      'umsatz',
      'projekte',
      'cashflow',
    ];
    const single = new JSDOM(dashboardArtifact('en', 'Test', blocks), {
      runScripts: 'dangerously',
    });
    const doc = single.window.document;
    expect(doc.getElementById('block-kinds')).toBeNull();
    expect(
      doc.getElementById('block-search')?.getAttribute('placeholder')
    ).toBe('Search blocks');
    expect(doc.getElementById('block-count')?.textContent).toBe('8 blocks');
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

  it('stays brand-neutral and names the data kind once in the header', () => {
    const blocks = DASHBOARD_BLOCKS.map((b) => b.id);
    const metric = { labels: ['a'], values: [1], value: '1', note: 'Test' };
    const metrics = Object.fromEntries(
      MODULE_BLOCKS.map((b) => [b.id, metric])
    );
    for (const locale of ['de', 'en'] as const) {
      const html = dashboardArtifact(locale, 'Test', blocks, metrics);
      expect(html).not.toContain('Macro');
      const doc = new JSDOM(html).window.document;
      for (const script of doc.querySelectorAll('script')) script.remove();
      expect(doc.body.textContent).not.toMatch(/macro|demo|offline/i);
      expect(doc.querySelectorAll('header .badge')).toHaveLength(1);
    }
  });

  it('shows count, freshness and version, and marks blocks new since the previous version', () => {
    const mail = { labels: ['Ungelesen'], values: [2], value: '2', note: 'x' };
    const html = dashboardArtifact(
      'de',
      'Test',
      ['mail', 'stornos', 'cashflow'],
      { mail },
      '2026-12-17T21:40:00.000Z',
      { number: 2, previous: ['mail', 'stornos'] }
    );
    const dom = new JSDOM(html, { runScripts: 'dangerously' });
    const doc = dom.window.document;
    expect(doc.querySelector('.lede')?.textContent).toBe(
      '3 Bausteine · Stand 17.12.2026, 22:40 · Version 2'
    );
    expect(
      doc.querySelector('[data-block=mail] .source span')?.textContent
    ).toBe('E-Mail · Stand 17.12., 22:40');
    expect(doc.querySelector('[data-block=mail] .kind')?.textContent).toMatch(
      /^Live-Daten/
    );
    expect(
      doc.querySelector('[data-block=stornos] .kind')?.textContent
    ).toMatch(/^Beispieldaten/);
    expect(
      [...doc.querySelectorAll<HTMLElement>('article[data-new]')].map(
        (tile) => tile.dataset.block
      )
    ).toEqual(['cashflow']);
    expect(doc.getElementById('block-search')).toBeNull();
    dom.window.close();
    const first = new JSDOM(
      dashboardArtifact('en', 'Test', ['stornos'], {}, undefined, {
        number: 1,
      })
    ).window.document;
    expect(first.querySelector('.lede')?.textContent).toBe(
      '1 block · Version 1'
    );
    expect(first.querySelector('article[data-new]')).toBeNull();
  });

  it('shows a dash instead of zero for an unavailable module and groups zero rows', () => {
    const denied = { labels: [], values: [], value: '–', note: 'Kein Zugriff' };
    const tasks = {
      labels: ['Offen', 'Heute', 'Später', 'Erledigt'],
      values: [3, 0, 0, 1],
      value: '4',
      note: 'x',
    };
    const errors: string[] = [];
    const virtualConsole = new VirtualConsole().on('jsdomError', (e) =>
      errors.push(e.message)
    );
    const dom = new JSDOM(
      dashboardArtifact('de', 'Test', ['companies', 'mail', 'tasks'], {
        companies: denied,
        tasks,
      }),
      { runScripts: 'dangerously', virtualConsole }
    );
    const doc = dom.window.document;
    expect(errors).toEqual([]);
    for (const id of ['companies', 'mail']) {
      const tile = doc.querySelector(`[data-block=${id}]`);
      expect(tile?.querySelector('.value')?.textContent).toBe('–');
      expect(tile?.querySelector('.sub')?.textContent).toMatch(
        /^Nicht verfügbar/
      );
      expect(tile?.querySelector('.chart')?.hasAttribute('hidden')).toBe(true);
      expect(tile?.querySelector('.inspect')).toBeNull();
    }
    expect(doc.querySelector('[data-block=companies] .sub')?.textContent).toBe(
      'Nicht verfügbar · Kein Zugriff'
    );
    const rows = [
      ...doc.querySelectorAll<HTMLElement>('#chart-tasks .hrow'),
    ].map((row) => row.dataset.bucket);
    expect(rows).toEqual(['0', '3']);
    expect(doc.querySelector('#chart-tasks .zeros')?.textContent).toBe(
      'Jeweils 0: Heute, Später'
    );
    expect(doc.querySelectorAll('#table-tasks tbody tr')).toHaveLength(4);
    dom.window.close();
  });

  it('writes negative amounts with a typographic minus in the warning colour', () => {
    const dom = new JSDOM(dashboardArtifact('de', 'Test', ['cashflow']), {
      runScripts: 'dangerously',
    });
    const cells = [
      ...dom.window.document.querySelectorAll('#table-cashflow td.num'),
    ];
    const negative = cells.filter((td) => td.classList.contains('neg'));
    expect(negative.length).toBeGreaterThan(0);
    for (const td of negative) expect(td.textContent).toMatch(/^\u2212\d/);
    expect(cells.some((td) => td.textContent?.includes('-'))).toBe(false);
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
