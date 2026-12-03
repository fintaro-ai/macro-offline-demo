// Dashboard entry point (index.html loads only this module).
// Boots from URL params, keeps one state object and renders every section
// from it. The agent modules (panel.js, tour.js) are loaded with dynamic
// import() so the dashboard still renders while they are missing.
// "Today" always comes from dataset.meta.today, never from the clock.

import {
  CATEGORIES,
  SCENARIOS,
  RESERVE_EUR,
  addDays,
  monthKey,
  formatEUR,
  formatDate,
  formatMonth,
  balanceSeries,
  forecastSeries,
  monthlyTotals,
  categoryBreakdown,
  kpis,
  kpiMonths,
  upcoming,
  alerts,
  daysBetween,
} from '../data/model.js';
import { createDemoData } from '../data/demo.js';
import { parseDataset } from '../data/import.js';
import { buildAgentLog } from '../agent/log.js';
import { renderLineChart, renderBarChart, renderHBarChart } from './charts.js';

const CATEGORY_LABEL = new Map(CATEGORIES.map((c) => [c.id, c.label]));
const LEVEL_LABEL = { critical: 'Kritisch', warning: 'Warnung', info: 'Hinweis', ok: 'OK' };
const UPCOMING_DAYS = 45;
const TX_RENDER_LIMIT = 500;
const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

const state = {
  dataset: null,
  scenario: 'base',
  filter: { category: 'all', q: '', status: 'all' },
  theme: null,
  hour: 18,
};

const runtime = { panel: null, tour: null, tourInstance: null, tourSpeed: 'normal', tourTimer: 0 };

// ---------- DOM helpers ----------

const $ = (sel) => document.querySelector(sel);
const byTestId = (id) => document.querySelector(`[data-testid="${id}"]`);

function h(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : String(c));
  }
  return node;
}

// Static, trusted icon markup (never contains data).
const ICON_SVG = {
  critical: '<svg viewBox="0 0 20 20" focusable="false"><circle cx="10" cy="10" r="9" class="ic-critical"/><path d="M10 5.6v5.6" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14.3" r="1.25" fill="#fff"/></svg>',
  warning: '<svg viewBox="0 0 20 20" focusable="false"><path d="M8.6 2.4a1.6 1.6 0 0 1 2.8 0l7.4 13.2a1.6 1.6 0 0 1-1.4 2.4H2.6a1.6 1.6 0 0 1-1.4-2.4Z" class="ic-warning"/><path d="M10 7v4.6" stroke="#0b0b0b" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14.6" r="1.2" fill="#0b0b0b"/></svg>',
  good: '<svg viewBox="0 0 20 20" focusable="false"><circle cx="10" cy="10" r="9" class="ic-good"/><path d="m6 10.2 2.7 2.7L14.2 7.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  info: '<svg viewBox="0 0 20 20" focusable="false"><circle cx="10" cy="10" r="9" class="ic-info"/><circle cx="10" cy="6" r="1.25" fill="#fff"/><path d="M10 9v5.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  up: '<svg viewBox="0 0 16 16" focusable="false"><path d="M8 13V3.5M4 7.5l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 16 16" focusable="false"><path d="M8 3v9.5M4 8.5l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function icon(name, large = false) {
  const span = h('span', { class: `status-icon${large ? ' status-icon--lg' : ''}`, 'aria-hidden': 'true' });
  span.innerHTML = ICON_SVG[name] || '';
  return span;
}

// The info level in alerts means "all good" (reserve holds) and gets the good icon.
const ALERT_ICON = { critical: 'critical', warning: 'warning', info: 'good' };

// ---------- formatting helpers ----------

const signedEUR = (n) => (n > 0 ? `+${formatEUR(n)}` : formatEUR(n));
// Tabular figures widen the hyphen-minus and centre it in a figure-wide box
// ('- 204,70 €'); the true minus sign U+2212 fills that box like '+' does.
const tabMinus = (s) => String(s).replace(/^-/, '\u2212');
const amountClass = (n) => (n > 0 ? 'amount-pos' : 'amount-neg');
const dayMonth = (iso) => formatDate(iso).slice(0, 6);
const decimalDE = (n, d = 1) => n.toFixed(d).replace('.', ',');
const roundCents = (n) => Math.round(n * 100) / 100;

function monthRange(list) {
  if (!list.length) return '';
  const first = list[0].label;
  const last = list[list.length - 1].label;
  if (first === last) return first;
  const [m1, y1] = first.split(' ');
  const [, y2] = last.split(' ');
  return y1 === y2 ? `${m1}–${last}` : `${first} – ${last}`;
}

function inDays(today, iso) {
  const n = daysBetween(today, iso);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  return n > 0 ? `in ${n} Tagen` : `vor ${-n} Tagen`;
}

// ---------- header, theme, import status ----------

function renderHeader() {
  const ds = state.dataset;
  const isDemo = ds.meta.source === 'demo';
  const badge = byTestId('mode-badge');
  badge.textContent = isDemo ? 'Offline-Demo' : 'Lokale Daten';
  badge.dataset.source = isDemo ? 'demo' : 'local';
  $('#header-sub').textContent = `Liquiditätsübersicht · Stand ${formatDate(ds.meta.today)}`;
  $('#demo-reset').hidden = isDemo;
}

function prefersDark() {
  return Boolean(window.matchMedia) && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : prefersDark();
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
    state.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
    state.theme = null;
  }
  byTestId('theme-toggle').setAttribute('aria-pressed', String(isDark()));
}

