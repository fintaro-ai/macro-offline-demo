/**
 * A composed dashboard is one regular Macro HTML artifact. Only its selected
 * series travel with the page. It never needs a second frame, model or fetch.
 */
import type { DemoLocale } from '../../../../store/types';
import { OPENING_BALANCE, PLAN } from './cashflow';
import {
  DASHBOARD_BLOCKS,
  type EXAMPLE_BLOCKS,
  type ModuleMetric,
  RECORD_MODULE_IDS,
} from './dashboard-catalog';
import { artifactPage, escapeHtml, NUMBER_LOCALE, pick } from './page';
import { DEALS, STAGES, WON } from './pipeline';
import { POLL_ELIGIBLE, POLL_OPTIONS } from './poll';
import { PROJECTS } from './projects';
import { pipelineByRegion, REGIONS } from './regions';
import { ROI_DEFAULTS } from './roi';
import { supportDays } from './support';

export { DASHBOARD_BLOCKS } from './dashboard-catalog';

type Block = (typeof EXAMPLE_BLOCKS)[number];
type Series = { name: string; values: number[] };
type Card = {
  source: string;
  /** A module without a readable value shows "–", never a zero. */
  empty?: boolean;
  value: string;
  note: string;
  axis: string;
  labels: string[];
  series: Series[];
  unit: 'eur' | 'count' | 'percent';
  chart: 'columns' | 'line' | 'bars';
};

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

// Completed reporting periods, local dates in Austria. The third Monday
// includes €7 posted at 23:30, not the €700 posted on the following Tuesday.
const MONDAYS = [
  { date: '12.10.', a: 100, b: 90 },
  { date: '19.10.', a: 110, b: 95 },
  { date: '26.10.', a: 127, b: 100 },
  { date: '02.11.', a: 130, b: 105 },
  { date: '09.11.', a: 140, b: 110 },
  { date: '16.11.', a: 150, b: 115 },
  { date: '23.11.', a: 160, b: 120 },
  { date: '30.11.', a: 170, b: 125 },
];

