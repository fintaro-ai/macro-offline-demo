/**
 * Twelve-month cash flow plan with a revenue scenario slider and a switch for
 * the Germany expansion hires: tiles, the bank balance against the minimum
 * liquidity line, net cash flow per month and the monthly table. Months start
 * with the next calendar month.
 */
import type { DemoLocale } from '../../../../store/types';
import { artifactPage, pick } from './page';

export const OPENING_BALANCE = 1_240_000;
const MINIMUM_LIQUIDITY = 400_000;

/** Plan per month, in euros; index 0 is next month. */
export const PLAN = {
  /** Subscription receipts before the scenario. */
  subscriptions: [
    236_000, 240_700, 245_500, 250_400, 255_400, 260_500, 265_700, 271_000,
    276_400, 281_900, 287_500, 293_200,
  ],
  /** Implementation fees and annual prepayments. */
  oneOff: [
    180_000, 18_000, 24_000, 0, 12_000, 30_000, 0, 15_000, 0, 22_000, 0, 40_000,
  ],
  payroll: [
    168_000, 168_000, 171_000, 171_000, 171_000, 342_000, 174_000, 174_000,
    174_000, 174_000, 348_000, 174_000,
  ],
  rentAndOffice: [
    14_000, 14_000, 14_000, 14_000, 14_000, 14_000, 14_000, 14_000, 14_000,
    14_000, 14_000, 14_000,
  ],
  cloud: [
    21_000, 21_400, 21_800, 22_300, 22_700, 23_200, 23_600, 24_100, 24_600,
    25_100, 25_600, 26_100,
  ],
  marketing: [
    18_000, 53_000, 53_000, 18_000, 18_000, 22_000, 18_000, 18_000, 26_000,
    18_000, 18_000, 18_000,
  ],
  taxes: [0, 45_000, 0, 0, 45_000, 0, 0, 45_000, 0, 0, 45_000, 0],
  /** Three sales hires in Munich from month 3, the office from month 4. */
  expansion: [
    0, 0, 24_000, 84_000, 26_000, 26_000, 26_000, 26_000, 26_000, 26_000,
    52_000, 26_000,
  ],
};

const SCRIPT = String.raw`
var T = DATA.t, P = DATA.plan;
function months(){
  var out = [], d = new Date();
  d.setDate(1);
  for (var i = 0; i < 12; i++) { d.setMonth(d.getMonth() + 1); out.push(new Date(d)); }
  return out;
}
function compute(){
  var change = +byId('scenario').value / 100, expansion = byId('expansion').checked;
  var balance = DATA.opening, rows = [];
  for (var i = 0; i < 12; i++) {
    var inflow = Math.round(P.subscriptions[i] * (1 + change)) + P.oneOff[i];
    var outflow = P.payroll[i] + P.rentAndOffice[i] + P.cloud[i] + P.marketing[i] + P.taxes[i] + (expansion ? P.expansion[i] : 0);
    balance += inflow - outflow;
    rows.push({ inflow: inflow, outflow: outflow, net: inflow - outflow, balance: balance });
  }
  return rows;
}
function render(){
  var rows = compute(), ms = months();
  var labels = ms.map(function(d){ return dateText(d, { month: 'short' }); });
  var full = ms.map(function(d){ return dateText(d, { month: 'long', year: 'numeric' }); });
  var change = +byId('scenario').value;
  byId('scenario-out').textContent = (change > 0 ? '+' : '') + pct(change / 100);
  var low = rows.reduce(function(m, r, i){ return r.balance < rows[m].balance ? i : m; }, 0);
  var avgNet = rows.reduce(function(s, r){ return s + r.net; }, 0) / 12;
  byId('t-now').textContent = eur(DATA.opening);
  byId('t-end').textContent = eur(rows[11].balance);
  byId('t-low').textContent = eur(rows[low].balance);
  byId('t-low-note').textContent = full[low];
  byId('t-net').textContent = eur(Math.round(avgNet));
  // Negative amounts carry the warning colour wherever they appear.
  ['t-end', 't-low', 't-net'].forEach(function(id){ byId(id).classList.toggle('neg', byId(id).textContent.charAt(0) === '\u2212'); });
  function cell(v){ return '<td class="num' + (v < 0 ? ' neg' : '') + '">' + eur(v) + '</td>'; }
  var below = rows.filter(function(r){ return r.balance < DATA.minimum; }).length;
  byId('t-alert').innerHTML = below
    ? '<span class="status crit"><i aria-hidden="true">■</i>' + esc(T.below.replace('{n}', num(below))) + '</span>'
    : '<span class="status good"><i aria-hidden="true">●</i>' + esc(T.above) + '</span>';
  lineChart(byId('balance'), {
    label: T.balance, labels: labels, fmt: keur,
    series: [{ name: T.balance, values: rows.map(function(r){ return r.balance; }), color: 'var(--s1)', area: true }],
    refs: [{ value: DATA.minimum, name: T.minimum }]
  });
  columnChart(byId('net'), {
    label: T.net, labels: labels, values: rows.map(function(r){ return r.net; }), fmt: keur,
    color: function(v){ return v < 0 ? 'var(--neg)' : 'var(--pos)'; },
    tip: function(i){ return full[i] + '\n' + T.inflow + ': ' + eur(rows[i].inflow) + '\n' + T.outflow + ': ' + eur(rows[i].outflow) + '\n' + T.net + ': ' + eur(rows[i].net); }
  });
  byId('rows').innerHTML = rows.map(function(r, i){
    return '<tr><td>' + esc(full[i]) + '</td>' + cell(r.inflow) + cell(r.outflow) + cell(r.net) + cell(r.balance) + '</tr>';
  }).join('');
}
byId('scenario').addEventListener('input', render);
byId('expansion').addEventListener('change', render);
render();
onResize(render);
`;