function setStatus(message, kind = 'info', details = []) {
  const el = byTestId('import-status');
  el.classList.toggle('is-error', kind === 'error');
  el.classList.toggle('is-ok', kind === 'ok');
  el.textContent = '';
  if (kind === 'error') el.append(icon('critical'));
  else if (kind === 'ok') el.append(icon('good'));
  else if (kind === 'warning') el.append(icon('warning'));
  const body = h('div', { class: 'import-status-text' }, h('span', { text: message }));
  if (details.length) {
    const shown = details.slice(0, 5);
    const list = h('ul', { class: 'import-status-details' }, shown.map((d) => h('li', { text: d })));
    if (details.length > shown.length) list.append(h('li', { text: `… und ${details.length - shown.length} weitere` }));
    body.append(list);
  }
  el.append(body);
}

// ---------- KPI tiles ----------

function fillKpi(id, label, value, extras, unit) {
  const tile = byTestId(id);
  tile.textContent = '';
  tile.append(
    h('h3', { class: 'kpi-label', id: `${id}-label`, text: label }),
    h('div', { class: 'kpi-figure' },
      h('p', { class: 'kpi-value', text: value }),
      unit ? h('span', { class: 'kpi-unit', text: unit }) : null),
    ...extras,
  );
}

function renderKpis() {
  const ds = state.dataset;
  const today = ds.meta.today;
  const k = kpis(ds);
  // Only full months inside the data count (none before the opening date).
  const full = kpiMonths(ds);
  const range = monthRange(full);
  const start = ds.meta.openingDate || today;
  $('#kpi-meta').textContent = `Stand ${formatDate(today)}`;

  const headroom = roundCents(k.balance - RESERVE_EUR);
  const reserveOk = headroom >= 0;
  fillKpi('kpi-balance', 'Kontostand', formatEUR(k.balance), [
    h('p', { class: 'kpi-status' },
      icon(reserveOk ? 'good' : 'critical'),
      h('span', { text: reserveOk
        ? `${formatEUR(headroom)} über der Mindestreserve (${formatEUR(RESERVE_EUR)})`
        : `${formatEUR(-headroom)} unter der Mindestreserve (${formatEUR(RESERVE_EUR)})` })),
    h('p', { class: 'kpi-sub', text: `Gebuchter Stand am ${formatDate(today)}` }),
  ]);

  fillKpi('kpi-net30', 'Netto (30 Tage)', tabMinus(signedEUR(k.net30)), [
    h('p', { class: 'kpi-sub' }, 'Einnahmen minus Ausgaben, ', h('span', { class: 'nowrap', text: `${dayMonth(addDays(today, -29))}–${formatDate(today)}` })),
  ]);

  if (!full.length) {
    // No full month of data yet: an average would be a guess.
    const since = h('span', { class: 'nowrap', text: `seit ${formatDate(start)}` });
    fillKpi('kpi-burn', 'Burn-Rate', 'noch offen', [
      h('p', { class: 'kpi-sub' }, 'Noch kein voller Monat mit Daten ', since),
    ]);
    fillKpi('kpi-runway', 'Runway', 'noch offen', [
      h('p', { class: 'kpi-sub' }, 'Folgt nach dem ersten vollen Monat mit Daten'),
    ]);
  } else {
    fillKpi('kpi-burn', 'Burn-Rate', formatEUR(k.burn3m), [
      h('p', { class: 'kpi-sub' }, 'Ø Ausgaben pro Monat, ', h('span', { class: 'nowrap', text: range })),
    ], 'pro Monat');

    const runwayValue = k.runwayMonths === null
      ? 'unbegrenzt'
      : `${decimalDE(k.runwayMonths)} ${k.runwayMonths === 1 ? 'Monat' : 'Monate'}`;
    fillKpi('kpi-runway', 'Runway', runwayValue, [
      h('p', { class: 'kpi-sub' },
        k.runwayMonths === null ? `Ø Netto ${signedEUR(k.avgNet3m)} pro Monat ` : `Reicht bei Ø Netto ${tabMinus(formatEUR(k.avgNet3m))} pro Monat `,
        h('span', { class: 'nowrap', text: `(${range})` }),
        k.runwayMonths === null ? ' – kein Kapitalverzehr' : ''),
    ]);
  }

  const net = roundCents(k.upcomingIn30 - k.upcomingOut30);
  const flow = h('div', { class: 'kpi-flow' },
    h('span', {}, h('span', {}, icon('up'), ' Eingänge'), h('b', { text: `+${formatEUR(k.upcomingIn30)}` })),
    h('span', {}, h('span', {}, icon('down'), ' Ausgänge'), h('b', { text: tabMinus(formatEUR(-k.upcomingOut30)) })));
  fillKpi('kpi-upcoming', 'Geplant (30 Tage)', tabMinus(signedEUR(net)), [flow]);
}

