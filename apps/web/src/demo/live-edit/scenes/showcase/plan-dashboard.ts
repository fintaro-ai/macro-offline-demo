/**
 * Elias builds the one-page overview of the offer as an HTML file: structure,
 * styles, the key figures, the table of positions and the bars that show
 * each position's share. The preview beside the source refreshes at the end
 * of each part, never per keystroke. The page is self-contained (inline
 * styles, no script, no font, image or external address) and quotes the same
 * figures as the price table.
 */
import type { LiveText, PlanStep } from '../../types';
import {
  before,
  pause,
  refresh,
  type SrcLine,
  src,
  status,
  toEnd,
  write,
} from '../code/plan';
import {
  CUSTOMER_NAME,
  DISCOUNT_RATE,
  euro,
  figure,
  lineTotal,
  OFFER_VALID_DAYS,
  offerTotals,
  PRICE_LINES,
  PROJECT_WEEKS,
  percent,
} from './offer-data';

/** A line whose numbers are written the way each language writes them. */
function localized(
  build: (locale: 'de' | 'en') => string
): readonly [string, string] {
  return [build('de'), build('en')];
}

/** Each position's share of the subtotal, in whole percent (they add up to 100). */
export function shares(): number[] {
  const { subtotal } = offerTotals();
  return PRICE_LINES.map((line) =>
    Math.round((lineTotal(line) / subtotal) * 100)
  );
}

export const SKELETON: readonly SrcLine[] = [
  '<!doctype html>',
  ['<html lang="de">', '<html lang="en">'],
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  [
    `<title>Angebot ${CUSTOMER_NAME}</title>`,
    `<title>Offer ${CUSTOMER_NAME}</title>`,
  ],
  '</head>',
  '<body>',
  '<main>',
  '  <header>',
  [
    `    <h1>Angebot ${CUSTOMER_NAME}</h1>`,
    `    <h1>Offer ${CUSTOMER_NAME}</h1>`,
  ],
  [
    `    <p class="sub">Self-Service-Portal in ${PROJECT_WEEKS} Wochen, Preise ${OFFER_VALID_DAYS} Tage gültig</p>`,
    `    <p class="sub">Self-service portal in ${PROJECT_WEEKS} weeks, prices valid for ${OFFER_VALID_DAYS} days</p>`,
  ],
  '  </header>',
  '</main>',
  '</body>',
  '</html>',
];

export const STYLES: readonly SrcLine[] = [
  '<style>',
  '  :root { --bg: #f6f7f9; --card: #fff; --ink: #1c2230; --muted: #667085; --line: #e3e7ee; --accent: #2f6fed; }',
  '  @media (prefers-color-scheme: dark) {',
  '    :root { --bg: #12151c; --card: #1b2029; --ink: #eef1f6; --muted: #9aa4b5; --line: #2b3340; --accent: #6b9bff; }',
  '  }',
  '  * { box-sizing: border-box; }',
  '  body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 system-ui, sans-serif; }',
  '  main { max-width: 760px; margin: 0 auto; padding: 24px 18px 36px; }',
  '  h1 { margin: 0; font-size: 22px; }',
  '  h2 { margin: 0 0 10px; font-size: 15px; }',
  '  .sub { margin: 4px 0 18px; color: var(--muted); }',
  '  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }',
  '  .tile, .card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 14px; }',
  '  .card { margin-top: 12px; overflow-x: auto; }',
  '  .tile span { display: block; color: var(--muted); font-size: 13px; }',
  '  .tile b { display: block; font-size: 22px; font-variant-numeric: tabular-nums; }',
  '  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }',
  '  th, td { padding: 7px 6px; text-align: right; border-bottom: 1px solid var(--line); }',
  '  th:first-child, td:first-child { text-align: left; }',
  '  tfoot th, tfoot td { font-weight: 600; border-bottom: 0; }',
  '  .bar-row { display: grid; grid-template-columns: 9.5rem 1fr 3rem; gap: 8px; align-items: center; margin: 6px 0; }',
  '  .bar { height: 10px; border-radius: 5px; background: var(--line); overflow: hidden; }',
  '  .bar i { display: block; height: 100%; background: var(--accent); }',
  '  .bar-row b { text-align: right; font-variant-numeric: tabular-nums; }',
  '</style>',
];

