/**
 * Support KPI dashboard for November: tiles, new versus resolved tickets per
 * working day, tickets by category and the open SLA breaches filtered by
 * priority. The daily figures use the same formula as the Drive's
 * `ticket-statistik` CSV, so the two files agree.
 */
import type { DemoLocale } from '../../../../store/types';
import { artifactPage, pick } from './page';

const CATEGORIES: Record<DemoLocale, readonly string[]> = {
  de: ['Login/SSO', 'Mobile App', 'Plantafel', 'Schnittstellen', 'Abrechnung'],
  en: ['Login/SSO', 'Mobile app', 'Planning board', 'Integrations', 'Billing'],
};

type Day = {
  day: number;
  created: number;
  resolved: number;
  response: number;
  category: number;
};

/** Working days of November 2026, as in `ticket-statistik`. */
export function supportDays(): Day[] {
  const days: Day[] = [];
  for (let day = 1; day <= 30; day += 1) {
    // 0 = Sunday: November 1, 2026 is a Sunday.
    const weekday = (day + 6) % 7;
    if (weekday === 0 || weekday === 6) continue;
    const created = 14 + ((day * 7) % 11);
    days.push({
      day,
      created,
      resolved: created - 2 + ((day * 3) % 5),
      response: Number((2 + ((day * 13) % 23) / 10).toFixed(1)),
      category: day % 5,
    });
  }
  return days;
}

type Priority = 'P1' | 'P2' | 'P3';

const BREACHES: readonly {
  id: number;
  company: string;
  subject: { de: string; en: string };
  priority: Priority;
  overdueHours: number;
  assignee: string;
}[] = [
  {
    id: 2841,
    company: 'Donautal Logistik AG',
    subject: {
      de: 'SSO-Anmeldung schlägt für Disponenten fehl',
      en: 'SSO sign-in fails for dispatchers',
    },
    priority: 'P1',
    overdueHours: 3.5,
    assignee: 'Tobias Schmid',
  },
  {
    id: 2829,
    company: 'Hofmann Maschinenbau GmbH',
    subject: {
      de: 'Entra-ID-Gruppen werden nicht synchronisiert',
      en: 'Entra ID groups do not sync',
    },
    priority: 'P1',
    overdueHours: 1.5,
    assignee: 'David Novak',
  },
  {
    id: 2836,
    company: 'Stadtwerke Feldkirch',
    subject: {
      de: 'Plantafel lädt langsam ab 200 Aufträgen',
      en: 'Planning board slow above 200 jobs',
    },
    priority: 'P2',
    overdueHours: 6,
    assignee: 'David Novak',
  },
  {
    id: 2817,
    company: 'Bergwerk Outdoor GmbH',
    subject: {
      de: 'Push-Benachrichtigungen fehlen auf Android',
      en: 'Push notifications missing on Android',
    },
    priority: 'P2',
    overdueHours: 9,
    assignee: 'Tobias Schmid',
  },
  {
    id: 2822,
    company: 'Bäckerei Steinbauer GmbH',
    subject: { de: 'Rechnungsadresse ändern', en: 'Change billing address' },
    priority: 'P3',
    overdueHours: 20,
    assignee: 'Jonas Berger',
  },
  {
    id: 2810,
    company: 'Praxisgemeinschaft Dr. Weber',
    subject: {
      de: 'DSGVO-Auskunft: Export der Einsatzdaten',
      en: 'GDPR request: export of job data',
    },
    priority: 'P3',
    overdueHours: 30,
    assignee: 'Tobias Schmid',
  },
];

const SCRIPT = String.raw`
var T = DATA.t, prio = 'all';
var created = DATA.days.map(function(d){ return d.created; });
var resolved = DATA.days.map(function(d){ return d.resolved; });
function sum(a){ return a.reduce(function(s, v){ return s + v; }, 0); }
function dayLabel(d){ return dateText(new Date(2026, 10, d.day, 12), { day: 'numeric', month: 'short' }); }
byId('t-new').textContent = num(sum(created));
byId('t-resolved').textContent = num(sum(resolved));
byId('t-backlog').textContent = num(DATA.openAtStart + sum(created) - sum(resolved));
byId('t-response').textContent = num(sum(DATA.days.map(function(d){ return d.response; })) / DATA.days.length, 1) + ' h';
byId('t-sla').textContent = pct(DATA.slaRate, 1);
byId('t-csat').textContent = num(DATA.csat, 1) + ' / 5';
var counts = DATA.categories.map(function(){ return 0; });
DATA.days.forEach(function(d){ counts[d.category] += d.created; });
function renderCharts(){
  var labels = DATA.days.map(dayLabel);
  lineChart(byId('trend'), {
    label: T.trend, labels: labels, fmt: function(v){ return num(v); },
    series: [
      { name: T.created, values: created, color: 'var(--s1)' },
      { name: T.resolved, values: resolved, color: 'var(--s2)' }
    ]
  });
  hbars(byId('cats'), DATA.categories.map(function(c, i){ return { label: c, value: counts[i], color: 'var(--s1)', tip: c + ': ' + num(counts[i]) + ' ' + T.tickets }; })
    .sort(function(a, b){ return b.value - a.value; }), function(v){ return num(v); });
}
function renderBreaches(){
  var rows = DATA.breaches.filter(function(b){ return prio === 'all' || b.priority === prio; });
  byId('breaches').innerHTML = rows.length ? rows.map(function(b){
    var cls = b.priority === 'P1' ? 'crit' : b.priority === 'P2' ? 'warn' : 'idle';
    var icon = b.priority === 'P1' ? '■' : b.priority === 'P2' ? '▲' : '●';
    return '<tr><td class="muted">#' + b.id + '</td><td>' + esc(b.subject) + '<div class="muted">' + esc(b.company) + '</div></td><td><span class="status ' + cls + '"><i aria-hidden="true">' + icon + '</i>' + esc(b.priority) + '</span></td><td class="num">' + num(b.overdueHours, b.overdueHours % 1 ? 1 : 0) + ' h</td><td>' + esc(b.assignee) + '</td></tr>';
  }).join('') : '<tr><td colspan="5" class="empty">' + esc(T.none) + '</td></tr>';
}
chips(byId('prio'), [{ value: 'all', label: T.all }, { value: 'P1', label: 'P1' }, { value: 'P2', label: 'P2' }, { value: 'P3', label: 'P3' }], prio, function(v){ prio = v; renderBreaches(); });
renderCharts();
renderBreaches();
onResize(renderCharts);
`;