// ---------- balance chart ----------

function lowPoint(points) {
  let low = points[0];
  for (const p of points) if (p.balance < low.balance) low = p;
  return low;
}

function renderBalance() {
  const ds = state.dataset;
  const sc = SCENARIOS[state.scenario] || SCENARIOS.base;
  const actual = balanceSeries(ds);
  const forecast = forecastSeries(ds, sc.id);
  const breach = forecast.find((p) => p.balance < RESERVE_EUR) || null;
  const low = lowPoint(forecast);
  const end = forecast[forecast.length - 1];
  const hasForecast = forecast.length > 1;
  const level = sc.id === 'base' ? 'critical' : 'warning';

  $('#balance-sub').textContent = hasForecast
    ? `Ist-Verlauf ab ${formatDate(actual[0].date)}, Prognose bis ${formatDate(end.date)} · Szenario „${sc.label}“`
    : `Ist-Verlauf ab ${formatDate(actual[0].date)} · keine geplanten Buchungen für eine Prognose`;

  document.querySelectorAll('[data-testid="scenario-toggle"] button').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.scenario === sc.id));
  });

  const callout = $('#balance-callout');
  callout.textContent = '';
  callout.dataset.level = breach ? level : 'good';
  const breachToday = Boolean(breach && breach.date === ds.meta.today);
  if (hasForecast && breachToday) {
    const back = forecast.find((p) => p.date > ds.meta.today && p.balance >= RESERVE_EUR);
    callout.append(icon(level), h('p', {},
      h('strong', { text: `${LEVEL_LABEL[level]}: Reserve schon heute unterschritten. ` }),
      h('span', { text: `Der Kontostand liegt mit ${formatEUR(breach.balance)} unter der Mindestreserve; im Szenario „${sc.label}“ ${back ? `erst ab ${formatDate(back.date)} wieder darüber` : `bis ${formatDate(end.date)} nicht wieder darüber`}. Endstand ${formatDate(end.date)}: ${formatEUR(end.balance)}.` })));
  } else if (hasForecast && breach) {
    callout.append(icon(level), h('p', {},
      h('strong', { text: `${LEVEL_LABEL[level]}: Reserve unterschritten am ${formatDate(breach.date)}. ` }),
      h('span', { text: `Im Szenario „${sc.label}“ fällt der Kontostand auf ${formatEUR(breach.balance)}; Endstand ${formatDate(end.date)}: ${formatEUR(end.balance)}.` })));
  } else if (hasForecast) {
    callout.append(icon('good'), h('p', {},
      h('strong', { text: 'OK: Reserve hält. ' }),
      h('span', { text: `Tiefststand im Szenario „${sc.label}“ ${formatEUR(low.balance)} am ${formatDate(low.date)}; Endstand ${formatDate(end.date)}: ${formatEUR(end.balance)}.` })));
  }

  const series = [{ id: 'actual', label: 'Ist-Kontostand', points: actual }];
  if (hasForecast) series.push({ id: 'forecast', label: `Prognose (${sc.label})`, points: forecast, dashed: true });

  const aria = [
    `Liniendiagramm Kontostand von ${formatDate(actual[0].date)} bis ${formatDate(ds.meta.today)}: heute ${formatEUR(actual[actual.length - 1].balance)}.`,
    hasForecast ? `Gestrichelte Prognose im Szenario „${sc.label}“ bis ${formatDate(end.date)}, Endstand ${formatEUR(end.balance)}.` : '',
    hasForecast ? (breach
      ? (breachToday
        ? `Liegt schon heute unter der Mindestreserve von ${formatEUR(RESERVE_EUR)}.`
        : `Unterschreitet die Mindestreserve von ${formatEUR(RESERVE_EUR)} am ${formatDate(breach.date)}.`)
      : `Bleibt über der Mindestreserve von ${formatEUR(RESERVE_EUR)}, Tiefststand ${formatEUR(low.balance)}.`) : '',
  ].filter(Boolean).join(' ');

  renderLineChart(byTestId('chart-balance'), {
    series,
    reserve: RESERVE_EUR,
    reserveLabel: `Mindestreserve ${formatEUR(RESERVE_EUR)}`,
    formatY: formatEUR,
    formatX: formatDate,
    formatXTick: (iso) => formatMonth(monthKey(iso)),
    splitDate: ds.meta.today,
    splitLabel: 'Heute',
    markers: hasForecast && breach
      ? [{ date: breach.date, value: breach.balance, level, label: `Reserve unterschritten (${formatDate(breach.date)})` }]
      : [],
    tooltipNote: (date) => (date > ds.meta.today ? `Prognose · ${inDays(ds.meta.today, date)}` : (date === ds.meta.today ? 'Heute' : null)),
    ariaLabel: aria,
    tableCaption: `Kontostand (Ist) und Prognose „${sc.label}“ in Euro`,
  });
}

