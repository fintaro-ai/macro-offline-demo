/**
 * Bar chart dashboard: revenue per month and open deals per region as a
 * stacked bar chart with hover tooltips, a metric switch (revenue or open
 * deals), a region filter, a regional comparison and a table. Open deals and
 * their value come from the sales pipeline page's deals, so both agree.
 */
import type { DemoLocale } from '../../../../store/types';
import { artifactPage, pick } from './page';
import { DEALS } from './pipeline';

export type RegionKey = 'sued' | 'nord' | 'at';

export const REGIONS: readonly {
  key: RegionKey;
  de: string;
  en: string;
  color: string;
}[] = [
  {
    key: 'sued',
    de: 'Deutschland Süd',
    en: 'Germany South',
    color: 'var(--s1)',
  },
  {
    key: 'nord',
    de: 'Deutschland Nord',
    en: 'Germany North',
    color: 'var(--s3)',
  },
  { key: 'at', de: 'Österreich', en: 'Austria', color: 'var(--s2)' },
];

const REGION_OF_CITY: Readonly<Record<string, RegionKey>> = {
  Regensburg: 'sued',
  Stuttgart: 'sued',
  Nürnberg: 'sued',
  Hamburg: 'nord',
  Feldkirch: 'at',
  Innsbruck: 'at',
  Schwaz: 'at',
  Wien: 'at',
  Linz: 'at',
  Graz: 'at',
};

/** Revenue per month in euros (subscriptions and one-off fees), oldest first. */
const REVENUE: Record<RegionKey, readonly number[]> = {
  sued: [
    82_000, 84_000, 85_500, 88_000, 90_000, 91_500, 94_000, 95_500, 98_000,
    99_000, 100_500, 102_000,
  ],
  nord: [
    33_000, 34_000, 34_500, 35_000, 36_500, 37_500, 38_000, 39_500, 40_500,
    41_500, 42_000, 43_000,
  ],
  at: [
    72_000, 73_500, 74_000, 76_000, 77_000, 79_000, 80_000, 82_000, 83_000,
    85_000, 86_000, 87_000,
  ],
};