export function cashflowArtifact(locale: DemoLocale): string {
  const t = (de: string, en: string) => pick(locale, de, en);
  return artifactPage({
    locale,
    title: t('Liquiditätsplanung 12 Monate', '12-month cash flow plan'),
    kicker: t('Finanzen', 'Finance'),
    lede: t(
      'Kontostand, Ein- und Auszahlungen mit Szenario für Umsatz und Expansion',
      'Bank balance, receipts and payments with a revenue and expansion scenario'
    ),
    footer: t(
      'Planwerte in Euro. Gehälter mit Urlaubs- und Weihnachtsgeld (14 Gehälter), Steuern quartalsweise. Mindestliquidität laut Finanzierungsvereinbarung.',
      'Plan values in euros. Payroll includes holiday and Christmas bonuses (14 salaries), taxes quarterly. Minimum liquidity per the financing agreement.'
    ),
    body: `
<section class="card" style="margin-bottom:12px">
  <div class="controls">
    <div class="control"><label for="scenario"><span>${t('Umsatzszenario (Abos)', 'Revenue scenario (subscriptions)')}</span><output id="scenario-out"></output></label><input id="scenario" type="range" min="-20" max="20" step="5" value="0"></div>
    <div class="control"><label for="expansion"><span>${t('Expansion Deutschland einplanen', 'Include Germany expansion')}</span></label><label style="justify-content:flex-start;gap:8px"><input id="expansion" type="checkbox" checked> <span class="muted">${t('Drei Stellen und Büro München', 'Three hires and Munich office')}</span></label></div>
  </div>
</section>
<section class="tiles">
  <div class="tile"><div class="label">${t('Kontostand heute', 'Balance today')}</div><div class="value" id="t-now"></div></div>
  <div class="tile"><div class="label">${t('In 12 Monaten', 'In 12 months')}</div><div class="value" id="t-end"></div></div>
  <div class="tile"><div class="label">${t('Tiefster Stand', 'Lowest balance')}</div><div class="value" id="t-low"></div><div class="note" id="t-low-note"></div></div>
  <div class="tile"><div class="label">${t('Ø Netto pro Monat', 'Avg. net per month')}</div><div class="value" id="t-net"></div></div>
  <div class="tile"><div class="label">${t('Mindestliquidität', 'Minimum liquidity')}</div><div class="value" style="font-size:16px;margin-top:8px" id="t-alert"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${t('Kontostand', 'Bank balance')}</h2><p class="sub">${t('Monatsende, gestrichelt: Mindestliquidität', 'Month end, dashed: minimum liquidity')}</p><div class="chart" id="balance"></div></div>
  <div class="card"><h2>${t('Netto-Cashflow', 'Net cash flow')}</h2><p class="sub">${t('Einzahlungen minus Auszahlungen', 'Receipts minus payments')}</p>
    <div class="legend"><span><span class="sw" style="background:var(--pos)"></span>${t('Überschuss', 'Surplus')}</span><span><span class="sw" style="background:var(--neg)"></span>${t('Abfluss', 'Outflow')}</span></div>
    <div class="chart" id="net"></div></div>
  <div class="card wide"><h2>${t('Monatsübersicht', 'Monthly overview')}</h2>
    <div class="tablewrap"><table><thead><tr><th>${t('Monat', 'Month')}</th><th class="num">${t('Einzahlungen', 'Receipts')}</th><th class="num">${t('Auszahlungen', 'Payments')}</th><th class="num">${t('Netto', 'Net')}</th><th class="num">${t('Kontostand', 'Balance')}</th></tr></thead><tbody id="rows"></tbody></table></div>
  </div>
</section>`,
    data: {
      stampLabel: t('Stand', 'As of'),
      opening: OPENING_BALANCE,
      minimum: MINIMUM_LIQUIDITY,
      plan: PLAN,
      t: {
        balance: t('Kontostand', 'Balance'),
        minimum: t('Mindestliquidität', 'Minimum liquidity'),
        net: t('Netto', 'Net'),
        inflow: t('Einzahlungen', 'Receipts'),
        outflow: t('Auszahlungen', 'Payments'),
        below: t('{n} Monate darunter', '{n} months below'),
        above: t('Immer eingehalten', 'Always met'),
      },
    },
    script: SCRIPT,
  });
}