// ---------- monthly + category charts ----------

function renderMonthly() {
  const ds = state.dataset;
  const all = monthlyTotals(ds, { months: 12 });
  // Months before the data starts (openingDate) hold no bookings. Drop them so that an
  // import with a short history does not show a half-empty chart.
  const startKey = monthKey(ds.meta.openingDate || all[0].month);
  const first = all.findIndex((m) => m.month >= startKey || m.income !== 0 || m.expense !== 0);
  const months = all.slice(first < 0 ? all.length - 1 : first);
  const last = months[months.length - 1];
  // Today's month is still running unless today is its last day.
  const partial = monthKey(addDays(ds.meta.today, 1)) === monthKey(ds.meta.today);
  const until = formatDate(ds.meta.today);
  $('#monthly-sub').textContent = `Gebuchte Beträge ${months[0].label} – ${last.label}${partial ? ` · ${last.label} erst bis ${until} gebucht (heller dargestellt)` : ''}`;
  const maxIncome = months.reduce((a, m) => (m.income > a.income ? m : a), months[0]);
  // The last complete month: today's month itself when today is its last day.
  const lastFull = partial ? months[months.length - 2] : last;
  const lastFullText = lastFull
    ? ` Letzter voller Monat ${lastFull.label}: Einnahmen ${formatEUR(lastFull.income)}, Ausgaben ${formatEUR(lastFull.expense)}.`
    : '';
  const partialText = partial ? ` ${last.label} läuft noch (Stand ${until}).` : '';
  renderBarChart(byTestId('chart-monthly'), {
    groups: months.map((m, i) => {
      const running = partial && i === months.length - 1;
      return {
        key: m.month,
        label: m.label,
        title: running ? `${m.label} · läuft, Stand ${until}` : m.label,
        partial: running,
        values: { income: m.income, expense: m.expense },
        net: m.net,
      };
    }),
    series: [{ id: 'income', label: 'Einnahmen' }, { id: 'expense', label: 'Ausgaben' }],
    formatY: formatEUR,
    netLabel: 'Netto',
    ariaLabel: `Säulendiagramm Einnahmen und Ausgaben pro Monat, ${months[0].label} bis ${last.label}. Höchste Einnahmen im ${maxIncome.label}: ${formatEUR(maxIncome.income)}.${lastFullText}${partialText}`,
    tableCaption: 'Einnahmen, Ausgaben und Netto pro Monat in Euro',
  });
}

function renderCategories() {
  const ds = state.dataset;
  const to = ds.meta.today;
  const from = addDays(to, -89);
  const items = categoryBreakdown(ds, { from, to, kind: 'expense' });
  const sum = items.reduce((s, it) => s + it.total, 0);
  $('#categories-sub').textContent = `Gebuchte Ausgaben ${formatDate(from)} – ${formatDate(to)} · Summe ${formatEUR(roundCents(sum))}`;
  renderHBarChart(byTestId('chart-categories'), {
    items,
    formatValue: formatEUR,
    shareLabel: 'der Ausgaben',
    itemLabel: 'Kategorie',
    valueLabel: 'Betrag',
    emptyText: 'Keine Ausgaben in den letzten 90 Tagen.',
    ariaLabel: items.length
      ? `Balkendiagramm Ausgaben nach Kategorie der letzten 90 Tage: ${items.map((it) => `${it.label} ${formatEUR(it.total)}`).join(', ')}.`
      : 'Keine Ausgaben in den letzten 90 Tagen.',
    tableCaption: `Ausgaben nach Kategorie, ${formatDate(from)} – ${formatDate(to)}`,
  });
}

