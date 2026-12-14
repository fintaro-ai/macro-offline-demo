/**
 * Sales pipeline dashboard: tiles, a stage funnel, closed-won by month and the
 * deal table, filtered by owner. Deals match the Drive's pipeline export and
 * the CRM's companies.
 */
import type { DemoLocale } from '../../../../store/types';
import { artifactPage, pick } from './page';

type Stage = 'lead' | 'qualified' | 'proposal' | 'negotiation' | 'upgrade';

const OWNERS = [
  { key: 'sophie', name: 'Sophie Wagner' },
  { key: 'jonas', name: 'Jonas Berger' },
  { key: 'clara', name: 'Clara Neumann' },
  { key: 'tobias', name: 'Tobias Schmid' },
] as const;

type Owner = (typeof OWNERS)[number]['key'];

export const STAGES: readonly { key: Stage; de: string; en: string }[] = [
  { key: 'lead', de: 'Lead', en: 'Lead' },
  { key: 'qualified', de: 'Qualifiziert', en: 'Qualified' },
  { key: 'proposal', de: 'Angebot', en: 'Proposal' },
  { key: 'negotiation', de: 'Verhandlung', en: 'Negotiation' },
  { key: 'upgrade', de: 'Upgrade', en: 'Upgrade' },
];

/** Open deals; the regions page counts them per region. */
export const DEALS: readonly {
  company: string;
  city: string;
  stage: Stage;
  value: number;
  probability: number;
  owner: Owner;
  next: { de: string; en: string };
}[] = [
  {
    company: 'Donautal Logistik AG',
    city: 'Regensburg',
    stage: 'proposal',
    value: 113760,
    probability: 0.6,
    owner: 'sophie',
    next: { de: 'Rückfragen zum SLA klären', en: 'Clarify SLA questions' },
  },
  {
    company: 'Stadtwerke Feldkirch',
    city: 'Feldkirch',
    stage: 'negotiation',
    value: 84000,
    probability: 0.45,
    owner: 'sophie',
    next: { de: 'Angebot bis 18.12. abgeben', en: 'Submit bid by 18 Dec' },
  },
  {
    company: 'Hofmann Maschinenbau GmbH',
    city: 'Stuttgart',
    stage: 'qualified',
    value: 66000,
    probability: 0.35,
    owner: 'sophie',
    next: {
      de: 'Pilot mit zwei Kunden planen',
      en: 'Plan pilot with two customers',
    },
  },
  {
    company: 'Rechenzentrum Süd GmbH',
    city: 'Nürnberg',
    stage: 'qualified',
    value: 42000,
    probability: 0.3,
    owner: 'sophie',
    next: {
      de: 'Sicherheitsfragebogen beantworten',
      en: 'Answer security questionnaire',
    },
  },
  {
    company: 'Nordlicht Energie GmbH',
    city: 'Hamburg',
    stage: 'lead',
    value: 30000,
    probability: 0.15,
    owner: 'clara',
    next: { de: 'Erstgespräch vereinbaren', en: 'Book first call' },
  },
  {
    company: 'Bergwerk Outdoor GmbH',
    city: 'Innsbruck',
    stage: 'qualified',
    value: 18960,
    probability: 0.4,
    owner: 'jonas',
    next: { de: 'Demo Filial-App', en: 'Store app demo' },
  },
  {
    company: 'Zirbenholz Möbelmanufaktur',
    city: 'Schwaz',
    stage: 'proposal',
    value: 14220,
    probability: 0.55,
    owner: 'jonas',
    next: { de: 'Angebot nachfassen', en: 'Follow up on proposal' },
  },
  {
    company: 'Kanzlei Pichler & Partner',
    city: 'Wien',
    stage: 'negotiation',
    value: 11400,
    probability: 0.7,
    owner: 'clara',
    next: { de: 'Vertragsentwurf an Kanzlei', en: 'Send draft contract' },
  },
  {
    company: 'Bäckerei Steinbauer GmbH',
    city: 'Linz',
    stage: 'upgrade',
    value: 9480,
    probability: 0.8,
    owner: 'jonas',
    next: {
      de: 'Upgrade-Angebot nachfassen',
      en: 'Follow up on upgrade offer',
    },
  },
  {
    company: 'Moser Steuerberatung',
    city: 'Wien',
    stage: 'lead',
    value: 6840,
    probability: 0.25,
    owner: 'clara',
    next: { de: 'Bedarf im Team klären', en: 'Scope needs with the team' },
  },
  {
    company: 'Praxisgemeinschaft Dr. Weber',
    city: 'Graz',
    stage: 'lead',
    value: 5400,
    probability: 0.2,
    owner: 'tobias',
    next: { de: 'DSGVO-Unterlagen schicken', en: 'Send GDPR documents' },
  },
];

