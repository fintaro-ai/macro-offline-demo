/**
 * The page the HTML scene writes: a revenue dashboard, in the parts the agent
 * types one after the other (structure, styles, tiles, table, chart, script).
 * Self-contained like the seeded artifacts: inline styles and script, no
 * external URL, no font or image to load. The chart is built by the page's own
 * script from the numbers in its table, so the preview shows the table first
 * and the chart once the script is written.
 *
 * Markup and code are the same in both languages; a visible text is a
 * `[de, en]` pair.
 */
import type { SrcLine } from '../code/plan';

export const SKELETON: readonly SrcLine[] = [
  '<!doctype html>',
  ['<html lang="de">', '<html lang="en">'],
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<meta name="color-scheme" content="light dark">',
  ['<title>Umsatz-Dashboard</title>', '<title>Revenue dashboard</title>'],
  '</head>',
  '<body>',
  '<main>',
  '  <header>',
  ['  <h1>Umsatz nach Quartal</h1>', '  <h1>Revenue by quarter</h1>'],
  [
    '  <p class="sub">Vier Produkte, in Tausend Euro</p>',
    '  <p class="sub">Four products, in thousand euro</p>',
  ],
  '  </header>',
  '</main>',
  '</body>',
  '</html>',
];

export const STYLES: readonly SrcLine[] = [
  '<style>',
  '  :root {',
  '    --bg: #f6f7f9; --card: #ffffff; --ink: #1c2230; --muted: #667085; --line: #e3e7ee;',
  '    --c1: #2f6fed; --c2: #12a594; --c3: #e8912d; --c4: #8a5cf6;',
  '  }',
  '  @media (prefers-color-scheme: dark) {',
  '    :root {',
  '      --bg: #12151c; --card: #1b2029; --ink: #eef1f6; --muted: #9aa4b5; --line: #2b3340;',
  '      --c1: #6b9bff; --c2: #3fd0bd; --c3: #f4b062; --c4: #b69bff;',
  '    }',
  '  }',
  '  * { box-sizing: border-box; }',
  '  body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 system-ui, sans-serif; }',
  '  main { max-width: 880px; margin: 0 auto; padding: 28px 20px 40px; }',
  '  h1 { margin: 0; font-size: 24px; }',
  '  h2 { margin: 0 0 10px; font-size: 15px; }',
  '  .sub { margin: 4px 0 22px; color: var(--muted); }',
  '  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px; }',
  '  .tile, .card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 16px; }',
  '  .card { margin-top: 16px; overflow-x: auto; }',
  '  .tile span { display: block; color: var(--muted); font-size: 13px; }',
  '  .tile b { display: block; font-size: 26px; font-variant-numeric: tabular-nums; }',
  '  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }',
  '  th, td { padding: 8px 6px; text-align: right; border-bottom: 1px solid var(--line); }',
  '  th:first-child, td:first-child { text-align: left; }',
  '  tbody th { font-weight: 500; }',
  '  tfoot th, tfoot td { font-weight: 600; border-bottom: 0; }',
  '  .legend { display: flex; flex-wrap: wrap; gap: 14px; margin: 0 0 8px; padding: 0; list-style: none; color: var(--muted); font-size: 13px; }',
  '  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; }',
  '  .chart { color: var(--muted); }',
  '  .chart svg { display: block; width: 100%; height: auto; }',
  '</style>',
];

export const TILES: readonly SrcLine[] = [
  ['  <!-- Kennzahlen -->', '  <!-- Key figures -->'],
  '  <section class="tiles">',
  '    <div class="tile">',
  ['      <span>Gesamtumsatz</span>', '      <span>Total revenue</span>'],
  ['      <b>4.681</b>', '      <b>4,681</b>'],
  ['      <span>in Tausend Euro</span>', '      <span>in thousand euro</span>'],
  '    </div>',
  '    <div class="tile">',
  ['      <span>Bestes Quartal</span>', '      <span>Best quarter</span>'],
  '      <b>Q4</b>',
  [
    '      <span>1.325 Tausend Euro</span>',
    '      <span>1,325 thousand euro</span>',
  ],
  '    </div>',
  '    <div class="tile">',
  [
    '      <span>Wachstum Q1 bis Q4</span>',
    '      <span>Growth Q1 to Q4</span>',
  ],
  ['      <b>+26,9 %</b>', '      <b>+26.9%</b>'],
  [
    '      <span>gegenüber dem ersten Quartal</span>',
    '      <span>compared with the first quarter</span>',
  ],
  '    </div>',
  '  </section>',
];