// ---------- alerts + upcoming ----------

function renderAlerts() {
  const ds = state.dataset;
  const list = alerts(ds);
  const counts = list.reduce((acc, a) => ({ ...acc, [a.level]: (acc[a.level] || 0) + 1 }), {});
  const parts = [];
  if (counts.critical) parts.push(`${counts.critical} kritisch`);
  if (counts.warning) parts.push(`${counts.warning} ${counts.warning === 1 ? 'Warnung' : 'Warnungen'}`);
  // Info alerts mean "reserve holds": labelled and counted as "OK", like the item itself.
  if (counts.info) parts.push(`${counts.info} OK`);
  $('#alerts-sub').textContent = `${parts.join(' · ') || 'Keine Hinweise'} · nächste 30 Tage und Prognose`;

  const ul = $('#alert-list');
  ul.textContent = '';
  for (const a of list) {
    const current = a.scenario && a.scenario === state.scenario;
    const levelLabel = a.level === 'info' ? 'OK' : LEVEL_LABEL[a.level] || a.level;
    ul.append(h('li', {
      class: `alert${current ? ' is-current' : ''}`,
      'data-testid': 'alert-item',
      'data-level': a.level,
      'data-id': a.id,
    },
    icon(ALERT_ICON[a.level] || 'info', true),
    h('div', { class: 'alert-body' },
      h('p', { class: 'alert-head' },
        h('span', { class: 'alert-level', text: levelLabel }),
        a.date ? h('span', { class: 'alert-date', text: formatDate(a.date) }) : null,
        current ? h('span', { class: 'alert-tag', text: 'Gewähltes Szenario' }) : null),
      h('p', { class: 'alert-title', text: a.title }),
      h('p', { class: 'alert-detail', text: a.detail }))));
  }
  if (!list.length) ul.append(h('li', { class: 'alert', 'data-level': 'info' }, icon('good', true), h('p', { text: 'Keine Hinweise.' })));
}

function renderUpcoming() {
  const ds = state.dataset;
  const today = ds.meta.today;
  const rows = upcoming(ds, { days: UPCOMING_DAYS });
  const end = addDays(today, UPCOMING_DAYS);
  $('#upcoming-sub').textContent = `${rows.length} geplante ${rows.length === 1 ? 'Buchung' : 'Buchungen'} bis ${formatDate(end)} (${UPCOMING_DAYS} Tage)`;
  $('#upcoming-caption').textContent = `Geplante Zahlungen von ${formatDate(addDays(today, 1))} bis ${formatDate(end)}`;

  const body = $('#upcoming-body');
  body.textContent = '';
  const frag = document.createDocumentFragment();
  let inSum = 0;
  let outSum = 0;
  for (const tx of rows) {
    if (tx.amount > 0) inSum += Math.round(tx.amount * 100);
    else outSum += Math.round(-tx.amount * 100);
    const secondary = [tx.counterparty, CATEGORY_LABEL.get(tx.category)].filter(Boolean).join(' · ');
    frag.append(h('tr', { 'data-testid': 'upcoming-row', 'data-id': tx.id },
      h('td', { class: 'date' }, formatDate(tx.date), h('span', { class: 'secondary', text: inDays(today, tx.date) })),
      h('td', {}, h('span', { text: tx.label }), secondary ? h('span', { class: 'secondary', text: secondary }) : null),
      h('td', { class: `num ${amountClass(tx.amount)}`, text: tabMinus(signedEUR(tx.amount)) })));
  }
  if (!rows.length) {
    frag.append(h('tr', {}, h('td', { class: 'cell-empty', colspan: 3, text: `Keine geplanten Zahlungen in den nächsten ${UPCOMING_DAYS} Tagen.` })));
  }
  body.append(frag);

  const foot = $('#upcoming-foot');
  foot.textContent = '';
  if (rows.length) {
    foot.append(h('tr', {},
      h('td', { colspan: 2 }, 'Summe: Eingänge ', h('b', { class: 'amount-pos', text: `+${formatEUR(inSum / 100)}` }), ' · Ausgänge ', h('b', { text: tabMinus(formatEUR(-outSum / 100)) })),
      h('td', { class: 'num' }, h('b', { text: tabMinus(signedEUR((inSum - outSum) / 100)) }))));
  }
}