export function supportArtifact(locale: DemoLocale): string {
  const t = (de: string, en: string) => pick(locale, de, en);
  return artifactPage({
    locale,
    title: t('Support-KPIs November 2026', 'Support KPIs November 2026'),
    kicker: t('Customer Success · Support', 'Customer Success · Support'),
    lede: t(
      'Ticketeingang, Erstreaktion und SLA-Verletzungen im Überblick',
      'Ticket intake, first response and SLA breaches at a glance'
    ),
    footer: t(
      'Quelle: Helpdesk-Export „Ticket-Statistik November“, nur Arbeitstage. SLA-Ziele: P1 1 h, P2 4 h, P3 8 h Erstreaktion.',
      'Source: helpdesk export “Ticket statistics November”, working days only. SLA targets: P1 1 h, P2 4 h, P3 8 h first response.'
    ),
    body: `
<section class="tiles">
  <div class="tile"><div class="label">${t('Neue Tickets', 'New tickets')}</div><div class="value" id="t-new"></div></div>
  <div class="tile"><div class="label">${t('Gelöst', 'Resolved')}</div><div class="value" id="t-resolved"></div></div>
  <div class="tile"><div class="label">${t('Offen am Monatsende', 'Open at month end')}</div><div class="value" id="t-backlog"></div></div>
  <div class="tile"><div class="label">${t('Ø Erstreaktion', 'Avg. first response')}</div><div class="value" id="t-response"></div></div>
  <div class="tile"><div class="label">${t('SLA eingehalten', 'SLA met')}</div><div class="value" id="t-sla"></div><div class="note">${t('Ziel 95 %', 'Target 95%')}</div></div>
  <div class="tile"><div class="label">${t('Zufriedenheit (CSAT)', 'Satisfaction (CSAT)')}</div><div class="value" id="t-csat"></div></div>
</section>
<section class="grid">
  <div class="card"><h2>${t('Eingang und Lösungen', 'Created and resolved')}</h2><p class="sub">${t('Tickets pro Arbeitstag', 'Tickets per working day')}</p>
    <div class="legend"><span><span class="sw line" style="background:var(--s1)"></span>${t('Neu', 'Created')}</span><span><span class="sw line" style="background:var(--s2)"></span>${t('Gelöst', 'Resolved')}</span></div>
    <div class="chart" id="trend"></div></div>
  <div class="card"><h2>${t('Tickets nach Kategorie', 'Tickets by category')}</h2><p class="sub">${t('Häufigste Kategorie je Tag, nach Eingang gewichtet', 'Top category per day, weighted by intake')}</p><div class="chart" id="cats"></div></div>
  <div class="card wide"><h2>${t('Offene SLA-Verletzungen', 'Open SLA breaches')}</h2><p class="sub">${t('Erstreaktion überfällig', 'First response overdue')}</p>
    <div class="filters" id="prio"><span class="label">${t('Priorität', 'Priority')}</span></div>
    <div class="tablewrap"><table><thead><tr><th>${t('Ticket', 'Ticket')}</th><th>${t('Betreff', 'Subject')}</th><th>${t('Priorität', 'Priority')}</th><th class="num">${t('Überfällig', 'Overdue')}</th><th>${t('Zuständig', 'Assignee')}</th></tr></thead><tbody id="breaches"></tbody></table></div>
  </div>
</section>`,
    data: {
      days: supportDays(),
      categories: CATEGORIES[locale],
      openAtStart: 38,
      slaRate: 0.941,
      csat: 4.6,
      breaches: BREACHES.map((breach) => ({
        ...breach,
        subject: breach.subject[locale],
      })),
      t: {
        all: t('Alle', 'All'),
        created: t('Neu', 'Created'),
        resolved: t('Gelöst', 'Resolved'),
        tickets: t('Tickets', 'tickets'),
        trend: t('Eingang und Lösungen', 'Created and resolved'),
        none: t('Keine überfälligen Tickets', 'No overdue tickets'),
      },
    },
    script: SCRIPT,
  });
}
