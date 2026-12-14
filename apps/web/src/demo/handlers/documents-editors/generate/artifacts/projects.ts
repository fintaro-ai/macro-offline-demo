/**
 * Project status dashboard: one row per company project (the projects the
 * Tasks seed creates), with status, progress, budget and the next
 * milestone, a timeline of the coming months and a status filter. Dates are
 * days from today, so the page never goes stale.
 */
import type { DemoLocale } from '../../../../store/types';
import { artifactPage, pick } from './page';

type Status = 'done' | 'onTrack' | 'atRisk' | 'critical' | 'planned';

type Milestone = { day: number; name: { de: string; en: string } };

export const PROJECTS: readonly {
  name: { de: string; en: string };
  lead: string;
  status: Status;
  progress: number;
  budget: number;
  start: number;
  due: number;
  note: { de: string; en: string };
  milestones: readonly Milestone[];
}[] = [
  {
    name: { de: 'Release 4.3 „Gletscher“', en: 'Release 4.3 “Glacier”' },
    lead: 'Maximilian Gruber',
    status: 'atRisk',
    progress: 0.68,
    budget: 0.74,
    start: -40,
    due: 47,
    note: {
      de: 'Konfliktauflösung im Offline-Modus aufwendiger als geplant',
      en: 'Offline conflict resolution harder than planned',
    },
    milestones: [
      { day: 10, name: { de: 'Feature Freeze', en: 'Feature freeze' } },
      { day: 30, name: { de: 'QA-Runde abgeschlossen', en: 'QA round done' } },
      {
        day: 47,
        name: { de: 'Release & Release Notes', en: 'Release & release notes' },
      },
    ],
  },
  {
    name: { de: 'ISO/IEC 27001 & NIS2', en: 'ISO/IEC 27001 & NIS2' },
    lead: 'Lena Hofer',
    status: 'critical',
    progress: 0.52,
    budget: 0.81,
    start: -60,
    due: 60,
    note: {
      de: 'Lieferantenbewertung offen, Auditor-Termin fix',
      en: 'Supplier assessment open, audit date fixed',
    },
    milestones: [
      { day: 17, name: { de: 'Stage-1-Audit', en: 'Stage 1 audit' } },
      {
        day: 60,
        name: { de: 'Zertifizierungsaudit', en: 'Certification audit' },
      },
    ],
  },
  {
    name: { de: 'Kundenportal Relaunch', en: 'Customer Portal Relaunch' },
    lead: 'Lukas Mayer',
    status: 'onTrack',
    progress: 0.45,
    budget: 0.4,
    start: -45,
    due: 90,
    note: {
      de: 'Designsystem abgenommen, API-Anbindung läuft',
      en: 'Design system approved, API work in progress',
    },
    milestones: [
      {
        day: 24,
        name: { de: 'Beta für Pilotkunden', en: 'Beta for pilot customers' },
      },
      { day: 90, name: { de: 'Go-live', en: 'Go-live' } },
    ],
  },
  {
    name: { de: 'Expansion Deutschland 2027', en: 'Germany Expansion 2027' },
    lead: 'Sophie Wagner',
    status: 'onTrack',
    progress: 0.3,
    budget: 0.22,
    start: -30,
    due: 130,
    note: {
      de: 'Zwei von drei Stellen besetzt',
      en: 'Two of three roles hired',
    },
    milestones: [
      {
        day: 38,
        name: { de: 'Partnerprogramm startet', en: 'Partner program launch' },
      },
      {
        day: 56,
        name: { de: 'Büro München eröffnet', en: 'Munich office opens' },
      },
    ],
  },
  {
    name: { de: 'Jahresabschluss 2026', en: 'Annual Accounts 2026' },
    lead: 'Anna Steiner',
    status: 'onTrack',
    progress: 0.15,
    budget: 0.1,
    start: -5,
    due: 88,
    note: {
      de: 'Inventur geplant, Belege zu 80 % gebucht',
      en: 'Stocktake scheduled, 80% of receipts booked',
    },
    milestones: [
      { day: 24, name: { de: 'Inventur', en: 'Stocktake' } },
      {
        day: 88,
        name: {
          de: 'Übergabe an Steuerberatung',
          en: 'Handover to tax advisor',
        },
      },
    ],
  },
  {
    name: { de: 'Kampagne Q1 2027', en: 'Q1 2027 Campaign' },
    lead: 'Katharina Huber',
    status: 'planned',
    progress: 0.05,
    budget: 0.08,
    start: 10,
    due: 100,
    note: {
      de: 'Start nach Freigabe des Budgets',
      en: 'Starts once the budget is approved',
    },
    milestones: [
      {
        day: 31,
        name: {
          de: 'Messe-Landingpage live',
          en: 'Trade fair landing page live',
        },
      },
    ],
  },
  {
    name: {
      de: 'Onboarding Brauerei Kaltenbach',
      en: 'Kaltenbach Brewery Onboarding',
    },
    lead: 'Jonas Berger',
    status: 'done',
    progress: 1,
    budget: 0.92,
    start: -48,
    due: -14,
    note: { de: 'Abnahme unterschrieben', en: 'Acceptance signed' },
    milestones: [{ day: -14, name: { de: 'Abnahme', en: 'Acceptance' } }],
  },
];