// ---------- agent log ----------

function renderAgent() {
  const ds = state.dataset;
  const el = $('#agent-panel');
  const hh = String(state.hour).padStart(2, '0');
  $('#agent-sub').textContent = `Stündliche Prüfungen 08:00–18:00 am ${formatDate(ds.meta.today)} · Stand ${hh}:00${state.hour >= 18 ? ' mit Tagesabschluss' : ''}`;
  if (runtime.panel) {
    try {
      runtime.panel.renderAgentPanel(el, ds, { hour: state.hour });
      return;
    } catch (err) {
      console.warn('Agent-Panel konnte nicht gerendert werden:', err);
    }
  }
  renderAgentFallback(el, ds);
}

// Minimal timeline while panel.js is unavailable.
function renderAgentFallback(el, ds) {
  const log = buildAgentLog(ds);
  const hh = `${String(state.hour).padStart(2, '0')}:00`;
  el.textContent = '';
  const ul = h('ul', { class: 'agent-fallback' });
  for (const e of log.entries.filter((x) => x.time <= hh)) {
    ul.append(h('li', {}, h('time', { text: e.time }), h('div', {}, h('strong', { text: `${LEVEL_LABEL[e.level] || e.level} · ${e.title}` }), h('span', { text: e.text }))));
  }
  el.append(ul);
}

// ---------- transactions ----------

function fillCategoryOptions() {
  const sel = byTestId('filter-category');
  if (sel.options.length) return;
  sel.append(h('option', { value: 'all', text: 'Alle Kategorien' }));
  for (const c of CATEGORIES) sel.append(h('option', { value: c.id, text: c.label }));
}

function txMatches(tx, q) {
  if (!q) return true;
  const hay = [
    tx.label,
    tx.counterparty || '',
    CATEGORY_LABEL.get(tx.category) || tx.category,
    formatDate(tx.date),
    formatEUR(tx.amount).replace(/ /g, ' '),
    tx.status === 'planned' ? 'geplant' : 'gebucht',
  ].join(' ').toLowerCase();
  return q.split(/\s+/).filter(Boolean).every((word) => hay.includes(word));
}

function txRow(tx) {
  const planned = tx.status === 'planned';
  const category = CATEGORY_LABEL.get(tx.category) || tx.category;
  const status = planned ? 'geplant' : 'gebucht';
  return h('tr', { 'data-testid': 'tx-row', 'data-id': tx.id, class: planned ? 'tx-planned' : null },
    h('td', { class: 'date', text: formatDate(tx.date) }),
    h('td', {},
      h('span', { text: tx.label }),
      tx.counterparty ? h('span', { class: 'secondary', text: tx.counterparty }) : null,
      // Phones hide the category and status columns; this line carries them instead.
      h('span', { class: 'secondary tx-meta', text: `${category} · ${status}` })),
    h('td', { class: 'tx-col-category', text: category }),
    h('td', { class: 'tx-col-status' }, h('span', { class: `chip${planned ? ' chip--planned' : ''}`, text: status })),
    h('td', { class: `num ${amountClass(tx.amount)}`, text: tabMinus(signedEUR(tx.amount)) }));
}

function renderTransactions() {
  const ds = state.dataset;
  const { category, q, status } = state.filter;
  const query = q.trim().toLowerCase();
  const all = ds.transactions;
  const matched = all.filter((tx) =>
    (category === 'all' || tx.category === category)
    && (status === 'all' || tx.status === status)
    && txMatches(tx, query));

  // Booked newest first, then planned in date order (soonest first).
  const booked = matched.filter((tx) => tx.status === 'booked').sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const planned = matched.filter((tx) => tx.status === 'planned').sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const body = $('#tx-body');
  body.textContent = '';
  const frag = document.createDocumentFragment();
  let budget = TX_RENDER_LIMIT;
  const group = (label, list) => {
    if (!list.length || budget <= 0) return;
    if (booked.length && planned.length) {
      frag.append(h('tr', { class: 'group-row' }, h('th', { colspan: 5, scope: 'colgroup', text: `${label} · ${list.length}` })));
    }
    for (const tx of list.slice(0, budget)) frag.append(txRow(tx));
    budget -= list.length;
  };
  group('Gebucht – neueste zuerst', booked);
  group('Geplant – nächste zuerst', planned);
  if (!matched.length) {
    frag.append(h('tr', {}, h('td', { class: 'cell-empty', colspan: 5, text: 'Keine Buchungen für diese Filter.' })));
  }
  body.append(frag);

  const shown = Math.min(matched.length, TX_RENDER_LIMIT);
  const filtered = matched.length !== all.length;
  $('#tx-count').textContent = matched.length > TX_RENDER_LIMIT
    ? `${shown} von ${matched.length} Treffern angezeigt – Filter eingrenzen`
    : `${matched.length} von ${all.length} Buchungen${filtered ? ' (gefiltert)' : ''}`;
  const bookedCount = all.filter((tx) => tx.status === 'booked').length;
  $('#tx-sub').textContent = `${bookedCount} gebucht, ${all.length - bookedCount} geplant · ${ds.meta.label || ''}`.replace(/ · $/, '');
}

