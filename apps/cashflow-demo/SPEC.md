# Cashflow-Dashboard · Bauvertrag (binding contract for every build agent)

Goal: an **offline** cash-flow dashboard for a small Austrian company (EUR, de-AT).
It has a **demo mode** with synthetic data, where today's balance is exactly **18.000,00 €**.
A **live agent cursor** walks through the page and explains it, and an **agent log** shows the
agent's hourly checks (08:00–18:00) plus an end-of-day summary ("Tagesabschluss").
Everything is labelled (`data-testid` + accessible name), covered by unit tests and E2E tests, and screenshotted.

Everything lives in `apps/cashflow-dashboard/`. All paths below are relative to that folder.

## Hard rules

1. **No dependencies, no build step, no network.** Vanilla ES modules (`<script type="module">`),
   hand-drawn SVG charts and system fonts. No CDN, web fonts or external URLs anywhere.
   CSP meta in `index.html`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'`.
2. **No real finance data in git.** Demo data is synthetic and seeded, so it is deterministic.
   Real data loads only from a file the user picks, or from `data/local.json`, which is gitignored.
3. **German UI** (de-AT): `Intl.NumberFormat('de-AT', {style:'currency', currency:'EUR'})` and dates as `TT.MM.JJJJ`.
   Code identifiers and comments are in English.
4. **Dates are ISO strings `YYYY-MM-DD`.** Do date math only through the helpers in `src/data/model.js`,
   which are UTC-based. Never use `new Date()` for "today": "today" comes from `dataset.meta.today`.
5. **Determinism:** no `Math.random()` (use the seeded PRNG) and no wall-clock time in rendering.
   Screenshots must be reproducible.
6. **File ownership:** each agent writes only the files assigned to it below. Do not edit PLAN.md,
   do not commit and do not run `git` write commands. The orchestrator commits.
7. **Labels:** every section has a visible heading and `aria-labelledby`. Every interactive element has
   an accessible name and the exact `data-testid` listed below.
8. **Dataviz rules** (from the dataviz skill): no dual axes; thin marks (2px lines, 4px rounded bar ends);
   recessive grid; hover tooltip on every chart; a "Tabelle" toggle per chart for a table view.
   A legend when there are ≥2 series. Text in text inks, never in series colors.
   Status colors (good/warning/critical) always come with an icon and a label.

## Data contract

```js
// Transaction
{ id: string, date: 'YYYY-MM-DD', amount: number /* EUR, + = Einnahme, − = Ausgabe */,
  category: CategoryId, label: string, counterparty?: string,
  status: 'booked' | 'planned', recurring?: 'monthly' | 'quarterly' | null }

// Dataset
{ meta: { source: 'demo' | 'local', currency: 'EUR', today: 'YYYY-MM-DD',
          openingBalance: number, openingDate: 'YYYY-MM-DD', label: string },
  transactions: Transaction[] }   // sorted by date ascending
```

Rules: `booked` transactions have `date <= today` and `planned` ones have `date > today`.
`balanceAt(today)` = `openingBalance` + the sum of all booked amounts with `openingDate <= date <= today`.

Categories, in this fixed order (the order matters for colours and tables):

| id | label | kind |
|---|---|---|
| `kunden` | Kundenprojekte | income |
| `abos` | Wartung & Retainer | income |
| `foerderung` | Förderungen & Sonstiges | income |
| `personal` | Freelancer & Personal | expense |
| `steuer` | Steuern & Abgaben | expense |
| `sv` | SVS & Versicherungen | expense |
| `ki` | KI & Software-Abos | expense |
| `infra` | Hosting & Server | expense |
| `buero` | Büro & Sonstiges | expense |

Scenarios: `base` = Basis (income ×1.0, expense ×1.0); `conservative` = Vorsichtig (income ×0.6,
expense ×1.1); `optimistic` = Optimistisch (income ×1.25, expense ×1.0). The factors apply to
**planned** transactions only. Minimum reserve: `RESERVE_EUR = 5000`.

## Module API (exact names and signatures)