const STATUS_NAMES: Record<Status, { de: string; en: string }> = {
  onTrack: { de: 'Im Plan', en: 'On track' },
  atRisk: { de: 'Gefährdet', en: 'At risk' },
  critical: { de: 'Kritisch', en: 'Critical' },
  planned: { de: 'Geplant', en: 'Planned' },
  done: { de: 'Abgeschlossen', en: 'Done' },
};

const SCRIPT = String.raw`
var T = DATA.t, filter = 'all';
var STATUS = {
  onTrack: { cls: 'good', icon: '●', color: 'var(--good)' },
  atRisk: { cls: 'warn', icon: '▲', color: 'var(--warn)' },
  critical: { cls: 'crit', icon: '■', color: 'var(--crit)' },
  planned: { cls: 'idle', icon: '○', color: 'var(--idle)' },
  done: { cls: 'done', icon: '✓', color: 'var(--s1)' }
};
function statusChip(s){ return '<span class="status ' + STATUS[s].cls + '"><i aria-hidden="true">' + STATUS[s].icon + '</i>' + esc(DATA.statusNames[s]) + '</span>'; }
function nextMilestone(p){ for (var i = 0; i < p.milestones.length; i++) if (p.milestones[i].day >= 0) return p.milestones[i]; return p.milestones[p.milestones.length - 1]; }
function shown(){ return DATA.projects.filter(function(p){ return filter === 'all' || p.status === filter; }); }
function count(s){ return DATA.projects.filter(function(p){ return p.status === s; }).length; }
byId('t-active').textContent = num(DATA.projects.filter(function(p){ return p.status !== 'done'; }).length);
byId('t-track').textContent = num(count('onTrack'));
byId('t-risk').textContent = num(count('atRisk') + count('critical'));
var upcoming = [];
DATA.projects.forEach(function(p){ p.milestones.forEach(function(m){ if (m.day >= 0 && m.day <= 30) upcoming.push(m); }); });
byId('t-miles').textContent = num(upcoming.length);
function renderTable(){
  var rows = shown();
  byId('rows').innerHTML = rows.length ? rows.map(function(p){
    var m = nextMilestone(p), over = p.budget > p.progress + 0.15 && p.status !== 'done';
    return '<tr><td>' + esc(p.name) + '<div class="muted">' + esc(p.note) + '</div></td><td>' + statusChip(p.status) + '</td><td><div class="progress"><span class="track"><span class="fill" style="width:' + Math.round(p.progress * 100) + '%"></span></span><span>' + pct(p.progress) + '</span></div></td><td class="num">' + pct(p.budget) + (over ? ' <span class="status warn"><i aria-hidden="true">▲</i></span>' : '') + '</td><td>' + esc(m.name) + '<div class="muted">' + dateText(addDays(m.day)) + '</div></td><td>' + esc(p.lead) + '</td></tr>';
  }).join('') : '<tr><td colspan="6" class="empty">' + esc(T.none) + '</td></tr>';
}
function renderTimeline(){
  var host = byId('timeline'), rows = shown();
  var w = chartWidth(host), label = Math.min(200, Math.max(110, w * 0.26)), pr = 14, rowH = 30, top = 22;
  var from = -30, to = 120, iw = w - label - pr, h = top + rows.length * rowH + 6;
  function x(day){ return label + (Math.max(from, Math.min(to, day)) - from) / (to - from) * iw; }
  var out = '<svg width="' + w + '" height="' + h + '" role="img" aria-label="' + esc(T.timeline) + '">';
  var d = addDays(from); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d <= addDays(to)) {
    var day = Math.round((d - addDays(0)) / 864e5), px = x(day).toFixed(1);
    out += '<line class="gridline" x1="' + px + '" x2="' + px + '" y1="' + (top - 6) + '" y2="' + h + '"/><text x="' + (+px + 4) + '" y="12">' + esc(dateText(d, { month: 'short' })) + '</text>';
    d.setMonth(d.getMonth() + 1);
  }
  rows.forEach(function(p, i){
    var y = top + i * rowH, x0 = x(p.start), x1 = x(p.due), bw = Math.max(2, x1 - x0);
    var name = p.name.length > 30 ? p.name.slice(0, 29) + '…' : p.name;
    out += '<text x="0" y="' + (y + 18) + '" style="fill:var(--ink)">' + esc(name) + '</text>';
    out += '<rect x="' + x0.toFixed(1) + '" y="' + (y + 8) + '" width="' + bw.toFixed(1) + '" height="12" rx="4" fill="var(--chip)" data-tip="' + esc(p.name + '\n' + dateText(addDays(p.start)) + ' – ' + dateText(addDays(p.due)) + '\n' + DATA.statusNames[p.status] + ' · ' + pct(p.progress)) + '"/>';
    out += '<rect x="' + x0.toFixed(1) + '" y="' + (y + 8) + '" width="' + (bw * p.progress).toFixed(1) + '" height="12" rx="4" fill="' + STATUS[p.status].color + '" pointer-events="none"/>';
    p.milestones.forEach(function(m){
      if (m.day < from || m.day > to) return;
      var mx = x(m.day), my = y + 14;
      out += '<path d="M' + mx.toFixed(1) + ',' + (my - 7) + 'l7,7l-7,7l-7,-7z" fill="var(--ink)" stroke="var(--surface)" stroke-width="2" data-tip="' + esc(m.name + '\n' + dateText(addDays(m.day), { weekday: 'short', day: 'numeric', month: 'long' })) + '"/>';
    });
  });
  var tx = x(0).toFixed(1);
  out += '<line class="ref" x1="' + tx + '" x2="' + tx + '" y1="' + (top - 6) + '" y2="' + h + '"/><text x="' + tx + '" y="' + (top - 8) + '" text-anchor="middle" style="fill:var(--ink)">' + esc(T.today) + '</text>';
  host.innerHTML = out + '</svg>';
}
function render(){ renderTable(); renderTimeline(); }
chips(byId('status'), [{ value: 'all', label: T.all }].concat(['onTrack', 'atRisk', 'critical', 'planned', 'done'].map(function(s){ return { value: s, label: DATA.statusNames[s] }; })), filter, function(v){ filter = v; render(); });
render();
onResize(renderTimeline);
`;