function cardFor(id: Block['id'], locale: DemoLocale): Card {
  const t = (de: string, en: string) => pick(locale, de, en);
  const numberLocale = NUMBER_LOCALE[locale];
  const euro = (value: number) =>
    value.toLocaleString(numberLocale, {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    });
  const percent = (value: number) =>
    value.toLocaleString(numberLocale, { style: 'percent' });
  const month = t('Monat', 'Month');
  const months = t(
    'Jan Feb Mär Apr Mai Jun Jul Aug Sep Okt Nov Dez',
    'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'
  ).split(' ');
  switch (id) {
    case 'regionen': {
      const byRegion = pipelineByRegion();
      return {
        source: t('Vertrieb · Regionale Pipeline', 'Sales · Regional pipeline'),
        value: String(DEALS.length),
        note: t(
          'offene Chancen in drei Regionen',
          'open opportunities in three regions'
        ),
        axis: t('Region', 'Region'),
        labels: REGIONS.map((r) => r[locale]),
        chart: 'bars',
        unit: 'count',
        series: [
          {
            name: t('Chancen', 'Opportunities'),
            values: REGIONS.map((r) => byRegion[r.key].count),
          },
        ],
      };
    }
    case 'umfrage': {
      const votes = POLL_OPTIONS.map((o) => o.votes);
      return {
        source: t(
          'Teamtag · Startwerte der Beispielumfrage',
          'Team day · Initial sample poll results'
        ),
        value: percent(sum(votes) / POLL_ELIGIBLE),
        note: t(
          `${sum(votes)} von ${POLL_ELIGIBLE} Personen haben abgestimmt`,
          `${sum(votes)} of ${POLL_ELIGIBLE} people voted`
        ),
        axis: t('Ort', 'Location'),
        labels: POLL_OPTIONS.map((o) => o.short[locale]),
        chart: 'bars',
        unit: 'count',
        series: [{ name: t('Stimmen', 'Votes'), values: votes }],
      };
    }
    case 'stornos': {
      const values = [14, 17, 13, 15, 18, 11];
      const latest = values[values.length - 1];
      const delta = values[values.length - 2] - latest;
      return {
        source: t(
          'Kassensystem · Juni bis November 2026',
          'Point of sale · June to November 2026'
        ),
        value: String(latest),
        note: t(
          `im November · ${delta} weniger als im Oktober`,
          `in November · ${delta} fewer than October`
        ),
        axis: month,
        labels: months.slice(5, 11),
        chart: 'columns',
        unit: 'count',
        series: [{ name: t('Stornos', 'Cancellations'), values }],
      };
    }
    case 'montage': {
      const a = MONDAYS.map((m) => m.a);
      const b = MONDAYS.map((m) => m.b);
      const difference = sum(a) - sum(b);
      return {
        source: t(
          'Filialumsätze · 8 Montage im Oktober und November 2026',
          'Branch sales · 8 Mondays in October and November 2026'
        ),
        value: '+' + euro(difference),
        note: t('Mehrumsatz in Filiale A', 'Additional revenue at branch A'),
        axis: t('Montag', 'Monday'),
        labels: MONDAYS.map((m) => m.date),
        chart: 'line',
        unit: 'eur',
        series: [
          {
            name: t('Filiale A', 'Branch A') + ' · ' + euro(sum(a)),
            values: a,
          },
          {
            name: t('Filiale B', 'Branch B') + ' · ' + euro(sum(b)),
            values: b,
          },
        ],
      };
    }
    case 'umsatz': {
      const teams = Object.values(WON);
      const values = months.map((_, i) => sum(teams.map((team) => team[i])));
      return {
        source: t(
          'CRM · Gewonnene Verträge 2026',
          'CRM · Won contracts in 2026'
        ),
        value: euro(sum(values)),
        note: t('Vertragswert aller Abschlüsse', 'Total contract value'),
        axis: month,
        labels: months,
        chart: 'columns',
        unit: 'eur',
        series: [{ name: t('Abschlüsse', 'Deals won'), values }],
      };
    }
    case 'pipeline': {
      const values = STAGES.map((stage) =>
        sum(DEALS.filter((d) => d.stage === stage.key).map((d) => d.value))
      );
      const weighted = sum(DEALS.map((d) => d.value * d.probability));
      return {
        source: t(
          'CRM · Neukunden DACH, Q4 2026',
          'CRM · New customers DACH, Q4 2026'
        ),
        value: euro(sum(values)),
        note: t(
          `${DEALS.length} offene Chancen · ${euro(weighted)} gewichtet`,
          `${DEALS.length} opportunities · ${euro(weighted)} weighted`
        ),
        axis: t('Phase', 'Stage'),
        labels: STAGES.map((s) => s[locale]),
        chart: 'bars',
        unit: 'eur',
        series: [{ name: t('Jahreswert', 'Annual value'), values }],
      };
    }
    case 'support': {
      const days = supportDays();
      const created = days.map((d) => d.created);
      const resolved = days.map((d) => d.resolved);
      return {
        source: t(
          'Helpdesk · Arbeitstage im November 2026',
          'Help desk · Working days in November 2026'
        ),
        value: String(sum(created)),
        note: t(
          `neue Tickets · ${sum(resolved)} gelöst`,
          `created · ${sum(resolved)} resolved`
        ),
        axis: t('Tag', 'Day'),
        labels: days.map((d) => d.day + '.11.'),
        chart: 'line',
        unit: 'count',
        series: [
          { name: t('Eingang', 'Created'), values: created },
          { name: t('Gelöst', 'Resolved'), values: resolved },
        ],
      };
    }
    case 'projekte': {
      const flagged = PROJECTS.filter(
        (p) => p.status === 'atRisk' || p.status === 'critical'
      ).length;
      return {
        source: t(
          'Projektstatus · Dezember 2026',
          'Project status · December 2026'
        ),
        value: t(
          `${flagged} von ${PROJECTS.length}`,
          `${flagged} of ${PROJECTS.length}`
        ),
        note: t(
          'Projekte sind gefährdet oder kritisch',
          'projects are at risk or critical'
        ),
        axis: t('Projekt', 'Project'),
        labels: PROJECTS.map((p) => p.name[locale]),
        chart: 'bars',
        unit: 'percent',
        series: [
          {
            name: t('Fortschritt', 'Progress'),
            values: PROJECTS.map((p) => p.progress),
          },
        ],
      };
    }
    case 'cashflow': {
      const net = PLAN.subscriptions.map(
        (v, i) =>
          v +
          PLAN.oneOff[i] -
          PLAN.payroll[i] -
          PLAN.rentAndOffice[i] -
          PLAN.cloud[i] -
          PLAN.marketing[i] -
          PLAN.taxes[i] -
          PLAN.expansion[i]
      );
      return {
        source: t(
          'Liquiditätsplan · 2027 mit Expansion',
          'Cash flow plan · 2027 with expansion'
        ),
        value: euro(sum(net)),
        note: t(
          `im Jahr · Endbestand ${euro(OPENING_BALANCE + sum(net))}`,
          `annual net · closing balance ${euro(OPENING_BALANCE + sum(net))}`
        ),
        axis: month,
        labels: months,
        chart: 'columns',
        unit: 'eur',
        series: [{ name: t('Netto', 'Net'), values: net }],
      };
    }
    case 'roi': {
      const p = ROI_DEFAULTS;
      const users = p.techs + p.dispatchers;
      const license = users * p.business.price * 12;
      const cost = license + p.business.setup;
      const saved =
        (((p.techs * p.minutes) / 60) * p.workDays +
          p.dispatchers * p.hours * p.workWeeks) *
        p.rate;
      const values = months.map((_, i) =>
        Math.round(((saved - license) * (i + 1)) / 12 - p.business.setup)
      );
      return {
        source: t(
          `ROI-Rechner · Business mit ${users} Lizenzen`,
          `ROI calculator · Business with ${users} seats`
        ),
        value: percent((saved - cost) / cost),
        note: t(
          `${euro(saved - cost)} Nutzen nach Einrichtung und Lizenz`,
          `${euro(saved - cost)} after setup and licence`
        ),
        axis: month,
        labels: months.map((_, i) => 'M' + (i + 1)),
        chart: 'columns',
        unit: 'eur',
        series: [
          { name: t('Kumulierter Nutzen', 'Cumulative benefit'), values },
        ],
      };
    }
  }
}