### `src/data/model.js` (pure, no DOM)
```js
export const CATEGORIES        // array of {id,label,kind} in the order above
export const SCENARIOS         // {base:{id,label,incomeFactor,expenseFactor}, conservative:{...}, optimistic:{...}}
export const RESERVE_EUR       // 5000
export function addDays(iso, n)            // -> iso
export function daysBetween(a, b)          // -> integer b−a in days
export function monthKey(iso)              // -> 'YYYY-MM'
export function formatEUR(n)               // -> '18.000,00 €' (de-AT); uses U+00A0 as Intl does
export function formatDate(iso)            // -> '02.12.2026'
export function formatMonth(ym)            // -> 'Dez 26' (short German month + 2-digit year)
export function balanceAt(ds, iso)         // booked only
export function balanceSeries(ds)          // [{date, balance}] daily from openingDate..today
export function forecastSeries(ds, scenarioId) // [{date, balance}] daily from today..horizon (last planned date), first point = balanceAt(today)
export function monthlyTotals(ds, {months=12}={}) // [{month:'YYYY-MM', label, income, expense /*positive*/, net}] booked, last N months up to today's month incl.
export function categoryBreakdown(ds, {from, to, kind='expense'}={}) // [{id,label,total /*positive*/}] desc, zero totals omitted; defaults: last 90 days up to today
export function kpis(ds)                   // {balance, net30, burn3m, avgNet3m, runwayMonths /*null if avgNet3m>=0*/, upcomingIn30, upcomingOut30 /*positive*/}
export function upcoming(ds, {days=45}={}) // planned tx with today < date <= today+days, ascending
export function alerts(ds)                 // [{id, level:'info'|'warning'|'critical', title, detail, date?}] — see below
```
- `burn3m` is the average monthly **expense** (as a positive number) over the last 3 *full* months before today's month.
- `avgNet3m` is the average monthly net (income − expense) over the same 3 months.
- `runwayMonths = balance / −avgNet3m` when `avgNet3m < 0`, rounded to 1 decimal place.
- `alerts` must include at least: (a) each planned outflow ≥ 1.000 € in the next 30 days (`warning`);
  (b) for each scenario, the first forecast date where the balance falls below `RESERVE_EUR`
  (`critical` for base, `warning` for conservative/optimistic); (c) `info` when there is no breach in base.
  Sort them critical → warning → info, then by date.

### `src/data/demo.js`
```js
export function mulberry32(seed)           // -> () => float in [0,1)
export function createDemoData({ seed = 42, today = '2026-12-02', todayBalance = 18000 } = {}) // -> Dataset (source 'demo', label 'Offline-Demo')
```
History runs from 2026-01-01 to today (booked). Planned transactions run from today+1 to 2027-05-31.
Realistic patterns: 2–4 customer invoices a month (1.500–6.500 €); a retainer of 1.200 € on the 5th;
one subsidy of 4.000 € in June; freelancers at 1.800 €/month from March; quarterly UVA tax around 800–1.200 €
on the 15th of Feb/May/Aug/Nov; quarterly corporate tax prepayment of 500 €; quarterly SVS of 1.050 €;
monthly AI/software subscriptions of 380–520 €; monthly hosting of 180–260 €; small office costs.
Planned income in the base scenario must keep the balance above the reserve, and the conservative
scenario **must** fall below the reserve before 2027-05-31, so the alert and the tour have something to show.
Calculate `openingBalance` backwards so that `balanceAt(today) === 18000` exactly (round amounts to cents).

### `src/data/import.js`
```js
export function parseDataset(text, filename) // -> {ok:true, dataset, warnings:[]} | {ok:false, errors:[string]}
```
- Accepts JSON (a full Dataset, or a bare `Transaction[]`) and CSV. For CSV: header row
  `date,amount,category,label,status` (separator `,` or `;`). Amounts may use a comma as the decimal separator.
  Dates may be `YYYY-MM-DD` or `TT.MM.JJJJ`.
- Unknown categories map to `buero` with a warning. A missing status is derived from the date versus meta.today.
- For a bare array or CSV: `meta.today` = the latest booked date (or the max date ≤ the system date is **not** allowed,
  so use the data only), `openingBalance` = 0 unless a row with category `opening`, or the JSON meta, provides one.
  `source:'local'`, `label:'Lokale Daten'`.
- German error messages.

### `src/agent/log.js` (pure)
```js
export function buildAgentLog(ds, { hours = [8,9,10,11,12,13,14,15,16,17,18] } = {})
// -> { date: ds.meta.today, entries: [{ time:'08:00', level:'info'|'warning'|'critical'|'ok', title, text }],
//      summary: { title: 'Tagesabschluss 02.12.2026', balance, bullets: [string] /* 3–5 */, nextSteps: [string] /* 1–3 */ } }
```
Exactly one entry per hour. The text is derived from the data (balance, planned payments, alerts,
scenario breach, category trends) and is deterministic. The 18:00 entry is the end-of-day run.

### `src/ui/charts.js` (DOM/SVG, no data logic)
```js
export function renderLineChart(el, { series:[{id,label,points:[{date,balance}], dashed?}], reserve, formatY, formatX, ariaLabel })
export function renderBarChart(el, { groups:[{key,label,values:{income,expense}}], series:[{id,label}], formatY, ariaLabel })
export function renderHBarChart(el, { items:[{id,label,total}], formatValue, ariaLabel })
```
Each function renders an `<svg role="img" aria-label=…>`, a tooltip (`[data-testid="chart-tooltip"]` inside `el`)
and a hidden `<table>`, and handles pointer/keyboard hover. It must be responsive (re-renders on resize via ResizeObserver).

### `src/ui/app.js` (entry point; `index.html` loads only this module)
- Boot: read the URL params `theme=light|dark`, `scenario=base|conservative|optimistic`, `tour=1`,
  `tourSpeed=fast|normal`, `hour=8..18` and `data=local`. With `data=local`, fetch `./data/local.json`;
  if that fails, show the demo plus a notice.