export const TABLE: readonly SrcLine[] = [
  '  <section class="card">',
  ['    <h2>Details</h2>', '    <h2>Details</h2>'],
  '    <table>',
  [
    '      <thead><tr><th>Produkt</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th><th>Gesamt</th></tr></thead>',
    '      <thead><tr><th>Product</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th><th>Total</th></tr></thead>',
  ],
  '      <tbody>',
  [
    '        <tr><th>Starter</th><td>210</td><td>224</td><td>238</td><td>251</td><td>923</td></tr>',
    '        <tr><th>Starter</th><td>210</td><td>224</td><td>238</td><td>251</td><td>923</td></tr>',
  ],
  [
    '        <tr><th>Team</th><td>342</td><td>361</td><td>389</td><td>428</td><td>1.520</td></tr>',
    '        <tr><th>Team</th><td>342</td><td>361</td><td>389</td><td>428</td><td>1,520</td></tr>',
  ],
  [
    '        <tr><th>Business</th><td>298</td><td>322</td><td>341</td><td>386</td><td>1.347</td></tr>',
    '        <tr><th>Business</th><td>298</td><td>322</td><td>341</td><td>386</td><td>1,347</td></tr>',
  ],
  [
    '        <tr><th>Enterprise</th><td>194</td><td>209</td><td>228</td><td>260</td><td>891</td></tr>',
    '        <tr><th>Enterprise</th><td>194</td><td>209</td><td>228</td><td>260</td><td>891</td></tr>',
  ],
  '      </tbody>',
  '      <tfoot>',
  [
    '        <tr><th>Gesamt</th><td>1.044</td><td>1.116</td><td>1.196</td><td>1.325</td><td>4.681</td></tr>',
    '        <tr><th>Total</th><td>1,044</td><td>1,116</td><td>1,196</td><td>1,325</td><td>4,681</td></tr>',
  ],
  '      </tfoot>',
  '    </table>',
  '  </section>',
];

export const CHART: readonly SrcLine[] = [
  ['  <!-- Diagramm -->', '  <!-- Chart -->'],
  '  <section class="card">',
  ['    <h2>Umsatz je Quartal</h2>', '    <h2>Revenue per quarter</h2>'],
  '    <ul class="legend">',
  '      <li><i style="background: var(--c1)"></i>Starter</li>',
  '      <li><i style="background: var(--c2)"></i>Team</li>',
  '      <li><i style="background: var(--c3)"></i>Business</li>',
  '      <li><i style="background: var(--c4)"></i>Enterprise</li>',
  '    </ul>',
  [
    '    <div class="chart" id="chart">Diagramm wird gezeichnet …</div>',
    '    <div class="chart" id="chart">Drawing the chart …</div>',
  ],
  '  </section>',
];

export const SCRIPT: readonly SrcLine[] = [
  '<script>',
  [
    '  // Die Zahlen kommen aus der Tabelle',
    '  // The numbers come from the table',
  ],
  "  const rows = [...document.querySelectorAll('tbody tr')].map((tr) => ({",
  '    values: [1, 2, 3, 4].map((i) => Number(tr.cells[i].textContent)),',
  '  }));',
  '  const W = 640;',
  '  const H = 240;',
  '  const PAD = 32;',
  '  const totals = [0, 1, 2, 3].map((q) => rows.reduce((sum, r) => sum + r.values[q], 0));',
  '  const peak = Math.ceil(Math.max(...totals) / 500) * 500;',
  '  const y = (v) => H - PAD - ((H - PAD * 2) * v) / peak;',
  "  let svg = '';",
  '',
  ['  // Hilfslinien mit Werten', '  // Grid lines with values'],
  '  for (let v = 0; v <= peak; v += 500) {',
  `    svg += '<line x1="' + PAD + '" x2="' + (W - PAD) + '" y1="' + y(v) + '" y2="' + y(v) + '" style="stroke: var(--line)"/>';`,
  `    svg += '<text x="' + (PAD - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="11" style="fill: var(--muted)">' + v + '</text>';`,
  '  }',
  '',
  ['  // Eine gestapelte Säule je Quartal', '  // One stacked bar per quarter'],
  '  const step = (W - PAD * 2) / 4;',
  '  totals.forEach((total, q) => {',
  '    const x = PAD + q * step + step * 0.2;',
  '    let base = 0;',
  '    rows.forEach((row, i) => {',
  '      const height = y(base) - y(base + row.values[q]);',
  `      svg += '<rect x="' + x + '" y="' + y(base + row.values[q]) + '" width="' + step * 0.6 + '" height="' + height + '" rx="2" style="fill: var(--c' + (i + 1) + ')"/>';`,
  '      base += row.values[q];',
  '    });',
  `    svg += '<text x="' + (x + step * 0.3) + '" y="' + (y(total) - 6) + '" text-anchor="middle" font-size="12" style="fill: var(--ink)">' + total.toLocaleString(document.documentElement.lang) + '</text>';`,
  `    svg += '<text x="' + (x + step * 0.3) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="12" style="fill: var(--muted)">Q' + (q + 1) + '</text>';`,
  '  });',
  '',
  `  document.getElementById('chart').innerHTML =`,
  `    '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' +`,
  [
    `    'Gestapeltes Säulendiagramm: Umsatz je Quartal und Produkt' + '">' + svg + '</svg>';`,
    `    'Stacked bar chart: revenue per quarter and product' + '">' + svg + '</svg>';`,
  ],
  '</script>',
];