/** Closed-won contract value per owner for the last twelve months, oldest first. */
export const WON: Record<Owner, readonly number[]> = {
  sophie: [24000, 0, 38400, 12000, 0, 52800, 18000, 0, 31200, 0, 45600, 21600],
  jonas: [4740, 9480, 0, 7110, 5400, 0, 12640, 4740, 0, 9480, 6320, 0],
  clara: [0, 0, 0, 0, 0, 0, 0, 0, 0, 5400, 0, 6840],
  tobias: [2160, 0, 3240, 0, 0, 2700, 0, 1620, 0, 0, 2160, 0],
};

const SCRIPT = String.raw`
var T = DATA.t, state = 'all';
var STAGE_COLORS = ['var(--seq1)', 'var(--seq2)', 'var(--seq3)', 'var(--seq4)', 'var(--seq5)'];
function stageName(key){ for (var i = 0; i < DATA.stages.length; i++) if (DATA.stages[i].key === key) return DATA.stages[i].name; return key; }
function ownerName(key){ for (var i = 0; i < DATA.owners.length; i++) if (DATA.owners[i].key === key) return DATA.owners[i].name; return key; }
function deals(){ return DATA.deals.filter(function(d){ return state === 'all' || d.owner === state; }); }
function monthLabels(){
  var out = [], d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 11);
  for (var i = 0; i < 12; i++) { out.push(dateText(d, { month: 'short' })); d.setMonth(d.getMonth() + 1); }
  return out;
}
function won(){
  var keys = state === 'all' ? DATA.owners.map(function(o){ return o.key; }) : [state];
  return DATA.won[keys[0]].map(function(_, i){ return keys.reduce(function(s, k){ return s + DATA.won[k][i]; }, 0); });
}
function render(){
  var list = deals();
  var total = list.reduce(function(s, d){ return s + d.value; }, 0);
  var weighted = list.reduce(function(s, d){ return s + d.value * d.probability; }, 0);
  var wonValues = won(), wonTotal = wonValues.reduce(function(s, v){ return s + v; }, 0);
  byId('t-total').textContent = eur(total);
  byId('t-weighted').textContent = eur(Math.round(weighted));
  byId('t-open').textContent = num(list.length);
  byId('t-prob').textContent = list.length ? pct(weighted / total) : '–';
  byId('t-won').textContent = eur(wonTotal);
  hbars(byId('funnel'), DATA.stages.map(function(s, i){
    var inStage = list.filter(function(d){ return d.stage === s.key; });
    var value = inStage.reduce(function(sum, d){ return sum + d.value; }, 0);
    return { label: s.name, value: value, color: STAGE_COLORS[i], tip: s.name + '\n' + eur(value) + ' · ' + inStage.length + ' ' + T.deals };
  }), keur);
  var labels = monthLabels();
  columnChart(byId('won'), {
    label: T.wonTitle, labels: labels, values: wonValues, fmt: keur,
    color: function(){ return 'var(--s1)'; },
    tip: function(i){ return labels[i] + ': ' + eur(wonValues[i]); }
  });
  var rows = list.slice().sort(function(a, b){ return b.value * b.probability - a.value * a.probability; });
  byId('deals').innerHTML = rows.length ? rows.map(function(d){
    return '<tr><td>' + esc(d.company) + '<div class="muted">' + esc(d.city) + '</div></td><td>' + esc(stageName(d.stage)) + '</td><td class="num">' + eur(d.value) + '</td><td class="num">' + pct(d.probability) + '</td><td class="num">' + eur(Math.round(d.value * d.probability)) + '</td><td>' + esc(d.next) + '</td><td>' + esc(ownerName(d.owner)) + '</td></tr>';
  }).join('') : '<tr><td colspan="7" class="empty">' + esc(T.none) + '</td></tr>';
}
chips(byId('owner'), [{ value: 'all', label: T.all }].concat(DATA.owners.map(function(o){ return { value: o.key, label: o.name }; })), state, function(v){ state = v; render(); });
render();
onResize(render);
`;