// ---------- render orchestration ----------

function renderAll() {
  renderHeader();
  renderKpis();
  renderBalance();
  renderMonthly();
  renderCategories();
  renderAlerts();
  renderUpcoming();
  renderAgent();
  renderTransactions();
}

function syncFilterControls() {
  byTestId('filter-category').value = state.filter.category;
  byTestId('filter-search').value = state.filter.q;
  $('#filter-status').value = state.filter.status;
}

// A real calendar date in ISO form: addDays normalises '2026-02-31', so only a valid date round-trips.
function isIsoDate(value) {
  try {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
  } catch {
    return false;
  }
}

function isDataset(ds) {
  return Boolean(ds && ds.meta && isIsoDate(ds.meta.today) && Array.isArray(ds.transactions));
}

function loadDataset(ds) {
  if (!isDataset(ds)) throw new TypeError('loadDataset: ungültiges Dataset (meta.today und transactions erforderlich).');
  state.dataset = ds;
  state.filter = { category: 'all', q: '', status: 'all' };
  syncFilterControls();
  renderAll();
  return true;
}

function setScenario(id) {
  if (!Object.prototype.hasOwnProperty.call(SCENARIOS, id)) return false;
  state.scenario = id;
  if (state.dataset) {
    renderBalance();
    renderAlerts();
  }
  return true;
}

function getState() {
  return {
    dataset: state.dataset,
    scenario: state.scenario,
    filter: { ...state.filter },
    theme: state.theme,
    hour: state.hour,
  };
}

// ---------- agent tour ----------

function watchTour() {
  clearInterval(runtime.tourTimer);
  const tick = () => {
    const running = Boolean(window.__tour && window.__tour.running);
    if (running) document.body.dataset.tour = 'running';
    else delete document.body.dataset.tour;
    if (!running) clearInterval(runtime.tourTimer);
  };
  runtime.tourTimer = setInterval(tick, 250);
  tick();
}

function startTour() {
  const mod = runtime.tour;
  if (!mod) {
    setStatus('Die Agent-Tour ist gerade nicht verfügbar.', 'warning');
    return;
  }
  if (window.__tour && window.__tour.running) return;
  try {
    if (runtime.tourInstance && runtime.tourInstance.state && runtime.tourInstance.state.running) return;
    runtime.tourInstance = mod.createTour({ speed: runtime.tourSpeed });
    const started = runtime.tourInstance.start();
    Promise.resolve(started).catch((err) => console.warn('Agent-Tour abgebrochen:', err));
    watchTour();
  } catch (err) {
    console.warn('Agent-Tour konnte nicht gestartet werden:', err);
  }
}

function stopTour() {
  try {
    if (runtime.tourInstance) runtime.tourInstance.stop();
  } catch (err) {
    console.warn('Agent-Tour konnte nicht gestoppt werden:', err);
  }
  watchTour();
}

// ---------- events ----------

async function handleImport(event) {
  const input = event.target;
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    if (file.size > MAX_IMPORT_BYTES) {
      setStatus(`Import fehlgeschlagen: „${file.name}“ ist größer als 10 MB.`, 'error');
      return;
    }
    setStatus(`„${file.name}“ wird gelesen …`);
    let text;
    try {
      text = await file.text();
    } catch {
      setStatus(`Import fehlgeschlagen: „${file.name}“ konnte nicht gelesen werden.`, 'error');
      return;
    }
    const result = parseDataset(text, file.name);
    if (!result.ok) {
      const errors = result.errors || [];
      setStatus(`Import fehlgeschlagen: „${file.name}“ enthält ${errors.length === 1 ? 'einen Fehler' : `${errors.length} Fehler`}. Die bisherigen Daten bleiben aktiv.`, 'error', errors);
      return;
    }
    loadDataset(result.dataset);
    const n = result.dataset.transactions.length;
    const warnings = result.warnings || [];
    setStatus(
      `„${file.name}“ importiert: ${n} ${n === 1 ? 'Buchung' : 'Buchungen'}, Stand ${formatDate(result.dataset.meta.today)}, Kontostand ${formatEUR(kpis(result.dataset).balance)}.${warnings.length ? ` ${warnings.length} ${warnings.length === 1 ? 'Hinweis' : 'Hinweise'}:` : ''}`,
      'ok',
      warnings,
    );
  } finally {
    input.value = '';
  }
}