export function projectsArtifact(locale: DemoLocale): string {
  const t = (de: string, en: string) => pick(locale, de, en);
  return artifactPage({
    locale,
    title: t('Projektstatus Portfolio', 'Project portfolio status'),
    kicker: t('Produkt & Geschäftsführung', 'Product & management'),
    lede: t(
      'Fortschritt, Budget und Meilensteine aller laufenden Projekte',
      'Progress, budget and milestones of every running project'
    ),
    footer: t(
      'Quelle: Projekte in Macro, Budget als Anteil des freigegebenen Budgets. ▲ beim Budget: Verbrauch liegt über dem Fortschritt.',
      'Source: projects in Macro, budget as a share of the approved budget. ▲ next to budget: spend is ahead of progress.'
    ),
    body: `
<div class="filters" id="status"><span class="label">${t('Status', 'Status')}</span></div>
<section class="tiles">
  <div class="tile"><div class="label">${t('Aktive Projekte', 'Active projects')}</div><div class="value" id="t-active"></div></div>
  <div class="tile"><div class="label">${t('Im Plan', 'On track')}</div><div class="value" id="t-track"></div></div>
  <div class="tile"><div class="label">${t('Gefährdet oder kritisch', 'At risk or critical')}</div><div class="value" id="t-risk"></div></div>
  <div class="tile"><div class="label">${t('Meilensteine in 30 Tagen', 'Milestones in 30 days')}</div><div class="value" id="t-miles"></div></div>
</section>
<section class="grid">
  <div class="card wide"><h2>${t('Zeitplan', 'Timeline')}</h2><p class="sub">${t('Laufzeit, Fortschritt (gefüllt) und Meilensteine (◆)', 'Duration, progress (filled) and milestones (◆)')}</p><div class="chart" id="timeline"></div></div>
  <div class="card wide"><h2>${t('Projekte', 'Projects')}</h2>
    <div class="tablewrap"><table><thead><tr><th>${t('Projekt', 'Project')}</th><th>${t('Status', 'Status')}</th><th>${t('Fortschritt', 'Progress')}</th><th class="num">${t('Budget', 'Budget')}</th><th>${t('Nächster Meilenstein', 'Next milestone')}</th><th>${t('Leitung', 'Lead')}</th></tr></thead><tbody id="rows"></tbody></table></div>
  </div>
</section>`,
    data: {
      stampLabel: t('Stand', 'As of'),
      projects: PROJECTS.map((project) => ({
        ...project,
        name: project.name[locale],
        note: project.note[locale],
        milestones: project.milestones.map((milestone) => ({
          day: milestone.day,
          name: milestone.name[locale],
        })),
      })),
      statusNames: Object.fromEntries(
        Object.entries(STATUS_NAMES).map(([key, name]) => [key, name[locale]])
      ),
      t: {
        all: t('Alle', 'All'),
        today: t('Heute', 'Today'),
        timeline: t('Zeitplan', 'Timeline'),
        none: t(
          'Keine Projekte mit diesem Status',
          'No projects with this status'
        ),
      },
    },
    script: SCRIPT,
  });
}