/** Open deals at the end of each month; the last month is today's pipeline. */
const DEAL_HISTORY: Record<RegionKey, readonly number[]> = {
  sued: [2, 2, 3, 3, 2, 3, 3, 4, 3, 3, 3, 3],
  nord: [0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
  at: [4, 5, 5, 6, 5, 6, 6, 7, 6, 7, 7, 7],
};

/** Open deals and their annual value per region, from the pipeline's deals. */
export function pipelineByRegion(): Record<
  RegionKey,
  { count: number; value: number }
> {
  const out: Record<RegionKey, { count: number; value: number }> = {
    sued: { count: 0, value: 0 },
    nord: { count: 0, value: 0 },
    at: { count: 0, value: 0 },
  };
  for (const deal of DEALS) {
    const region = REGION_OF_CITY[deal.city];
    if (!region) throw new Error(`No region for ${deal.city}`);
    out[region].count += 1;
    out[region].value += deal.value;
  }
  return out;
}

const CSS = String.raw`
.hit{fill:transparent}
.hit:hover{fill:var(--ink);fill-opacity:.07}
.switch{display:flex;flex-wrap:wrap;align-items:center;gap:6px 24px;margin:0 0 12px}
.switch .filters{margin:0}
tfoot td{border-top:1px solid var(--line);font-weight:600}
`;

const SCRIPT = String.raw`
var T = DATA.t, metric = 'revenue', region = 'all';
function keys(){ return region === 'all' ? DATA.regions.map(function(r){ return r.key; }) : [region]; }
function sum(a){ return a.reduce(function(s, v){ return s + v; }, 0); }
function signed(v){ return (v > 0 ? '+' : '') + pct(v, 1); }
function months(){
  var out = [], d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 11);
  for (var i = 0; i < 12; i++) { out.push(new Date(d)); d.setMonth(d.getMonth() + 1); }
  return out;
}
var MS = months();
var SHORT = MS.map(function(d){ return dateText(d, { month: 'short' }); });
var FULL = MS.map(function(d){ return dateText(d, { month: 'long', year: 'numeric' }); });
function values(r, m){ return m === 'revenue' ? DATA.revenue[r.key] : DATA.deals[r.key]; }
function chosen(){ return DATA.regions.filter(function(r){ return keys().indexOf(r.key) >= 0; }); }

function niceTop(max, integer){
  var q = Math.max(max, 1) / 4, base = Math.pow(10, Math.floor(Math.log(q) / Math.LN10)) / 2;
  var step = Math.ceil(q / base) * base;
  if (integer) step = Math.ceil(step);
  return step * 4;
}
/** o: { label, labels, series: [{ name, values, color }], axisFmt, integer, tip(i), height } */
function stacked(host, o){
  var w = chartWidth(host), h = o.height || 250, pl = 58, pr = 14, pt = 10, pb = 26;
  var iw = w - pl - pr, ih = h - pt - pb, n = o.labels.length, band = iw / n;
  var bw = Math.max(6, Math.min(40, band * 0.62));
  var totals = o.labels.map(function(_, i){ return sum(o.series.map(function(sr){ return sr.values[i]; })); });
  var hi = niceTop(Math.max.apply(null, totals), o.integer);
  var s = { lo: 0, hi: hi, at: function(v){ return pt + ih - v / hi * ih; } };
  function x(i){ return pl + i * band + band / 2; }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(o.label) + '">';
  out += gridLines(s, s.at, pl, w - pr, o.axisFmt);
  out += xLabels(o.labels, x, h - 6, iw);
  totals.forEach(function(_, i){
    var acc = 0;
    o.series.forEach(function(sr){
      var v = sr.values[i];
      if (!v) return;
      var y1 = s.at(acc + v), y0 = s.at(acc);
      acc += v;
      out += '<rect class="seg" x="' + (x(i) - bw / 2).toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (y0 - y1).toFixed(1) + '" fill="' + sr.color + '" stroke="var(--surface)" stroke-width="1"/>';
    });
  });
  out += '<line class="axis" x1="' + pl + '" x2="' + (w - pr) + '" y1="' + s.at(0).toFixed(1) + '" y2="' + s.at(0).toFixed(1) + '"/>';
  totals.forEach(function(_, i){
    out += '<rect class="hit" x="' + (pl + i * band).toFixed(1) + '" y="' + pt + '" width="' + band.toFixed(1) + '" height="' + ih + '" data-tip="' + esc(o.tip(i)) + '"/>';
  });
  host.innerHTML = out + '</svg>';
}

function render(){
  var rs = chosen(), isRevenue = metric === 'revenue', fmt = isRevenue ? eur : num;
  var all = DATA.regions;
  // Tiles follow the region filter.
  var monthly = MS.map(function(_, i){ return sum(rs.map(function(r){ return DATA.revenue[r.key][i]; })); });
  var total = sum(monthly), best = 0;
  monthly.forEach(function(v, i){ if (v > monthly[best]) best = i; });
  byId('t-revenue').textContent = eur(total);
  byId('t-average').textContent = eur(Math.round(total / 12));
  byId('t-best').textContent = eur(monthly[best]);
  byId('t-best-note').textContent = FULL[best];
  byId('t-deals').textContent = num(sum(rs.map(function(r){ return DATA.pipeline[r.key].count; })));
  byId('t-pipeline').textContent = eur(sum(rs.map(function(r){ return DATA.pipeline[r.key].value; })));

  // Monthly stacked bars for the chosen metric and regions.
  byId('chart-title').textContent = isRevenue ? T.revenuePerMonth : T.dealsPerMonth;
  byId('chart-sub').textContent = isRevenue ? T.revenueSub : T.dealsSub;
  byId('legend').innerHTML = rs.map(function(r){ return '<span><span class="sw" style="background:' + r.color + '"></span>' + esc(r.name) + '</span>'; }).join('');
  var series = rs.map(function(r){ return { name: r.name, color: r.color, values: values(r, metric) }; });
  stacked(byId('monthly'), {
    label: isRevenue ? T.revenuePerMonth : T.dealsPerMonth, labels: SHORT, series: series,
    axisFmt: isRevenue ? keur : function(v){ return num(v); }, integer: !isRevenue,
    tip: function(i){
      var lines = series.map(function(sr){ return sr.name + ': ' + fmt(sr.values[i]); });
      if (series.length > 1) lines.push(T.total + ': ' + fmt(sum(series.map(function(sr){ return sr.values[i]; }))));
      return FULL[i] + '\n' + lines.join('\n');
    }
  });

  // Comparison of all regions.
  byId('cmp-title').textContent = isRevenue ? T.revenueByRegion : T.dealsByRegion;
  byId('cmp-sub').textContent = isRevenue ? T.revenueByRegionSub : T.dealsByRegionSub;
  hbars(byId('regions'), all.map(function(r){
    var v = isRevenue ? sum(DATA.revenue[r.key]) : DATA.pipeline[r.key].count;
    return { label: r.name, value: v, color: r.color, tip: r.name + '\n' + fmt(v) };
  }), isRevenue ? keur : function(v){ return num(v); });

  // Table.
  var grand = sum(all.map(function(r){ return sum(DATA.revenue[r.key]); }));
  function row(r){
    var rev = DATA.revenue[r.key], p = DATA.pipeline[r.key];
    return '<td class="num">' + eur(sum(rev)) + '</td><td class="num">' + pct(sum(rev) / grand, 1) + '</td><td class="num">' + eur(rev[11]) + '</td><td class="num">' + signed(rev[11] / rev[0] - 1) + '</td><td class="num">' + num(p.count) + '</td><td class="num">' + eur(p.value) + '</td>';
  }
  var html = rs.map(function(r){ return '<tr><td><span class="sw" style="background:' + r.color + '"></span>' + esc(r.name) + '</td>' + row(r) + '</tr>'; }).join('');
  byId('table').innerHTML = html;
  var foot = '';
  if (rs.length > 1) {
    var rev0 = sum(rs.map(function(r){ return DATA.revenue[r.key][0]; })), rev11 = sum(rs.map(function(r){ return DATA.revenue[r.key][11]; }));
    foot = '<tr><td>' + esc(T.total) + '</td><td class="num">' + eur(total) + '</td><td class="num">' + pct(1, 1) + '</td><td class="num">' + eur(rev11) + '</td><td class="num">' + signed(rev11 / rev0 - 1) + '</td><td class="num">' + num(sum(rs.map(function(r){ return DATA.pipeline[r.key].count; }))) + '</td><td class="num">' + eur(sum(rs.map(function(r){ return DATA.pipeline[r.key].value; }))) + '</td></tr>';
  }
  byId('table-foot').innerHTML = foot;
}
chips(byId('metric'), [{ value: 'revenue', label: T.revenue }, { value: 'deals', label: T.openDeals }], metric, function(v){ metric = v; render(); });
chips(byId('region'), [{ value: 'all', label: T.all }].concat(DATA.regions.map(function(r){ return { value: r.key, label: r.name }; })), region, function(v){ region = v; render(); });
render();
onResize(render);
`;

export function regionsArtifact(locale: DemoLocale): string {
  const t = (de: string, en: string) => pick(locale, de, en);
  const pipeline = pipelineByRegion();
  return artifactPage({
    locale,
    title: t(
      'Umsatz und offene Deals nach Region',
      'Revenue and open deals by region'
    ),
    kicker: t('Vertrieb DACH', 'Sales DACH'),
    lede: t(
      'Umsatz pro Monat und offene Deals der letzten zwölf Monate im Regionenvergleich',
      'Revenue per month and open deals over the last twelve months, compared by region'
    ),
    footer: t(
      'Quelle: Finanzbuchhaltung (Umsatz je Monat aus Abos und Einmalerlösen, in Euro) und CRM-Pipeline „Neukunden DACH“ (offene Deals, Jahreswerte). Regionen nach Kundensitz.',
      'Source: general ledger (monthly revenue from subscriptions and one-off fees, in euros) and CRM pipeline “New customers DACH” (open deals, annual values). Regions by customer location.'
    ),
    body: `
<div class="switch">
  <div class="filters" id="metric"><span class="label">${t('Kennzahl', 'Metric')}</span></div>
  <div class="filters" id="region"><span class="label">${t('Region', 'Region')}</span></div>
</div>
<section class="tiles">
  <div class="tile"><div class="label">${t('Umsatz (12 Monate)', 'Revenue (12 months)')}</div><div class="value" id="t-revenue"></div></div>
  <div class="tile"><div class="label">${t('Ø pro Monat', 'Avg. per month')}</div><div class="value" id="t-average"></div></div>
  <div class="tile"><div class="label">${t('Bester Monat', 'Best month')}</div><div class="value" id="t-best"></div><div class="note" id="t-best-note"></div></div>
  <div class="tile"><div class="label">${t('Offene Deals', 'Open deals')}</div><div class="value" id="t-deals"></div></div>
  <div class="tile"><div class="label">${t('Pipeline-Wert', 'Pipeline value')}</div><div class="value" id="t-pipeline"></div><div class="note">${t('Jahreswert offener Deals', 'Annual value of open deals')}</div></div>
</section>
<section class="grid">
  <div class="card wide"><h2 id="chart-title"></h2><p class="sub" id="chart-sub"></p>
    <div class="legend" id="legend"></div>
    <div class="chart" id="monthly"></div></div>
  <div class="card wide"><h2 id="cmp-title"></h2><p class="sub" id="cmp-sub"></p><div class="chart" id="regions"></div></div>
  <div class="card wide"><h2>${t('Regionen im Detail', 'Regions in detail')}</h2><p class="sub">${t('Umsatz der letzten zwölf Monate und offene Pipeline', 'Revenue over the last twelve months and open pipeline')}</p>
    <div class="tablewrap"><table><thead><tr><th>${t('Region', 'Region')}</th><th class="num">${t('Umsatz', 'Revenue')}</th><th class="num">${t('Anteil', 'Share')}</th><th class="num">${t('Letzter Monat', 'Last month')}</th><th class="num">${t('Verlauf', 'Change')}</th><th class="num">${t('Deals', 'Deals')}</th><th class="num">${t('Pipeline', 'Pipeline')}</th></tr></thead><tbody id="table"></tbody><tfoot id="table-foot"></tfoot></table></div>
  </div>
</section>`,
    data: {
      stampLabel: t('Stand', 'As of'),
      regions: REGIONS.map((region) => ({
        key: region.key,
        name: region[locale],
        color: region.color,
      })),
      revenue: REVENUE,
      deals: Object.fromEntries(
        REGIONS.map(({ key }) => [
          key,
          [...DEAL_HISTORY[key].slice(0, 11), pipeline[key].count],
        ])
      ),
      pipeline,
      t: {
        all: t('Alle', 'All'),
        total: t('Gesamt', 'Total'),
        revenue: t('Umsatz', 'Revenue'),
        openDeals: t('Offene Deals', 'Open deals'),
        revenuePerMonth: t('Umsatz pro Monat', 'Revenue per month'),
        revenueSub: t(
          'Euro je Monat, gestapelt nach Region',
          'Euros per month, stacked by region'
        ),
        dealsPerMonth: t('Offene Deals pro Monat', 'Open deals per month'),
        dealsSub: t(
          'Anzahl am Monatsende, gestapelt nach Region',
          'Count at month end, stacked by region'
        ),
        revenueByRegion: t('Umsatz nach Region', 'Revenue by region'),
        revenueByRegionSub: t(
          'Summe der letzten zwölf Monate',
          'Sum of the last twelve months'
        ),
        dealsByRegion: t('Offene Deals nach Region', 'Open deals by region'),
        dealsByRegionSub: t('Stand heute', 'As of today'),
      },
    },
    css: CSS,
    script: SCRIPT,
  });
}