- State `{dataset, scenario, filter:{category:'all', q:''}, theme, hour}`. Render everything from the state.
- Exposes `window.__app = { getState, loadDataset(ds), setScenario(id), ready: true }`, and sets `document.body.dataset.ready = '1'` after the first render.
- Calls `renderAgentPanel` and `createTour` from the agent modules (below).

### `src/agent/panel.js`, `src/agent/tour.js`, `src/agent/agent.css`
```js
// panel.js
export function renderAgentPanel(el, ds, { hour = 18 } = {}) // renders entries with time <= hour; summary only if hour >= 18
export function playDay(el, ds, { stepMs = 500 } = {})       // "Zeitraffer": replays 08→18, returns a Promise
// tour.js
export function createTour({ speed = 'normal', steps = DEFAULT_STEPS } = {}) // -> { start(), stop(), state }
export const DEFAULT_STEPS // [{ target:'<data-testid>', say:'German sentence', action?: 'click'|'hover', value? }]
```
- The cursor is a fixed-position element `[data-testid="agent-cursor"]` (an SVG arrow plus the badge "Agent").
  It moves with a CSS transform transition (normal ≈ 900 ms per move, fast ≈ 80 ms; with `prefers-reduced-motion` it jumps).
  A caption bubble `[data-testid="agent-caption"]` sits next to it, and the target gets a highlight ring (class `agent-focus`).
  It scrolls the target into view first.
- Steps (at least 8): welcome (`app-header`) → `kpi-balance` → `kpi-runway` → hover `chart-balance`
  → click `scenario-conservative` → `alerts` → `chart-monthly` → `chart-categories` → `agent-log` → back to `scenario-base`, then "Fertig".
- `window.__tour = { running, step, total, done }` is kept up to date. `tour-stop` or Esc stops it.
  At the end, the cursor fades out and focus returns.
- `agent.css` owns all agent styles; `index.html` links it.

## DOM contract: required `data-testid`s (the E2E tests check every one)

`app-header`, `mode-badge` (text "Offline-Demo" or "Lokale Daten"), `theme-toggle`, `tour-start`, `tour-stop`,
`import-input` (`<input type=file accept=".json,.csv">` with a visible label "Daten importieren"), `import-status`,
`kpi-balance`, `kpi-net30`, `kpi-burn`, `kpi-runway`, `kpi-upcoming` (each a stat tile with `.kpi-value`),
`chart-balance`, `scenario-toggle`, `scenario-base`, `scenario-conservative`, `scenario-optimistic` (buttons with `aria-pressed`),
`chart-monthly`, `chart-categories`, `chart-tooltip` (inside each chart container),
`table-toggle-balance`, `table-toggle-monthly`, `table-toggle-categories`,
`alerts`, `alert-item`, `table-upcoming`, `upcoming-row`, `table-transactions`, `tx-row`,
`filter-category` (`<select>`), `filter-search` (`<input type=search>`),
`agent-log`, `agent-log-entry`, `agent-eod`, `agent-play-day`, `agent-cursor`, `agent-caption`.

Layout (desktop ≥ 1024px): header → a row of 5 KPI tiles → balance chart (full width) → monthly chart and category
chart side by side → alerts and upcoming payments side by side → agent log → transactions table.
Mobile (390px): one column with no horizontal scroll, and tables scroll inside their own container.

## Visual tokens (from the dataviz reference palette; light / dark)

Surface `#ffffff` / `#191919`, page `#f9f9f9` / `#0b0b0b`, ink `#191919` / `#efefef`, secondary ink
`#666666` / `#9c9c9c`, grid `#e7e7e7` / `#303030`, axis `#c2c2c2` / `#474747`, border `rgba(11,11,11,.10)` / `rgba(255,255,255,.10)`.
Series: Einnahmen / balance = slot 1 blue `#257de0` / `#338ced`; Ausgaben = slot 2 orange `#f47230` / `#e76624`.
Single-series bars (categories) use blue. Status colors: good `#0aac23`, warning `#fbb315`, critical `#dc3c3d` (always with an icon and a label).
Font: `system-ui, -apple-system, "Segoe UI", sans-serif`. Use tabular-nums only in tables and on axes.
Dark mode: `@media (prefers-color-scheme: dark)` under `:root:not([data-theme="light"])`, plus `:root[data-theme="dark"]`.
`theme-toggle` sets `document.documentElement.dataset.theme`.

## Commands (`package.json`)
- `npm start` → `node server.mjs` (127.0.0.1, `PORT`, default 4173)
- `npm run test:unit` → `node --test tests/unit/`
- `npm run test:e2e` → `node tests/e2e/run.mjs` (starts its own server on a free port. Load Playwright with `import { createRequire } from 'node:module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');`: the bare ESM `import 'playwright'` does **not** resolve here because it is installed globally via NODE_PATH. Use `chromium.launch()` with no options. **Not** @playwright/test)
- `npm run screenshots` → `node tests/e2e/run.mjs --screenshots-only`
- `npm test` → unit + e2e