const SCRIPT = String.raw`
function setupBlockFilters() {
  var input = byId('block-search');
  if (!input) return;
  var kinds = byId('block-kinds'), selected = 'all';
  var shortcuts = document.querySelectorAll('[data-jump]');
  function normalize(text) {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/e[- ]mail/g,'email').replace(/[-·]/g,' ');
  }
  var entries = DATA.cards.map(function(item, index) {
    return {
      kind: item.module ? 'module' : 'example',
      text: normalize([item.title, item.source].concat(item.labels).join(' ')),
      tile: byId('chart-' + item.id).closest('article'),
      jump: shortcuts[index]
    };
  });
  function filter() {
    hideTip();
    var terms = normalize(input.value).trim().split(/\s+/);
    var count = 0;
    entries.forEach(function(entry) {
      var show = (selected === 'all' || selected === entry.kind) &&
        terms.every(function(term){return entry.text.includes(term);});
      entry.tile.hidden = entry.jump.hidden = !show;
      if (show) count++;
    });
    byId('block-count').textContent = count === entries.length
      ? DATA.count.all.replace('{n}', count)
      : DATA.count.some.replace('{n}', count).replace('{total}', entries.length);
    byId('block-empty').hidden = count > 0;
  }
  if (kinds) chips(kinds, DATA.kinds, selected, function(kind) {
    selected = kind;
    filter();
  });
  input.addEventListener('input', filter);
  byId('block-reset').addEventListener('click', function() {
    input.value = '';
    if (kinds) kinds.querySelector('[data-value=all]').click();
    else filter();
    input.focus();
  });
  filter();
}
setupBlockFilters();
document.querySelectorAll('[data-jump]').forEach(function(button){
  button.addEventListener('click',function(){
    var target=byId('chart-'+button.dataset.jump).closest('article');
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  });
});
var inspectPort;
function linkCategories(item) {
  var article = byId('chart-'+item.id).closest('article');
  if(!article.hasAttribute('data-inspect'))return;
  ['.hrow','tbody tr'].forEach(function(selector){
    article.querySelectorAll(selector).forEach(function(row){
      var i=+row.getAttribute('data-bucket');
      row.tabIndex=0;
      row.setAttribute('role','button');
      row.setAttribute('aria-label',item.labels[i]+' · '+item.series[0].values[i]+' · '+DATA.inspect);
      row.onclick=function(){ hideTip(); inspectPort.postMessage({block:item.id,bucket:i}); };
      row.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click();}};
    });
  });
}
// The standalone copy has no parent and keeps every external action hidden.
if(window.parent!==window) window.addEventListener('message',function(event){
  if(event.source!==window.parent || !event.data || event.data.type!=='macro-demo:inspect' || !event.ports[0] || !Array.isArray(event.data.blocks))return;
  if(inspectPort)inspectPort.close();
  inspectPort=event.ports[0];
  document.documentElement.setAttribute('data-native-board','');
  DATA.cards.forEach(function(item){
    if(!item.module||item.empty||event.data.blocks.indexOf(item.id)<0||!item.labels.length)return;
    var action=byId('inspect-'+item.id);
    action.hidden=false;
    action.onclick=function(){inspectPort.postMessage({block:item.id,bucket:-1});};
    if(action.hasAttribute('data-rows')){
      action.closest('article').setAttribute('data-inspect','');
      linkCategories(item);
    }
  });
});
function draw(item) {
  var host = byId('chart-' + item.id);
  var series = item.series;
  var values = series[0].values;
  var exact = item.unit === 'eur' ? eur : item.unit === 'percent' ? pct : num;
  var format = item.unit === 'eur' ? keur : function(v){ return exact(v); };
  if (item.chart === 'line') {
    lineChart(host, {
      label: item.title, labels: item.labels, height: 172, fmt: format,
      series: series.map(function(s,i){
        return { name:s.name, values:s.values, color:i ? 'var(--s2)' : 'var(--s1)', area:i===0 };
      })
    });
  } else if (item.chart === 'bars') {
    // Two or more categories at zero become one line below the bars.
    var shown = [], zeros = [];
    values.forEach(function(value,i){ (value === 0 ? zeros : shown).push(i); });
    if (zeros.length < 2) { shown = shown.concat(zeros).sort(function(a,b){return a-b;}); zeros = []; }
    hbars(host, shown.map(function(i) {
      return { label:item.labels[i], value:values[i], color:'var(--s1)', tip:item.labels[i] + ' · ' + exact(values[i]) };
    }), format);
    host.querySelectorAll('.hrow').forEach(function(row,k){ row.setAttribute('data-bucket', shown[k]); });
    if (!shown.length) host.innerHTML = '';
    if (zeros.length) host.insertAdjacentHTML('beforeend', '<p class="zeros">' + esc(DATA.zeros.replace('{value}', exact(0))) + ' ' + esc(zeros.map(function(i){return item.labels[i];}).join(', ')) + '</p>');
  } else {
    columnChart(host, {
      label:item.title, labels:item.labels, values:values, fmt:format, height:172,
      color:function(v,i){return v<0 ? 'var(--neg)' : i === values.length-1 ? 'var(--s1)' : 'var(--seq2)';},
      tip:function(i){return item.labels[i] + ' · ' + exact(values[i]);}
    });
  }
  if (inspectPort) linkCategories(item);
  var svg = host.querySelector('svg');
  if (svg) svg.setAttribute('viewBox','0 0 '+svg.getAttribute('width')+' '+svg.getAttribute('height'));
}
DATA.cards.forEach(function(item) {
  if (item.empty) return;
  var graph = byId('chart-' + item.id), table = byId('table-' + item.id);
  var head = '<th>' + esc(item.axis) + '</th>' + item.series.map(function(s){ return '<th class="num">' + esc(s.name) + '</th>'; }).join('');
  var format = item.unit === 'eur' ? eur : item.unit === 'percent' ? pct : num;
  table.innerHTML = '<table><thead><tr>' + head + '</tr></thead><tbody>' + item.labels.map(function(label,i){
    return '<tr data-bucket="' + i + '"><td>' + esc(label) + '</td>' + item.series.map(function(s){return '<td class="num' + (s.values[i] < 0 ? ' neg' : '') + '">' + esc(format(s.values[i])) + '</td>';}).join('') + '</tr>';
  }).join('') + '</tbody></table>';
  chips(byId('view-' + item.id), DATA.views, 'chart', function(view){
    hideTip();
    graph.hidden = view !== 'chart';
    table.hidden = view === 'chart';
    if (!graph.hidden) draw(item);
  });
  draw(item);
});
onResize(function(){ DATA.cards.forEach(function(item){if(!item.empty && !byId('chart-' + item.id).hidden) draw(item);}); });
// Blocks added since the previous version keep an accent for a few seconds.
var added = document.querySelectorAll('article[data-new]');
if (added.length) {
  if (added[0].scrollIntoView) added[0].scrollIntoView({block:'nearest'});
  setTimeout(function(){ added.forEach(function(tile){ tile.removeAttribute('data-new'); }); }, 6000);
}
`;