export function pipelineArtifact(locale: DemoLocale): string {
  const t = (de: string, en: string) => pick(locale, de, en);
  return artifactPage({
    locale,
    title: t('Vertriebs-Pipeline Q4', 'Sales pipeline Q4'),
    kicker: t('Vertrieb DACH', 'Sales DACH'),
    lede: t(
      'Offene Chancen, gewichteter Wert und Abschlüsse der letzten zwölf Monate',
      'Open opportunities, weighted value and deals won over the last twelve months'
    ),
    footer: t(
      'Quelle: CRM-Pipeline „Neukunden DACH“, Werte in Euro pro Jahr. Gewichtet = Wert × Wahrscheinlichkeit.',
      'Source: CRM pipeline “New customers DACH”, values in euros per year. Weighted = value × probability.'
    ),
    body: `
<div class="filters" id="owner"><span class="label">${t('Verantwortlich', 'Owner')}</span></div>
<section class="tiles">
  <div class="tile"><div class="label">${t('Pipeline gesamt', 'Total pipeline')}</div><div class="value" id="t-total"></div><div class="note">${t('Jahreswert offener Deals', 'Annual value of open deals')}</div></div>
  <div class="tile"><div class="label">${t('Gewichtet', 'Weighted')}</div><div class="value" id="t-weighted"></div><div class="note">${t('nach Abschlusswahrscheinlichkeit', 'by win probability')}</div></div>
  <div class="tile"><div class="label">${t('Offene Deals', 'Open deals')}</div><div class="value" id="t-open"></div></div>
  <div class="tile"><div class="label">${t('Ø Wahrscheinlichkeit', 'Avg. probability')}</div><div class="value" id="t-prob"></div><div class="note">${t('wertgewichtet', 'value-weighted')}</div></div>
  <div class="tile"><div class="label">${t('Gewonnen (12 Monate)', 'Won (12 months)')}</div><div class="value" id="t-won"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${t('Pipeline nach Phase', 'Pipeline by stage')}</h2><p class="sub">${t('Summe der Jahreswerte je Phase', 'Sum of annual values per stage')}</p><div class="chart" id="funnel"></div></div>
  <div class="card"><h2>${t('Gewonnen pro Monat', 'Won per month')}</h2><p class="sub">${t('Neuer Jahresvertragswert', 'New annual contract value')}</p><div class="chart" id="won"></div></div>
  <div class="card wide"><h2>${t('Offene Deals', 'Open deals')}</h2><p class="sub">${t('Sortiert nach gewichtetem Wert', 'Sorted by weighted value')}</p>
    <div class="tablewrap"><table><thead><tr><th>${t('Firma', 'Company')}</th><th>${t('Phase', 'Stage')}</th><th class="num">${t('Wert p. a.', 'Value p.a.')}</th><th class="num">${t('Wahrsch.', 'Prob.')}</th><th class="num">${t('Gewichtet', 'Weighted')}</th><th>${t('Nächster Schritt', 'Next step')}</th><th>${t('Verantwortlich', 'Owner')}</th></tr></thead><tbody id="deals"></tbody></table></div>
  </div>
</section>`,
    data: {
      stampLabel: t('Stand', 'As of'),
      owners: OWNERS,
      stages: STAGES.map((stage) => ({ key: stage.key, name: stage[locale] })),
      deals: DEALS.map((deal) => ({ ...deal, next: deal.next[locale] })),
      won: WON,
      t: {
        all: t('Alle', 'All'),
        deals: t('Deals', 'deals'),
        none: t('Keine offenen Deals', 'No open deals'),
        wonTitle: t('Gewonnen pro Monat', 'Won per month'),
      },
    },
    script: SCRIPT,
  });
}
