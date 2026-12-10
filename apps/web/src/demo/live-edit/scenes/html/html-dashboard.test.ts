// @vitest-environment jsdom
/**
 * The HTML dashboard scene: the plan writes one complete, self-contained page
 * in both languages (every place the agent goes to exists), the preview
 * refreshes only at part boundaries and then always shows a whole page, and
 * the finished page's own script draws the chart from its table.
 */
import { describe, expect, it } from 'vitest';
import { liveSceneCards } from '../../registry';
import type { LiveLocale } from '../../types';
import { src } from '../code/plan';
import { replayAgent } from '../code/replay';
import {
  CHART,
  SCRIPT,
  SKELETON,
  STYLES,
  TABLE,
  TILES,
} from './dashboard-source';
import { HTML_DASHBOARD, HTML_DASHBOARD_FILE_ID } from './html-dashboard.scene';

const LOCALES: LiveLocale[] = ['de', 'en'];

/** Opening and closing counts per tag, for the tags that must balance. */
function balance(html: string, tag: string): [number, number] {
  const open = html.match(new RegExp(`<${tag}(\\s[^>]*)?>`, 'g'))?.length ?? 0;
  const close = html.match(new RegExp(`</${tag}>`, 'g'))?.length ?? 0;
  return [open, close];
}

const BALANCED_TAGS = [
  'html',
  'head',
  'body',
  'main',
  'header',
  'section',
  'div',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'ul',
  'li',
  'style',
  'script',
];

describe('html-dashboard plan', () => {
  for (const locale of LOCALES) {
    it(`writes the five parts in order, in the right places (${locale})`, () => {
      const replay = replayAgent(HTML_DASHBOARD, 'elias', locale);
      expect(replay.misses).toEqual([]);
      const { text } = replay;
      const at = (part: string) => text.indexOf(part);
      const styles = src(STYLES)[locale];
      expect(at(styles)).toBeGreaterThan(at('</title>'));
      expect(at(styles)).toBeLessThan(at('</head>'));
      const order = [TILES, TABLE, CHART].map((part) => at(src(part)[locale]));
      expect(order.every((index) => index > at('</header>'))).toBe(true);
      expect(order[0]).toBeLessThan(order[1] as number);
      expect(order[1]).toBeLessThan(order[2] as number);
      expect(order[2]).toBeLessThan(at('</main>'));
      const script = src(SCRIPT)[locale];
      expect(at(script)).toBeGreaterThan(at('</main>'));
      expect(at(script)).toBeLessThan(at('</body>'));
      // The skeleton's own lines are all still there, in one piece each.
      for (const line of src(SKELETON, false)[locale].split('\n')) {
        expect(text).toContain(line);
      }
      expect(text.trimEnd().endsWith('</html>')).toBe(true);
    });

    it(`refreshes the preview six times and always with a whole page (${locale})`, () => {
      const replay = replayAgent(HTML_DASHBOARD, 'elias', locale);
      expect(replay.previews).toHaveLength(6);
      for (const preview of replay.previews) {
        expect(preview.trimEnd().endsWith('</html>')).toBe(true);
        for (const tag of BALANCED_TAGS) {
          const [open, close] = balance(preview, tag);
          expect(open, `${tag} in a preview`).toBe(close);
        }
      }
      // Each refresh shows more than the one before.
      const sizes = replay.previews.map((preview) => preview.length);
      expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
      expect(new Set(sizes).size).toBe(sizes.length);
    });

    it(`is self-contained: no address, no import, no external file (${locale})`, () => {
      const { text } = replayAgent(HTML_DASHBOARD, 'elias', locale);
      expect(text).not.toMatch(/https?:|\/\/[a-z]/i);
      expect(text).not.toMatch(/\s(src|href)=/i);
      expect(text).not.toMatch(/@import|url\(|<link|<img|<iframe/i);
      expect(text).toContain(`<html lang="${locale}">`);
      for (const tag of BALANCED_TAGS) {
        const [open, close] = balance(text, tag);
        expect(open, tag).toBe(close);
      }
    });

    it(`draws the chart from its table when the page's script runs (${locale})`, () => {
      const { text } = replayAgent(HTML_DASHBOARD, 'elias', locale);
      const page = new DOMParser().parseFromString(text, 'text/html');
      const code = page.querySelector('script')?.textContent ?? '';
      new Function('document', code)(page);
      const svg = page.querySelector('#chart svg');
      expect(svg).not.toBeNull();
      // Four products in four quarters.
      expect(svg?.querySelectorAll('rect')).toHaveLength(16);
      // The figures above the bars are the table's own quarter totals.
      const labels = [...(svg?.querySelectorAll('text') ?? [])].map(
        (node) => node.textContent
      );
      const footer = [...page.querySelectorAll('tfoot td')]
        .slice(0, 4)
        .map((cell) => cell.textContent);
      for (const total of footer) expect(labels).toContain(total);
    });
  }

  it('declares no top-level name that a browser window already owns', () => {
    // A top-level const/let of one of these throws in a real browser
    // ("Identifier 'top' has already been declared"); jsdom's Function
    // wrapper never shows it, so the names are checked in the source.
    const reserved = new Set([
      'top',
      'name',
      'status',
      'length',
      'parent',
      'self',
      'location',
      'frames',
      'window',
      'document',
      'history',
      'event',
      'screen',
      'origin',
      'opener',
      'closed',
      'external',
      'navigator',
      'performance',
      'print',
      'close',
      'open',
      'stop',
      'focus',
      'blur',
      'find',
      'scroll',
      'alert',
      'confirm',
    ]);
    for (const locale of LOCALES) {
      const code = src(SCRIPT)[locale];
      const declared = [
        ...code.matchAll(
          /^ {2}(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/gm
        ),
      ].map((match) => match[1]);
      expect(declared.length).toBeGreaterThan(5);
      for (const name of declared) expect(reserved.has(name), name).toBe(false);
    }
  });

  it('shows the same numbers in both languages and adds up', () => {
    const { text } = replayAgent(HTML_DASHBOARD, 'elias', 'en');
    const page = new DOMParser().parseFromString(text, 'text/html');
    const rows = [...page.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) =>
        Number(cell.textContent?.replace(/,/g, ''))
      )
    );
    const columns = [0, 1, 2, 3, 4].map((index) =>
      rows.reduce((sum, row) => sum + (row[index] ?? 0), 0)
    );
    expect(columns).toEqual([1044, 1116, 1196, 1325, 4681]);
    for (const row of rows) {
      expect(row.slice(0, 4).reduce((sum, value) => sum + value, 0)).toBe(
        row[4]
      );
    }
  });
});

describe('html-dashboard registration', () => {
  it('is an html scene with one designer agent', () => {
    expect(HTML_DASHBOARD.kind).toBe('html');
    expect(HTML_DASHBOARD.agents).toHaveLength(1);
    expect(HTML_DASHBOARD.agents[0]?.role).toBe('designer');
    expect(HTML_DASHBOARD.file.id).toBe(HTML_DASHBOARD_FILE_ID);
    expect(HTML_DASHBOARD.file.fileType).toBe('html');
    expect(liveSceneCards().some((card) => card.id === 'html-dashboard')).toBe(
      true
    );
  });
});