/** A leading hyphen becomes the typographic minus, directly before the number. */
const signed = (value: string) => value.replace(/^-\s?/, '\u2212');

export type DashboardVersion = {
  /** The saved version this page belongs to, shown in its header. */
  number?: number;
  /** The previous version's blocks. Blocks added since then are marked. */
  previous?: readonly string[];
};

export function dashboardArtifact(
  locale: DemoLocale,
  title: string,
  blocks: readonly string[],
  metrics: Record<string, ModuleMetric> = {},
  asOf?: string,
  version: DashboardVersion = {}
): string {
  const t = (de: string, en: string) => pick(locale, de, en);
  const stampOf = (options: Intl.DateTimeFormatOptions) =>
    asOf
      ? new Date(asOf).toLocaleString(NUMBER_LOCALE[locale], {
          ...options,
          timeZone: 'Europe/Vienna',
        })
      : '';
  const stamp = stampOf({ dateStyle: 'medium', timeStyle: 'short' });
  const tileStamp = stampOf({
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const cards = [...new Set(blocks)].flatMap<
    Card & { id: string; title: string; module: boolean }
  >((id) => {
    const block = DASHBOARD_BLOCKS.find((b) => b.id === id);
    if (!block) return [];
    if ('source' in block) {
      const metric = metrics[id];
      const tile = {
        id,
        title: block.label[locale],
        module: true,
        source:
          block.source[locale] +
          (tileStamp ? ' · ' + t('Stand', 'As of') + ' ' + tileStamp : ''),
        axis: t('Bereich', 'Category'),
        unit: 'count',
        chart: 'bars',
      } as const;
      if (!metric?.labels.length) {
        const note = [t('Nicht verfügbar', 'Not available'), metric?.note];
        return [
          {
            ...tile,
            empty: true,
            note: note.filter(Boolean).join(' · '),
            value: '–',
            labels: [],
            series: [{ name: t('Anzahl', 'Count'), values: [] }],
          },
        ];
      }
      return [
        {
          ...tile,
          note: metric.note,
          value: metric.value,
          labels: metric.labels,
          series: [{ name: t('Anzahl', 'Count'), values: metric.values }],
        },
      ];
    }
    const card = cardFor(block.id, locale);
    return [
      {
        id: block.id,
        module: false,
        title: block.label[locale],
        ...card,
        value: signed(card.value),
      },
    ];
  });
  const previous = version.previous?.length ? version.previous : undefined;
  const body = cards
    .map((card) => {
      const fresh = previous && !previous.includes(card.id);
      const kind = card.module
        ? t('Live-Daten', 'Live data')
        : t('Beispieldaten', 'Sample data');
      const records = RECORD_MODULE_IDS.some((b) => b === card.id);
      const inspect =
        card.module && !card.empty
          ? `<button hidden type="button" class="inspect" id="inspect-${card.id}" ${records ? 'data-rows' : ''}>${records ? t('Einträge ansehen', 'View records') : t('Zum Modul', 'View module')} <svg aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12 12 4M4 4h8v8"/></svg></button>`
          : '';
      return `
    <article tabindex="-1" class="card tile" data-block="${card.id}" data-kind="${card.module ? 'module' : 'example'}"${fresh ? ' data-new' : ''}${card.empty ? ' data-empty' : ''}>
      <div class="kind">${kind}<span class="new-badge">${t('Neu', 'New')}</span></div>
      <div class="top">
        <h2>${escapeHtml(card.title)}</h2>
        ${card.empty ? '' : `<div class="filters" role="group" aria-label="${escapeHtml(card.title)}" id="view-${card.id}"></div>`}
      </div>
      <div class="value${card.value.startsWith('\u2212') ? ' neg' : ''}">${escapeHtml(card.value)}</div>
      <p class="sub">${escapeHtml(card.note)}</p>
      ${card.series.length > 1 ? `<div class="legend">${card.series.map((s, i) => `<span><i class="sw line" style="background:var(--s${i + 1})"></i>${escapeHtml(s.name)}</span>`).join('')}</div>` : ''}
      <div class="chart" id="chart-${card.id}"${card.empty ? ' hidden' : ''}></div>
      <div class="tablewrap" id="table-${card.id}" hidden></div>
      <div class="source"><span>${escapeHtml(card.source)}</span>${inspect}</div>
    </article>`;
    })
    .join('');
  const mixed = cards.some((c) => c.module) && cards.some((c) => !c.module);
  const search = t('Baustein suchen', 'Search blocks');
  // Search and source filters only help once the page no longer fits a glance.
  const filters =
    cards.length < 8
      ? ''
      : `<div class="block-tools">
          ${mixed ? `<div class="filters" role="group" aria-label="${t('Daten', 'Data')}" id="block-kinds"></div>` : ''}
          <div class="block-find">
            <input id="block-search" type="search" autocomplete="off" placeholder="${search}" aria-label="${search}">
            <output id="block-count" for="block-search" aria-live="polite"></output>
          </div>
        </div>
        <div class="empty" id="block-empty" hidden>
          <p>${t('Kein Baustein gefunden.', 'No blocks found.')}</p>
          <button type="button" class="chip" id="block-reset">${t('Filter zurücksetzen', 'Reset filters')}</button>
        </div>`;
  const glance =
    cards.length < 3
      ? ''
      : '<nav aria-label="' +
        t('Schnellübersicht', 'Quick overview') +
        '" class="glance">' +
        cards
          .map(
            (card) => `
      <button type="button" data-jump="${card.id}"><span>${escapeHtml(card.title)}</span><strong${card.value.startsWith('\u2212') ? ' class="neg"' : ''}>${escapeHtml(card.value)}</strong></button>`
          )
          .join('') +
        '</nav>';
  const count =
    cards.length === 1
      ? t('1 Baustein', '1 block')
      : t(`${cards.length} Bausteine`, `${cards.length} blocks`);
  const lede = [
    count,
    stamp && cards.some((c) => c.module)
      ? t('Stand', 'As of') + ' ' + stamp
      : '',
    version.number ? t('Version', 'Version') + ' ' + version.number : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return artifactPage({
    locale,
    title,
    kicker: 'Dashboard',
    lede,
    badge: {
      label: t('Beispieldaten', 'Sample data'),
      title: t(
        'Werte aus Beispieldaten, Befehle mit festen Regeln',
        'Values from sample data, commands follow fixed rules'
      ),
    },
    body: `<style>
      [hidden]{display:none!important}
      .block-tools,.block-find{display:flex;gap:8px;align-items:center}
      .block-tools{flex-wrap:wrap;justify-content:space-between;margin-block:12px}
      .block-find{flex:1 1 200px;min-width:0;max-width:320px}
      #block-search{min-width:0;flex:1;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink);font:inherit;font-size:13px;padding:6px 10px}
      #block-count{color:var(--ink-2);font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
      #block-kinds .chip,#block-reset{min-height:30px}
      @media(max-width:500px){.block-find{max-width:none}#block-search{font-size:16px}#block-kinds .chip,#block-reset{min-height:36px}}
      .glance{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:7px;margin:12px 0 16px}
      .glance button{font:inherit;text-align:left;background:var(--surface);color:var(--ink);border:1px solid var(--line);padding:11px 12px;border-radius:9px;min-width:0;cursor:pointer}
      .glance span{display:block;color:var(--ink-2);font-size:12px;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}
      .glance strong{display:block;font-weight:580;font-size:19px;letter-spacing:-.03em;font-variant-numeric:tabular-nums;margin-top:3px;overflow-wrap:anywhere}
      .glance button:hover{border-color:var(--s1);color:var(--s1)}
      .neg,.glance strong.neg{color:var(--neg)}
      article{scroll-margin:12px}article:focus{outline:2px solid var(--s1);outline-offset:1px}
      @media(max-width:500px){main{padding:16px 10px 24px}.card{padding:12px}.glance{grid-template-columns:repeat(2,minmax(0,1fr))}.glance span{white-space:normal}.glance strong{font-size:17px}}
      header>div{min-width:0}h1{overflow-wrap:anywhere}
      .kind{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:550;margin-bottom:7px;color:var(--ink-2)}
      [data-kind=module] .kind{color:var(--s1)}
      [data-kind=module] .hb{border-radius:4px}
      .new-badge{display:none;color:var(--surface);background:var(--s1);border-radius:999px;padding:0 7px;line-height:17px}
      [data-new]{border-color:var(--s1);box-shadow:0 0 0 1px var(--s1);transition:border-color .6s,box-shadow .6s}
      [data-new] .new-badge{display:inline-block}
      [data-empty] .value{color:var(--ink-2)}
      .zeros{margin:6px 0 0;color:var(--ink-2);font-size:12px}
      .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))}
      .top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .filters{margin:0;gap:3px}.chip{padding:3px 9px;font-size:12px}
      .tile .value{margin-top:12px;letter-spacing:-.03em;font-size:clamp(23px,3vw,30px)}
      .hb[style*="width:0%"]{min-width:0}.hrow .hl{overflow-wrap:anywhere}.hrow .hv{font-variant-numeric:tabular-nums} .chart svg{width:100%;height:auto}.source{font-size:11px;color:var(--ink-2);margin:12px 0 0;padding-top:10px;border-top:1px solid var(--grid)}
      .source{display:flex;align-items:center;gap:4px 10px;justify-content:space-between;flex-wrap:wrap}
      .inspect{color:var(--s1);font:inherit;font-weight:550;font-size:12px;padding:4px 0;cursor:pointer;background:none;border:0}
      .inspect svg{display:inline;vertical-align:-2px}
      @media(pointer:coarse){
        [data-native-board] main{padding-bottom:calc(170px + env(safe-area-inset-bottom,0px))}
        .inspect{min-height:44px;font-size:13px;scroll-margin-block:72px 160px}
        [data-inspect] .hrow,[data-inspect] tr{min-height:36px}
      }
      .inspect:hover{text-decoration:underline}.inspect[hidden]{display:none}
      [data-inspect] [role=button]{cursor:pointer}
      [data-inspect] [role=button]:hover,[data-inspect] [role=button]:focus-visible{background:color-mix(in srgb,var(--s1) 7%,transparent);color:var(--s1)}
      .card{display:flex;flex-direction:column}.chart,.tablewrap{margin-block:auto}.tablewrap{max-height:250px}
      .hrow{grid-template-columns:minmax(60px,40%) 1fr auto}.hrow .hl{font-size:12px}
    </style>
    ${filters}
    ${glance}
    <section class="grid">${body || `<p class="empty">${t('Wählen Sie einen Baustein aus.', 'Choose a block.')}</p>`}</section>`,
    footer: t(
      'Die Tabellen zeigen die Einzelwerte der Diagramme.',
      'The tables show the exact values behind the charts.'
    ),
    data: {
      cards,
      kinds: mixed
        ? [
            { value: 'all', label: t('Alle', 'All') },
            { value: 'module', label: t('Live-Daten', 'Live data') },
            { value: 'example', label: t('Beispieldaten', 'Sample data') },
          ]
        : undefined,
      count: {
        all: t('{n} Bausteine', '{n} blocks'),
        some: t('{n} von {total} Bausteinen', '{n} of {total} blocks'),
      },
      zeros: t('Jeweils {value}:', '{value} each:'),
      inspect: t('Einträge ansehen', 'View records'),
      views: [
        { value: 'chart', label: t('Grafik', 'Chart') },
        { value: 'table', label: t('Tabelle', 'Table') },
      ],
    },
    script: SCRIPT,
  });
}