export function tiles(): readonly SrcLine[] {
  const totals = offerTotals();
  const tile = (
    de: string,
    en: string,
    valueDe: string,
    valueEn: string
  ): SrcLine[] => [
    '    <div class="tile">',
    [`      <span>${de}</span>`, `      <span>${en}</span>`],
    [`      <b>${valueDe}</b>`, `      <b>${valueEn}</b>`],
    '    </div>',
  ];
  return [
    ['  <!-- Kennzahlen -->', '  <!-- Key figures -->'],
    '  <section class="tiles">',
    ...tile('Netto', 'Net', euro(totals.net, 'de'), euro(totals.net, 'en')),
    ...tile(
      'Brutto',
      'Gross',
      euro(totals.gross, 'de', true),
      euro(totals.gross, 'en', true)
    ),
    ...tile(
      'Rabatt',
      'Discount',
      percent(DISCOUNT_RATE, 'de'),
      percent(DISCOUNT_RATE, 'en')
    ),
    ...tile(
      'Laufzeit',
      'Duration',
      `${PROJECT_WEEKS} Wochen`,
      `${PROJECT_WEEKS} weeks`
    ),
    '  </section>',
  ];
}

export function table(): readonly SrcLine[] {
  const totals = offerTotals();
  const rows: SrcLine[] = PRICE_LINES.flatMap((line): SrcLine[] => [
    '      <tr>',
    [`        <td>${line.name.de}</td>`, `        <td>${line.name.en}</td>`],
    localized(
      (locale) => `        <td>${line.quantity} ${line.unit[locale]}</td>`
    ),
    localized((locale) => `        <td>${figure(line.price, locale)}</td>`),
    localized(
      (locale) => `        <td>${figure(lineTotal(line), locale)}</td>`
    ),
    '      </tr>',
  ]);
  return [
    ['  <!-- Positionen -->', '  <!-- Items -->'],
    '  <section class="card">',
    ['    <h2>Positionen</h2>', '    <h2>Items</h2>'],
    '    <table>',
    '      <thead>',
    '        <tr>',
    ['          <th>Position</th>', '          <th>Item</th>'],
    ['          <th>Menge</th>', '          <th>Quantity</th>'],
    ['          <th>Einzelpreis</th>', '          <th>Unit price</th>'],
    ['          <th>Summe</th>', '          <th>Total</th>'],
    '        </tr>',
    '      </thead>',
    '      <tbody>',
    ...rows,
    '      </tbody>',
    '      <tfoot>',
    '        <tr>',
    [
      '          <th colspan="3">Zwischensumme</th>',
      '          <th colspan="3">Subtotal</th>',
    ],
    localized(
      (locale) => `          <td>${figure(totals.subtotal, locale)}</td>`
    ),
    '        </tr>',
    '      </tfoot>',
    '    </table>',
    '  </section>',
  ];
}

export function bars(): readonly SrcLine[] {
  const percents = shares();
  return [
    ['  <!-- Anteile -->', '  <!-- Shares -->'],
    '  <section class="card">',
    ['    <h2>Anteil je Position</h2>', '    <h2>Share of each item</h2>'],
    ...PRICE_LINES.flatMap((line, index): SrcLine[] => {
      const share = percents[index] ?? 0;
      return [
        '    <div class="bar-row">',
        [
          `      <span>${line.name.de}</span>`,
          `      <span>${line.name.en}</span>`,
        ],
        `      <div class="bar"><i style="width: ${share}%"></i></div>`,
        localized((locale) => `      <b>${percent(share / 100, locale)}</b>`),
        '    </div>',
      ];
    }),
    '  </section>',
  ];
}

/** The whole page as it stands when Elias is done, in one language. */
export function finishedPage(locale: 'de' | 'en'): string {
  const pick = (lines: readonly SrcLine[]): string[] =>
    lines.map((line) =>
      typeof line === 'string'
        ? line
        : (line[locale === 'de' ? 0 : 1] as string)
    );
  const body = [...pick(tiles()), ...pick(table()), ...pick(bars())];
  const skeleton = pick(SKELETON);
  const styles = pick(STYLES);
  const head = skeleton.indexOf('</head>');
  const main = skeleton.indexOf('</main>');
  return [
    ...skeleton.slice(0, head),
    ...styles,
    ...skeleton.slice(head, main),
    ...body,
    ...skeleton.slice(main),
  ].join('\n');
}

export function dashboardSteps(): PlanStep[] {
  const part = (lines: readonly SrcLine[]): LiveText => src(lines);
  return [
    status('liest die Angebotsdaten', 'reads the offer figures'),
    pause(1800),

    status('legt das Gerüst an', 'lays out the structure'),
    write(src(SKELETON, false), 'stream'),
    refresh(),
    pause(1200),

    status('gestaltet die Seite', 'styles the page'),
    before('</head>'),
    write(part(STYLES), 'stream'),
    refresh(),
    pause(1400),

    status('baut die Kennzahlen', 'builds the key figures'),
    before('</main>'),
    write(part(tiles()), 'stream'),
    refresh(),
    pause(1400),

    status('trägt die Positionen ein', 'adds the items'),
    write(part(table()), 'stream'),
    refresh(),
    pause(1400),

    status('zeichnet die Anteile', 'draws the shares'),
    write(part(bars()), 'stream'),
    refresh(),
    pause(1600),

    status('prüft die Ansicht', 'checks the result'),
    toEnd(),
    pause(2800),
  ];
}