function bindEvents() {
  byTestId('import-input').addEventListener('change', handleImport);

  $('#demo-reset').addEventListener('click', () => {
    loadDataset(createDemoData());
    setStatus('Demo-Daten wieder geladen.', 'ok');
    // The button hides itself in demo mode; keep keyboard focus on the import
    // control next to it instead of letting it fall back to <body>.
    byTestId('import-input').focus({ preventScroll: true });
  });

  byTestId('theme-toggle').addEventListener('click', () => applyTheme(isDark() ? 'light' : 'dark'));
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => byTestId('theme-toggle').setAttribute('aria-pressed', String(isDark()));
    if (mq.addEventListener) mq.addEventListener('change', sync);
  }

  byTestId('tour-start').addEventListener('click', startTour);
  byTestId('tour-stop').addEventListener('click', stopTour);

  byTestId('scenario-toggle').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-scenario]');
    if (btn) setScenario(btn.dataset.scenario);
  });

  document.querySelectorAll('.btn-table[data-chart]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const chart = document.getElementById(btn.dataset.chart);
      const on = chart.dataset.view !== 'table';
      chart.dataset.view = on ? 'table' : 'chart';
      btn.setAttribute('aria-pressed', String(on));
    });
  });

  byTestId('filter-category').addEventListener('change', (e) => {
    state.filter.category = e.target.value;
    renderTransactions();
  });
  $('#filter-status').addEventListener('change', (e) => {
    state.filter.status = e.target.value;
    renderTransactions();
  });
  byTestId('filter-search').addEventListener('input', (e) => {
    state.filter.q = e.target.value;
    renderTransactions();
  });
}

// ---------- boot ----------

async function loadAgentModules() {
  const [panel, tour] = await Promise.allSettled([import('../agent/panel.js'), import('../agent/tour.js')]);
  if (panel.status === 'fulfilled') runtime.panel = panel.value;
  else console.warn('Agent-Panel nicht geladen:', panel.reason);
  if (tour.status === 'fulfilled') runtime.tour = tour.value;
  else console.warn('Agent-Tour nicht geladen:', tour.reason);
}

async function loadLocalDataset() {
  try {
    const res = await fetch('./data/local.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = parseDataset(await res.text(), 'local.json');
    if (!parsed.ok) {
      return { notice: `data/local.json ist ungültig (${parsed.errors[0]}) – es werden die Demo-Daten angezeigt.`, kind: 'error' };
    }
    const n = parsed.dataset.transactions.length;
    return { dataset: parsed.dataset, notice: `Lokale Daten aus data/local.json geladen: ${n} Buchungen.`, kind: 'ok' };
  } catch {
    return { notice: 'data/local.json wurde nicht gefunden – es werden die Demo-Daten angezeigt.', kind: 'warning' };
  }
}

async function boot() {
  const params = new URLSearchParams(window.location.search);
  applyTheme(params.get('theme'));
  if (Object.prototype.hasOwnProperty.call(SCENARIOS, params.get('scenario') || '')) state.scenario = params.get('scenario');
  const hour = Number.parseInt(params.get('hour') || '', 10);
  state.hour = Number.isFinite(hour) ? Math.min(18, Math.max(8, hour)) : 18;
  runtime.tourSpeed = params.get('tourSpeed') === 'fast' ? 'fast' : 'normal';

  fillCategoryOptions();
  bindEvents();

  const agentReady = loadAgentModules();
  let dataset = null;
  let notice = null;
  if (params.get('data') === 'local') {
    const local = await loadLocalDataset();
    dataset = local.dataset || null;
    notice = local;
  }
  await agentReady;

  state.dataset = dataset || createDemoData();
  syncFilterControls();
  renderAll();
  if (notice) setStatus(notice.notice, notice.kind);

  window.__app = { getState, loadDataset, setScenario, ready: true };
  document.body.dataset.ready = '1';

  if (params.get('tour') === '1') {
    requestAnimationFrame(() => requestAnimationFrame(startTour));
  }
}

boot().catch((err) => {
  console.error('Dashboard konnte nicht gestartet werden:', err);
  setStatus('Das Dashboard konnte nicht gestartet werden. Details in der Browser-Konsole.', 'error');
});
