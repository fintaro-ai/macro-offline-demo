// End-to-end tests, screenshots and the tour video for the offline cash-flow
// dashboard. Self-contained: uses the Playwright *library* (not @playwright/test),
// starts its own static server on a free port and prints one PASS/FAIL line per
// named step, then a summary. Exit code 1 when anything failed.
//
//   node tests/e2e/run.mjs                    all tests, then screenshots + video
//   node tests/e2e/run.mjs --screenshots-only only the screenshot and video steps
//   node tests/e2e/run.mjs --skip-screenshots only the tests
//   node tests/e2e/run.mjs --skip-video       everything except the tour video
//   node tests/e2e/run.mjs --grep tour        only steps whose name contains "tour"

import { createRequire } from 'node:module';
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, stat, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startServer } from '../../server.mjs';

const require = createRequire(import.meta.url);

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS_DIR = path.join(APP_DIR, 'screenshots');
const FIXTURE_CSV = path.join(APP_DIR, 'tests', 'fixtures', 'local-sample.csv');
const SPEC_FILE = path.join(APP_DIR, 'SPEC.md');
// Temporary files (raw video, failure screenshots). Override with CASHFLOW_E2E_TMP.
const TMP_DIR = process.env.CASHFLOW_E2E_TMP || path.join(os.tmpdir(), 'cashflow-e2e');

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const VIDEO = { width: 1280, height: 800 };
const DEMO_BALANCE_TEXT = '18.000,00';
const HOURS = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

// SPEC.md "DOM contract". agent-cursor / agent-caption exist only while the tour runs.
const REQUIRED_TESTIDS = [
  'app-header', 'mode-badge', 'theme-toggle', 'tour-start', 'tour-stop', 'import-input', 'import-status',
  'kpi-balance', 'kpi-net30', 'kpi-burn', 'kpi-runway', 'kpi-upcoming',
  'chart-balance', 'scenario-toggle', 'scenario-base', 'scenario-conservative', 'scenario-optimistic',
  'chart-monthly', 'chart-categories', 'chart-tooltip',
  'table-toggle-balance', 'table-toggle-monthly', 'table-toggle-categories',
  'alerts', 'alert-item', 'table-upcoming', 'upcoming-row', 'table-transactions', 'tx-row',
  'filter-category', 'filter-search',
  'agent-log', 'agent-log-entry', 'agent-eod', 'agent-play-day', 'agent-cursor', 'agent-caption',
];
const TOUR_ONLY_TESTIDS = new Set(['agent-cursor', 'agent-caption']);
const CHARTS = ['chart-balance', 'chart-monthly', 'chart-categories'];
const KPI_TILES = ['kpi-balance', 'kpi-net30', 'kpi-burn', 'kpi-runway', 'kpi-upcoming'];

// ---------- command line ----------

function parseArgs(argv) {
  const opts = { screenshotsOnly: false, skipScreenshots: false, skipVideo: false, grep: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--screenshots-only') opts.screenshotsOnly = true;
    else if (a === '--skip-screenshots' || a === '--no-screenshots') opts.skipScreenshots = true;
    else if (a === '--skip-video' || a === '--no-video') opts.skipVideo = true;
    else if (a === '--grep') opts.grep = argv[++i] || '';
    else if (a.startsWith('--grep=')) opts.grep = a.slice(7);
    else if (a === '--help' || a === '-h') opts.help = true;
    else {
      console.error(`Unknown argument: ${a}`);
      opts.help = true;
      opts.bad = true;
    }
  }
  return opts;
}

const ARGS = parseArgs(process.argv.slice(2));

// ---------- small helpers ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tid = (id) => `[data-testid="${id}"]`;
// NBSP, narrow NBSP, figure space and the Unicode minus become plain characters.
const norm = (s) => String(s ?? '').replace(/[   ]/g, ' ').replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
const short = (v, n = 220) => {
  const s = v instanceof Object ? JSON.stringify(v) : v;
  return s && s.length > n ? `${s.slice(0, n)}…` : s;
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

class AssertionError extends Error {}

function assert(cond, message) {
  if (!cond) throw new AssertionError(message);
}

// Polls probe() until it returns true or {ok:true}; otherwise fails with desc and
// the last value seen, which makes timeouts self-explanatory.
async function eventually(desc, probe, { timeout = 8000, interval = 80 } = {}) {
  const end = Date.now() + timeout;
  let last;
  for (;;) {
    try {
      last = await probe();
      if (last === true || (last && last.ok === true)) return last;
    } catch (err) {
      last = `error: ${err.message.split('\n')[0]}`;
    }
    if (Date.now() >= end) {
      const seen = last instanceof Object && 'value' in last ? last.value : last;
      throw new AssertionError(`${desc} (last seen: ${short(seen)})`);
    }
    await sleep(interval);
  }
}

function isLocalUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (['data:', 'blob:', 'about:'].includes(u.protocol)) return true;
  return ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
}

async function moveFile(src, dest) {
  await rm(dest, { force: true });
  try {
    await rename(src, dest);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    await copyFile(src, dest);
    await unlink(src);
  }
}

async function fileSize(file) {
  try {
    return (await stat(file)).size;
  } catch {
    return 0;
  }
}

// The data-testids SPEC.md lists in its "DOM contract" section, so a SPEC change
// that this runner does not know about shows up as a failure.
async function specTestIds() {
  const spec = await readFile(SPEC_FILE, 'utf8');
  const start = spec.indexOf('## DOM contract');
  if (start < 0) return null;
  const end = spec.indexOf('Layout (desktop', start);
  // Skip the heading line itself ("## DOM contract: required `data-testid`s").
  const section = spec.slice(spec.indexOf('\n', start) + 1, end > start ? end : undefined);
  const ids = new Set();
  for (const m of section.matchAll(/`([a-z][a-z0-9]*(?:-[a-z0-9]+)+)`/g)) {
    if (!m[1].startsWith('aria-') && !m[1].startsWith('data-')) ids.add(m[1]);
  }
  return ids;
}

// ---------- browser, pages, test registry ----------

let browser;
let BASE_URL;

const steps = [];
function test(name, fn, { timeout = 60_000 } = {}) {
  steps.push({ kind: 'test', name, fn, timeout });
}
function shot(name, fn, { timeout = 60_000, video = false } = {}) {
  steps.push({ kind: video ? 'video' : 'shot', name, fn, timeout });
}

// Records every console error, page error and request; aborts every request
// that is not for this machine and records it as external.
async function openPage(t, {
  query = '/',
  viewport = DESKTOP,
  deviceScaleFactor = 1,
  colorScheme = 'light',
  recordVideo,
  init,
  waitReady = true,
} = {}) {
  const contextOptions = {
    viewport,
    deviceScaleFactor,
    colorScheme,
    reducedMotion: 'no-preference',
    locale: 'de-AT',
    timezoneId: 'Europe/Vienna',
    serviceWorkers: 'block',
  };
  if (recordVideo) contextOptions.recordVideo = recordVideo;
  const context = await browser.newContext(contextOptions);
  const rec = { consoleErrors: [], pageErrors: [], external: [], requests: [], label: query };
  t.contexts.push(context);
  t.records.push(rec);
  context.setDefaultTimeout(15_000);
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (isLocalUrl(url)) return route.continue();
    rec.external.push(url);
    return route.abort('blockedbyclient');
  });
  context.on('request', (req) => {
    const url = req.url();
    rec.requests.push(url);
    if (!isLocalUrl(url) && !rec.external.includes(url)) rec.external.push(url);
  });
  const page = await context.newPage();
  t.pages.push(page);
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const loc = msg.location();
    const where = loc && loc.url ? ` @ ${loc.url.replace(BASE_URL, '/')}:${loc.lineNumber}` : '';
    rec.consoleErrors.push(`${msg.text()}${where}`);
  });
  page.on('pageerror', (err) => rec.pageErrors.push(String(err && err.message ? err.message : err)));
  if (init) await page.addInitScript(init);
  if (query !== null) {
    await page.goto(new URL(query, BASE_URL).href, { waitUntil: 'load' });
    if (waitReady) await waitForReady(page);
  }
  return { context, page, rec };
}

async function waitForReady(page) {
  try {
    await page.waitForSelector('body[data-ready="1"]', { state: 'attached', timeout: 15_000 });
  } catch {
    const ready = await page.evaluate(() => document.body && document.body.dataset.ready).catch(() => undefined);
    throw new AssertionError(`body[data-ready="1"] did not appear within 15 s (data-ready=${JSON.stringify(ready)})`);
  }
  await page.evaluate(() => (document.fonts ? document.fonts.ready.then(() => true) : true));
}

// Waits for the asynchronously loaded agent panel and two frames, so that
// ResizeObserver re-renders and transitions have settled before a screenshot.
async function settle(page, { agentEntries = 11 } = {}) {
  await eventually(`agent log shows ${agentEntries} entries`, async () => {
    const n = await page.locator(tid('agent-log-entry')).count();
    return { ok: n === agentEntries, value: n };
  }, { timeout: 10_000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  await sleep(350);
}

async function count(page, id) {
  return page.locator(tid(id)).count();
}

// Stricter than Playwright's isVisible(), which counts opacity:0 and 1px
// "visually hidden" boxes as visible: needs a real box, no display:none,
// visibility:hidden, [hidden] or (near) zero opacity on the element or an ancestor.
async function shown(page, selector, { minSize = 4 } = {}) {
  return page.evaluate(({ selector, minSize }) => {
    const reallyVisible = (el) => {
      if (!el || !el.isConnected) return false;
      const r = el.getBoundingClientRect();
      if (r.width < minSize || r.height < minSize) return false;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (n.hidden || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
      }
      return true;
    };
    return [...document.querySelectorAll(selector)].some(reallyVisible);
  }, { selector, minSize });
}

async function waitShown(page, selector, desc, { timeout = 5000, state = true } = {}) {
  return eventually(desc || `${selector} ${state ? 'becomes visible' : 'is hidden'}`, async () => {
    const v = await shown(page, selector);
    return { ok: v === state, value: { visible: v } };
  }, { timeout, interval: 40 });
}

async function text(locator) {
  return norm(await locator.first().innerText());
}

async function forecastD(page) {
  return page.evaluate(() => {
    const root = document.querySelector('[data-testid="chart-balance"]');
    if (!root) return null;
    const dashed = (p) => {
      const v = p.getAttribute('stroke-dasharray') || getComputedStyle(p).strokeDasharray;
      return v && v !== 'none' && v !== '0';
    };
    const p = root.querySelector('path[data-series="forecast"]')
      || root.querySelector('path.line-forecast')
      || root.querySelector('path.dashed')
      || [...root.querySelectorAll('svg path')].find(dashed);
    return p ? p.getAttribute('d') : null;
  });
}

async function scenarioPressed(page) {
  return page.evaluate(() => Object.fromEntries(['base', 'conservative', 'optimistic'].map((id) => {
    const b = document.querySelector(`[data-testid="scenario-${id}"]`);
    return [id, b ? b.getAttribute('aria-pressed') : null];
  })));
}

async function clickScenario(page, id) {
  await page.locator(tid(`scenario-${id}`)).click();
  await eventually(`scenario-${id} gets aria-pressed="true", the others "false"`, async () => {
    const p = await scenarioPressed(page);
    const ok = Object.entries(p).every(([k, v]) => v === (k === id ? 'true' : 'false'));
    return { ok, value: p };
  });
}

// Accessible names straight from Chromium's accessibility tree (CDP), for every
// button, input, select, textarea and link that is exposed to assistive tech.
async function unnamedControls(page) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable');
    await cdp.send('Accessibility.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', {
      nodeId: root.nodeId,
      selector: 'button, input, select, textarea, a[href], [role="button"], [role="switch"], [role="checkbox"], [role="tab"], [role="menuitem"], [role="slider"]',
    });
    const problems = [];
    let checked = 0;
    for (const nodeId of nodeIds) {
      let node;
      let ax;
      try {
        ({ node } = await cdp.send('DOM.describeNode', { nodeId }));
        const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
        ax = nodes.find((n) => n.backendDOMNodeId === node.backendNodeId) || nodes[0];
      } catch {
        continue;
      }
      const attrs = {};
      for (let i = 0; i + 1 < (node.attributes || []).length; i += 2) attrs[node.attributes[i]] = node.attributes[i + 1];
      if (attrs.type === 'hidden') continue;
      if (!ax || ax.ignored) continue; // not exposed: display:none, hidden, aria-hidden
      checked += 1;
      const name = ax.name && ax.name.value != null ? String(ax.name.value).trim() : '';
      if (!name) {
        const desc = `<${node.localName}${attrs['data-testid'] ? ` data-testid="${attrs['data-testid']}"` : ''}${attrs.id ? ` id="${attrs.id}"` : ''}${attrs.class ? ` class="${attrs.class}"` : ''}>`;
        problems.push(desc);
      }
    }
    return { checked, problems };
  } finally {
    await cdp.detach().catch(() => {});
  }
}

// Elements that stick out of the viewport and are not inside a scroll container.
async function overflowReport(page) {
  return page.evaluate(() => {
    const iw = window.innerWidth;
    const sw = document.documentElement.scrollWidth;
    const clipped = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
      }
      return false;
    };
    const offenders = [];
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= iw + 0.5) continue;
      if (getComputedStyle(el).position === 'fixed' || clipped(el)) continue;
      const id = el.getAttribute('data-testid') || el.id || '';
      offenders.push(`${el.tagName.toLowerCase()}${id ? `#${id}` : ''}${el.classList.length ? `.${[...el.classList].join('.')}` : ''} right=${Math.round(r.right)}`);
      if (offenders.length >= 6) break;
    }
    return { sw, iw, offenders };
  });
}

function luminance(rgb) {
  const m = /rgba?\(([^)]+)\)/.exec(rgb || '');
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (a === 0) return null;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

async function pageBackground(page) {
  return page.evaluate(() => {
    for (const el of [document.body, document.documentElement, document.querySelector('.page'), document.querySelector('main')]) {
      if (!el) continue;
      const bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg)) return bg;
    }
    return null;
  });
}

// Expected numbers for the imported fixture, computed with the app's own pure
// data modules, so the UI is checked against the same contract.
async function fixtureExpectations() {
  const [{ parseDataset }, model] = await Promise.all([
    import(pathToFileURL(path.join(APP_DIR, 'src', 'data', 'import.js')).href),
    import(pathToFileURL(path.join(APP_DIR, 'src', 'data', 'model.js')).href),
  ]);
  const csv = await readFile(FIXTURE_CSV, 'utf8');
  const result = parseDataset(csv, 'local-sample.csv');
  if (!result.ok) throw new AssertionError(`fixture does not parse: ${result.errors.join(' | ')}`);
  const k = model.kpis(result.dataset);
  return {
    count: result.dataset.transactions.length,
    balance: k.balance,
    balanceText: norm(model.formatEUR(k.balance)).replace(/ ?€$/, ''),
    net30Text: norm(model.formatEUR(Math.abs(k.net30))).replace(/ ?€$/, ''),
  };
}

// Captions and cursor visibility, recorded inside the page by a MutationObserver
// so that even the fast tour (≈ 80 ms per move) cannot slip past a poll.
function tourRecorder() {
  // byStep[n]: what the real dashboard showed while step n ran (focused targets,
  // a visible balance tooltip, the forecast path, the pressed scenario).
  const rec = { captions: [], cursorVisible: false, steps: [], byStep: {} };
  window.__e2eTour = rec;
  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (n.hidden || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  const recordStep = (step) => {
    const s = rec.byStep[step] || (rec.byStep[step] = { focus: [], tooltip: '', forecast: [], pressed: [] });
    for (const n of document.querySelectorAll('.agent-focus')) {
      const id = n.getAttribute('data-testid') || n.tagName.toLowerCase();
      if (!s.focus.includes(id)) s.focus.push(id);
    }
    const tip = document.querySelector('[data-testid="chart-balance"] [data-testid="chart-tooltip"]');
    if (!s.tooltip && visible(tip)) s.tooltip = (tip.textContent || '').replace(/\s+/g, ' ').trim();
    const path = document.querySelector('[data-testid="chart-balance"] path[data-series="forecast"]');
    const d = path && path.getAttribute('d');
    if (d && !s.forecast.includes(d)) s.forecast.push(d);
    const pressed = ['base', 'conservative', 'optimistic']
      .find((id) => document.querySelector(`[data-testid="scenario-${id}"]`)?.getAttribute('aria-pressed') === 'true');
    if (pressed && !s.pressed.includes(pressed)) s.pressed.push(pressed);
  };
  const check = () => {
    const cap = document.querySelector('[data-testid="agent-caption"]');
    if (cap) {
      const t = (cap.textContent || '').replace(/\s+/g, ' ').trim();
      if (t && rec.captions[rec.captions.length - 1] !== t) rec.captions.push(t);
    }
    const cur = document.querySelector('[data-testid="agent-cursor"]');
    if (cur && !rec.cursorVisible) {
      const r = cur.getBoundingClientRect();
      const cs = getComputedStyle(cur);
      if (r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0) rec.cursorVisible = true;
    }
    const tour = window.__tour;
    if (tour && rec.steps[rec.steps.length - 1] !== tour.step) rec.steps.push(tour.step);
    if (tour && tour.running && tour.step >= 1) recordStep(tour.step);
  };
  const obs = new MutationObserver(check);
  const startObserving = () => obs.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObserving);
  else startObserving();
}

// ======================================================================
// Tests
// ======================================================================

test('a · loads offline: data-ready, no console errors, no external requests, works with setOffline(true)', async (t) => {
  const { page, context, rec } = await t.open({ query: '/' });
  await page.waitForLoadState('networkidle');
  await settle(page);
  assert(rec.requests.length > 0, 'no requests were recorded at all – the request recorder is broken');
  assert(rec.external.length === 0, `requests to external hosts: ${rec.external.join(', ')}`);
  assert(rec.consoleErrors.length === 0, `console errors: ${rec.consoleErrors.join(' | ')}`);
  assert(rec.pageErrors.length === 0, `uncaught page errors: ${rec.pageErrors.join(' | ')}`);
  const app = await page.evaluate(() => ({ ready: !!(window.__app && window.__app.ready), api: window.__app ? Object.keys(window.__app) : [] }));
  assert(app.ready, `window.__app.ready is not true (window.__app keys: ${app.api.join(', ') || 'none'})`);

  await context.setOffline(true);
  assert(await page.evaluate(() => navigator.onLine === false), 'navigator.onLine is still true after setOffline(true)');

  const d0 = await forecastD(page);
  assert(d0, 'no forecast path found in chart-balance');
  await clickScenario(page, 'conservative');
  await eventually('offline: forecast path changes after scenario switch', async () => {
    const d = await forecastD(page);
    return { ok: !!d && d !== d0, value: d && d.slice(0, 40) };
  });

  const rows0 = await count(page, 'tx-row');
  await page.locator(tid('filter-search')).fill('Freelancer');
  await eventually('offline: search narrows the transaction rows', async () => {
    const n = await count(page, 'tx-row');
    return { ok: n > 0 && n < rows0, value: `${n} of ${rows0}` };
  });

  await page.locator(tid('table-toggle-monthly')).click();
  await waitShown(page, `${tid('chart-monthly')} table`, 'offline: table toggle reveals the monthly table');

  await page.locator(tid('theme-toggle')).click();
  await eventually('offline: theme toggle sets data-theme', async () => {
    const theme = await page.evaluate(() => document.documentElement.dataset.theme || '');
    return { ok: theme === 'dark', value: theme };
  });

  await page.locator(tid('agent-play-day')).click();
  await eventually('offline: agent-play-day starts the replay', async () => {
    const n = await count(page, 'agent-log-entry');
    return { ok: n < 11, value: n };
  }, { timeout: 4000, interval: 20 });

  assert(rec.external.length === 0, `requests to external hosts while offline: ${rec.external.join(', ')}`);
});

test('b · DOM contract: every data-testid exists, accessible names, labelled sections', async (t) => {
  const { page } = await t.open({ query: '/' });
  await settle(page);
  const problems = [];

  const fromSpec = await specTestIds();
  if (fromSpec && fromSpec.size >= 20) {
    const unknown = [...fromSpec].filter((id) => !REQUIRED_TESTIDS.includes(id));
    if (unknown.length) problems.push(`SPEC.md lists data-testids this runner does not check: ${unknown.join(', ')}`);
  }

  const missing = [];
  for (const id of REQUIRED_TESTIDS) {
    if (TOUR_ONLY_TESTIDS.has(id)) continue;
    if ((await count(page, id)) === 0) missing.push(id);
  }
  if (missing.length) problems.push(`missing data-testids: ${missing.join(', ')}`);

  for (const chart of CHARTS) {
    const n = await page.locator(`${tid(chart)} ${tid('chart-tooltip')}`).count();
    if (n !== 1) problems.push(`${chart} contains ${n} chart-tooltip elements (expected 1)`);
  }

  const details = await page.evaluate(({ kpis }) => {
    const q = (id) => document.querySelector(`[data-testid="${id}"]`);
    const clean = (s) => (s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
    const visible = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0;
    };
    const out = {};
    const badge = q('mode-badge');
    out.badge = badge ? clean(badge.textContent) : null;
    const input = q('import-input');
    out.importInput = input ? {
      tag: input.tagName.toLowerCase(),
      type: input.getAttribute('type'),
      accept: input.getAttribute('accept') || '',
      labels: [...(input.labels || [])].map((l) => ({ text: clean(l.textContent), visible: visible(l) })),
    } : null;
    out.kpis = kpis.map((id) => {
      const v = q(id) && q(id).querySelector('.kpi-value');
      return { id, value: v ? clean(v.textContent) : null };
    });
    out.scenarios = ['base', 'conservative', 'optimistic'].map((id) => {
      const b = q(`scenario-${id}`);
      return { id, tag: b ? b.tagName.toLowerCase() : null, pressed: b ? b.getAttribute('aria-pressed') : null };
    });
    out.filterCategory = q('filter-category') ? q('filter-category').tagName.toLowerCase() : null;
    const search = q('filter-search');
    out.filterSearch = search ? `${search.tagName.toLowerCase()}[type=${search.getAttribute('type')}]` : null;
    out.sections = [...document.querySelectorAll('main section')].map((s) => {
      const ids = (s.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
      const heads = ids.map((id) => document.getElementById(id)).filter(Boolean);
      return {
        what: s.getAttribute('data-testid') || s.className || 'section',
        labelledby: ids.join(' '),
        heading: heads.map((h) => clean(h.textContent)).join(' '),
        visible: heads.some(visible),
      };
    });
    return out;
  }, { kpis: KPI_TILES });

  if (details.badge !== 'Offline-Demo') problems.push(`mode-badge text is ${JSON.stringify(details.badge)}, expected "Offline-Demo"`);
  const inp = details.importInput;
  if (!inp) problems.push('import-input missing');
  else {
    if (inp.tag !== 'input' || inp.type !== 'file') problems.push(`import-input is <${inp.tag} type=${inp.type}>, expected <input type=file>`);
    if (!/\.json/.test(inp.accept) || !/\.csv/.test(inp.accept)) problems.push(`import-input accept=${JSON.stringify(inp.accept)}, expected ".json,.csv"`);
    if (!inp.labels.some((l) => l.visible && l.text.includes('Daten importieren'))) {
      problems.push(`import-input has no visible label "Daten importieren" (labels: ${short(inp.labels)})`);
    }
  }
  for (const k of details.kpis) if (!k.value) problems.push(`${k.id} has no non-empty .kpi-value`);
  const pressedTrue = details.scenarios.filter((s) => s.pressed === 'true').length;
  for (const s of details.scenarios) {
    if (s.tag !== 'button' || !['true', 'false'].includes(s.pressed)) problems.push(`scenario-${s.id} is <${s.tag}> aria-pressed=${s.pressed}, expected a <button> with aria-pressed`);
  }
  if (pressedTrue !== 1) problems.push(`${pressedTrue} scenario buttons have aria-pressed="true" (expected exactly 1)`);
  if (details.filterCategory !== 'select') problems.push(`filter-category is <${details.filterCategory}>, expected <select>`);
  if (details.filterSearch !== 'input[type=search]') problems.push(`filter-search is ${details.filterSearch}, expected input[type=search]`);
  if (!details.sections.length) problems.push('no <section> elements inside <main>');
  for (const s of details.sections) {
    if (!s.labelledby || !s.heading || !s.visible) problems.push(`section "${s.what}" lacks aria-labelledby pointing to a visible heading (labelledby="${s.labelledby}", heading="${s.heading}")`);
  }

  const names = await unnamedControls(page);
  if (names.checked < 10) problems.push(`only ${names.checked} interactive elements found in the accessibility tree`);
  if (names.problems.length) problems.push(`interactive elements without an accessible name: ${names.problems.join(', ')}`);

  // The cursor and caption exist once the tour has started.
  await page.locator(tid('tour-start')).click();
  for (const id of TOUR_ONLY_TESTIDS) {
    try {
      await waitShown(page, tid(id), `${id} visible after tour-start`, { timeout: 6000 });
    } catch {
      problems.push(`${id} not visible after tour-start (count ${await count(page, id)})`);
    }
  }
  await page.locator(tid('tour-stop')).click();
  await eventually('tour-stop stops the tour', async () => {
    const running = await page.evaluate(() => !!(window.__tour && window.__tour.running));
    return { ok: !running, value: { running } };
  }, { timeout: 4000 });

  assert(problems.length === 0, problems.join('\n        '));
});

test('c · kpi-balance shows 18.000,00 € in demo mode', async (t) => {
  const { page } = await t.open({ query: '/' });
  const value = await text(page.locator(`${tid('kpi-balance')} .kpi-value`));
  assert(value.includes(DEMO_BALANCE_TEXT), `kpi-balance .kpi-value is "${value}", expected it to contain "${DEMO_BALANCE_TEXT}"`);
  assert(value.includes('€'), `kpi-balance .kpi-value "${value}" has no € sign`);
});

test('d · scenario toggle: aria-pressed, forecast path, reserve alert for "Vorsichtig"', async (t) => {
  const { page } = await t.open({ query: '/' });
  const p0 = await scenarioPressed(page);
  assert(p0.base === 'true' && p0.conservative === 'false' && p0.optimistic === 'false', `initial aria-pressed: ${JSON.stringify(p0)}`);
  const dBase = await forecastD(page);
  assert(dBase, 'no forecast path (data-series="forecast" / dashed) in chart-balance');

  await clickScenario(page, 'conservative');
  const dCons = await eventually('forecast path d changes for "conservative"', async () => {
    const d = await forecastD(page);
    return { ok: !!d && d !== dBase, value: d };
  });

  const reserveAlert = await eventually('a visible warning/critical alert-item about the reserve', async () => {
    const items = await page.evaluate(() => [...document.querySelectorAll('[data-testid="alert-item"]')].map((li) => {
      const r = li.getBoundingClientRect();
      return {
        level: li.getAttribute('data-level') || ((li.className || '').match(/critical|warning|info/) || [''])[0],
        text: (li.textContent || '').replace(/\s+/g, ' ').trim(),
        visible: r.width > 0 && r.height > 0,
      };
    }));
    const hit = items.find((it) => it.visible && (['critical', 'warning'].includes(it.level) || /Kritisch|Warnung/.test(it.text)) && /Reserve/i.test(it.text));
    return { ok: !!hit, value: hit || items.map((it) => `${it.level}: ${it.text.slice(0, 60)}`) };
  });
  assert(/Vorsichtig/.test(reserveAlert.value.text) || /\d{2}\.\d{2}\.\d{4}/.test(reserveAlert.value.text),
    `reserve alert names neither the scenario nor a date: "${reserveAlert.value.text}"`);

  await clickScenario(page, 'optimistic');
  await eventually('forecast path d changes for "optimistic"', async () => {
    const d = await forecastD(page);
    return { ok: !!d && d !== dCons.value && d !== dBase, value: d && d.slice(0, 40) };
  });

  await clickScenario(page, 'base');
  await eventually('forecast path d returns to the base path', async () => {
    const d = await forecastD(page);
    return { ok: d === dBase, value: d && d.slice(0, 40) };
  });
});

test('e · hovering the charts shows a visible chart-tooltip', async (t) => {
  const { page } = await t.open({ query: '/' });
  await settle(page);
  const problems = [];
  for (const chart of CHARTS) {
    const root = page.locator(tid(chart));
    await root.scrollIntoViewIfNeeded();
    const svg = root.locator('svg').first();
    const box = await svg.boundingBox();
    if (!box) {
      problems.push(`${chart}: no <svg> with a size`);
      continue;
    }
    const tipSel = `${tid(chart)} ${tid('chart-tooltip')}`;
    const tip = page.locator(tipSel).first();
    await page.mouse.move(1, 1);
    if (await shown(page, tipSel)) problems.push(`${chart}: chart-tooltip is already visible before hovering`);
    // Prefer the centre of a real mark (bars), then sweep across the plot.
    const markBox = chart === 'chart-balance' ? null : await root.locator('svg .bar').first().boundingBox({ timeout: 1000 }).catch(() => null);
    const points = [];
    if (markBox) points.push([markBox.x + markBox.width / 2, markBox.y + markBox.height / 2]);
    for (const fx of [0.6, 0.45, 0.75, 0.3, 0.9]) points.push([box.x + box.width * fx, box.y + box.height * 0.5]);
    await page.mouse.move(box.x + 2, box.y + 2);
    let visible = false;
    let tipText = '';
    for (const [x, y] of points) {
      await page.mouse.move(x, y, { steps: 6 });
      try {
        await waitShown(page, tipSel, `${chart} tooltip`, { timeout: 1200 });
        tipText = norm(await tip.innerText());
        if (tipText) {
          visible = true;
          break;
        }
      } catch {
        // try the next point
      }
    }
    if (!visible) problems.push(`${chart}: no visible chart-tooltip with text after hovering`);
    else if (!/€/.test(tipText)) problems.push(`${chart}: tooltip text has no € amount: "${tipText}"`);
    if (chart === 'chart-balance' && visible) {
      const tb = await tip.boundingBox();
      const vp = page.viewportSize();
      if (tb && (tb.x < -1 || tb.x + tb.width > vp.width + 1)) problems.push(`chart-balance tooltip leaves the viewport horizontally (${Math.round(tb.x)}..${Math.round(tb.x + tb.width)})`);
    }
    await page.mouse.move(1, 1);
  }
  assert(problems.length === 0, problems.join('\n        '));
});

test('f · category filter and search reduce the tx-row count', async (t) => {
  const { page } = await t.open({ query: '/' });
  const n0 = await count(page, 'tx-row');
  assert(n0 > 1, `only ${n0} tx-row elements before filtering`);

  const options = await page.locator(`${tid('filter-category')} option`).evaluateAll((os) => os.map((o) => o.value));
  assert(options.includes('all'), `filter-category has no "all" option (values: ${options.join(', ')})`);
  const pick = options.includes('ki') ? 'ki' : options.find((v) => v && v !== 'all');
  assert(pick, 'filter-category has no category option');
  await page.locator(tid('filter-category')).selectOption(pick);
  const n1 = await eventually(`category "${pick}" reduces the rows`, async () => {
    const n = await count(page, 'tx-row');
    return { ok: n > 0 && n < n0, value: `${n} of ${n0}` };
  });

  await page.locator(tid('filter-category')).selectOption('all');
  await eventually('category "all" restores the rows', async () => {
    const n = await count(page, 'tx-row');
    return { ok: n === n0, value: `${n} of ${n0}` };
  });

  await page.locator(tid('filter-search')).fill('Freelancer');
  await eventually('search "Freelancer" reduces the rows', async () => {
    const n = await count(page, 'tx-row');
    return { ok: n > 0 && n < n0, value: `${n} of ${n0}` };
  });
  const rowsText = await page.locator(tid('tx-row')).allInnerTexts();
  const stray = rowsText.filter((r) => !/freelancer/i.test(r));
  assert(stray.length === 0, `rows not matching "Freelancer": ${short(stray.slice(0, 3))}`);

  await page.locator(tid('filter-search')).fill('zzzz-keine-buchung');
  await eventually('a search without hits shows zero tx-row', async () => {
    const n = await count(page, 'tx-row');
    return { ok: n === 0, value: n };
  });
  await page.locator(tid('filter-search')).fill('');
  await eventually('clearing the search restores the rows', async () => {
    const n = await count(page, 'tx-row');
    return { ok: n === n0, value: `${n} of ${n0} (category step had ${n1.value})` };
  });
});

test('g · "Tabelle" toggles reveal and hide each chart table', async (t) => {
  const { page } = await t.open({ query: '/' });
  const problems = [];
  for (const key of ['balance', 'monthly', 'categories']) {
    const btn = page.locator(tid(`table-toggle-${key}`));
    let tableSel = `${tid(`chart-${key}`)} table`;
    if ((await page.locator(tableSel).count()) === 0) {
      const ctl = await btn.getAttribute('aria-controls');
      if (ctl) tableSel = `[id="${ctl}"] table, table[id="${ctl}"]`;
    }
    const table = page.locator(tableSel).first();
    if ((await table.count()) === 0) {
      problems.push(`chart-${key}: no <table> found`);
      continue;
    }
    if (await shown(page, tableSel)) problems.push(`chart-${key}: table already visible before the toggle`);
    await btn.click();
    try {
      await waitShown(page, tableSel, `table-toggle-${key} reveals the table`, { timeout: 4000 });
    } catch {
      problems.push(`table-toggle-${key}: table did not become visible`);
      continue;
    }
    const rows = await table.locator('tbody tr').count();
    if (rows === 0) problems.push(`chart-${key}: table has no body rows`);
    const pressed = await btn.getAttribute('aria-pressed');
    if (pressed !== null && pressed !== 'true') problems.push(`table-toggle-${key}: aria-pressed is "${pressed}" while the table is shown`);
    await btn.click();
    try {
      await waitShown(page, tableSel, `table-toggle-${key} hides the table again`, { timeout: 4000, state: false });
    } catch {
      problems.push(`table-toggle-${key}: second click did not hide the table again`);
    }
  }
  assert(problems.length === 0, problems.join('\n        '));
});

test('h · CSV import switches to "Lokale Daten" and updates KPIs; broken files show a German error', async (t) => {
  const expected = await fixtureExpectations();
  assert(Math.abs(expected.balance - 18000) > 0.005, 'the fixture must not have the demo balance');
  const { page } = await t.open({ query: '/' });
  const before = await text(page.locator(`${tid('kpi-balance')} .kpi-value`));

  await page.locator(tid('import-input')).setInputFiles(FIXTURE_CSV);
  await eventually('mode-badge switches to "Lokale Daten"', async () => {
    const badge = await text(page.locator(tid('mode-badge')));
    return { ok: badge === 'Lokale Daten', value: badge };
  });
  await eventually(`kpi-balance shows ${expected.balanceText} €`, async () => {
    const v = await text(page.locator(`${tid('kpi-balance')} .kpi-value`));
    return { ok: v.includes(expected.balanceText) && v !== before, value: v };
  });
  await eventually('kpi-net30 shows the imported 30-day net', async () => {
    const v = await text(page.locator(`${tid('kpi-net30')} .kpi-value`));
    return { ok: v.includes(expected.net30Text), value: `${v} (expected ${expected.net30Text})` };
  });
  await eventually(`the transactions table shows the ${expected.count} imported rows`, async () => {
    const n = await count(page, 'tx-row');
    return { ok: n === expected.count, value: n };
  });
  const okStatus = await text(page.locator(tid('import-status')));
  assert(okStatus && !/fehlgeschlagen|fehler|ungültig/i.test(okStatus), `import-status after a good import: "${okStatus}"`);

  const broken = [
    { name: 'kaputt.csv', mimeType: 'text/csv', buffer: Buffer.from('Datum;Betrag;Kategorie;Bezeichnung;Status\n31.02.2026;zwölf;kunden;Kaputte Zeile;gebucht\n', 'utf8') },
    { name: 'kaputt.json', mimeType: 'application/json', buffer: Buffer.from('{"meta": {"today": "2026-11-20",\n  "transactions": [', 'utf8') },
  ];
  for (const file of broken) {
    const prev = await text(page.locator(tid('import-status')));
    await page.locator(tid('import-input')).setInputFiles(file);
    const status = await eventually(`${file.name}: import-status shows a German error`, async () => {
      const s = await text(page.locator(tid('import-status')));
      return { ok: s !== prev && /fehler|fehlgeschlagen|ungültig|zeile|spalte/i.test(s), value: s };
    });
    assert(!/\b(error|invalid|failed|unexpected|line|column)\b/i.test(status.value), `${file.name}: error message is not German: "${status.value}"`);
    const badge = await text(page.locator(tid('mode-badge')));
    assert(badge === 'Lokale Daten', `${file.name}: a broken file replaced the loaded data (mode-badge "${badge}")`);
    const v = await text(page.locator(`${tid('kpi-balance')} .kpi-value`));
    assert(v.includes(expected.balanceText), `${file.name}: a broken file changed kpi-balance to "${v}"`);
  }
});

test('i · agent log: 11 entries + Tagesabschluss, ?hour=10 shows 3, "Tag im Zeitraffer" replays', async (t) => {
  const { page } = await t.open({ query: '/' });
  await settle(page);
  const times = await page.locator(tid('agent-log-entry')).evaluateAll((els) => els.map((el) => {
    const m = /\b(0[89]|1[0-8]):00\b/.exec(el.getAttribute('data-time') || el.textContent || '');
    return m ? m[0] : null;
  }));
  assert(JSON.stringify(times) === JSON.stringify(HOURS), `entry times ${JSON.stringify(times)}, expected 08:00…18:00`);
  await waitShown(page, tid('agent-eod'), 'agent-eod is visible at hour 18');
  const eod = await text(page.locator(tid('agent-eod')));
  assert(/Tagesabschluss/.test(eod), `agent-eod has no "Tagesabschluss" title: "${eod.slice(0, 80)}"`);
  assert(eod.includes(DEMO_BALANCE_TEXT), `agent-eod does not state the balance ${DEMO_BALANCE_TEXT}: "${eod.slice(0, 120)}"`);

  const ten = await t.open({ query: '/?hour=10' });
  await settle(ten.page, { agentEntries: 3 });
  const eodAt10 = ten.page.locator(tid('agent-eod'));
  assert((await eodAt10.count()) === 0 || !(await shown(ten.page, tid('agent-eod'))), '?hour=10 still shows agent-eod');
  await ten.context.close();

  const btn = page.locator(tid('agent-play-day'));
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await eventually('replay clears the log first', async () => {
    const n = await count(page, 'agent-log-entry');
    return { ok: n < 11, value: n };
  }, { timeout: 3000, interval: 20 });
  await eventually('replay adds entries one by one', async () => {
    const n = await count(page, 'agent-log-entry');
    return { ok: n >= 1 && n < 11, value: n };
  }, { timeout: 5000, interval: 30 });
  await eventually('replay ends with 11 entries and the Tagesabschluss', async () => {
    const n = await count(page, 'agent-log-entry');
    const e = await page.locator(tid('agent-eod')).count();
    return { ok: n === 11 && e > 0, value: { entries: n, eod: e } };
  }, { timeout: 30_000, interval: 150 });
  await waitShown(page, tid('agent-eod'), 'agent-eod is visible after the replay');
});

test('j · agent tour (fast): reaches done, cursor visible, caption changes, Esc stops a second run', async (t) => {
  const { page } = await t.open({ query: '/?tour=1&tourSpeed=fast', init: tourRecorder });
  await eventually('window.__tour starts running', async () => {
    const s = await page.evaluate(() => window.__tour && { running: !!window.__tour.running, done: !!window.__tour.done });
    return { ok: !!s && (s.running || s.done), value: s };
  }, { timeout: 10_000, interval: 20 });
  const total = await page.evaluate(() => window.__tour.total);
  assert(total >= 8, `__tour.total is ${total}, SPEC requires at least 8 steps`);
  await eventually('window.__tour.done becomes true', async () => {
    const s = await page.evaluate(() => ({ ...window.__tour }));
    return { ok: s.done === true && s.running === false, value: s };
  }, { timeout: 60_000, interval: 100 });

  const rec = await page.evaluate(() => window.__e2eTour);
  assert(rec.cursorVisible, 'agent-cursor was never visible during the tour');
  const distinct = new Set(rec.captions);
  assert(distinct.size >= Math.min(total, 8) - 1, `caption text changed only ${distinct.size} times: ${short(rec.captions)}`);
  const doneState = await page.evaluate(() => ({ ...window.__tour }));
  assert(doneState.step === doneState.total, `__tour.step ${doneState.step} != total ${doneState.total} after done`);

  // The tour walks the REAL dashboard in SPEC order, its hover step shows the balance
  // tooltip there, and its scenario click switches the forecast in the chart.
  const byStep = rec.byStep || {};
  const focusLog = Object.fromEntries(Object.entries(byStep).map(([n, s]) => [n, s.focus]));
  const stepOf = (id) => Object.keys(byStep).map(Number).sort((a, b) => a - b).find((n) => byStep[n].focus.includes(id));
  const route = ['app-header', 'kpi-balance', 'kpi-runway', 'chart-balance', 'scenario-conservative',
    'alerts', 'chart-monthly', 'chart-categories', 'agent-log', 'scenario-base'];
  const at = route.map(stepOf);
  const missed = route.filter((_, i) => at[i] === undefined);
  assert(!missed.length, `the tour never highlighted ${missed.join(', ')} on the dashboard; focus per step: ${short(focusLog, 400)}`);
  assert(at.every((n, i) => i === 0 || n > at[i - 1]), `tour order differs from SPEC (${route.map((id, i) => `${id}@${at[i]}`).join(', ')})`);
  const hoverStep = byStep[stepOf('chart-balance')];
  assert(/\d{2}\.\d{2}\.\d{4}/.test(hoverStep.tooltip) && /\d,\d{2}\s*€/.test(norm(hoverStep.tooltip)),
    `hover step on chart-balance: no visible chart-tooltip with a date and an amount (got "${short(hoverStep.tooltip)}")`);
  const baseForecast = hoverStep.forecast[hoverStep.forecast.length - 1];
  assert(baseForecast && hoverStep.pressed.join() === 'base', `hover step: expected the base forecast to be drawn (pressed ${hoverStep.pressed.join('/')})`);
  const clickStep = byStep[stepOf('scenario-conservative')];
  assert(clickStep.pressed.includes('conservative'), `the tour's click on scenario-conservative did not press it (pressed: ${clickStep.pressed.join('/')})`);
  assert(clickStep.forecast.some((d) => d !== baseForecast), 'the tour\'s click on scenario-conservative did not change the forecast path in chart-balance');
  const backStep = byStep[stepOf('scenario-base')];
  assert(backStep.forecast[backStep.forecast.length - 1] === baseForecast, 'after the tour\'s click on scenario-base the base forecast is not drawn again');
  const p = await scenarioPressed(page);
  assert(p.base === 'true', `after the tour the base scenario is not selected again: ${JSON.stringify(p)}`);
  await waitShown(page, tid('agent-cursor'), 'agent-cursor is hidden after the tour', { timeout: 4000, state: false });

  // Second run: Esc stops it early.
  await page.locator(tid('tour-start')).click();
  await eventually('second run starts', async () => {
    const s = await page.evaluate(() => ({ ...window.__tour }));
    return { ok: s.running === true && s.step >= 1, value: s };
  }, { timeout: 5000, interval: 20 });
  await page.keyboard.press('Escape');
  const stopped = await eventually('Esc stops the second run', async () => {
    const s = await page.evaluate(() => ({ ...window.__tour }));
    return { ok: s.running === false, value: s };
  }, { timeout: 3000, interval: 20 });
  assert(stopped.value.done !== true, `the second run reports done=true although Esc stopped it (${JSON.stringify(stopped.value)})`);
  assert(stopped.value.step < stopped.value.total, `Esc did not stop early: step ${stopped.value.step} of ${stopped.value.total}`);
  await waitShown(page, tid('agent-cursor'), 'agent-cursor is hidden after Esc', { timeout: 4000, state: false });
}, { timeout: 90_000 });

test('k · theme toggle sets data-theme=dark (and ?theme=dark works)', async (t) => {
  const { page } = await t.open({ query: '/', colorScheme: 'light' });
  const bgLight = await pageBackground(page);
  await page.locator(tid('theme-toggle')).click();
  await eventually('documentElement.dataset.theme === "dark"', async () => {
    const theme = await page.evaluate(() => document.documentElement.dataset.theme || '');
    return { ok: theme === 'dark', value: theme };
  });
  const pressed = await page.locator(tid('theme-toggle')).getAttribute('aria-pressed');
  assert(pressed === null || pressed === 'true', `theme-toggle aria-pressed is "${pressed}" in dark mode`);
  const bgDark = await pageBackground(page);
  const lDark = luminance(bgDark);
  const lLight = luminance(bgLight);
  assert(lDark !== null && lDark < 0.25, `dark page background is not dark: ${bgDark}`);
  assert(lLight === null || lLight > 0.75, `light page background is not light: ${bgLight}`);
  await page.locator(tid('theme-toggle')).click();
  await eventually('second click leaves dark mode', async () => {
    const theme = await page.evaluate(() => document.documentElement.dataset.theme || '');
    return { ok: theme !== 'dark', value: theme };
  });

  const viaParam = await t.open({ query: '/?theme=dark', colorScheme: 'light' });
  const theme = await viaParam.page.evaluate(() => document.documentElement.dataset.theme || '');
  assert(theme === 'dark', `?theme=dark gives data-theme="${theme}"`);
});

test('l · 390 px viewport: no horizontal page scroll in light and dark', async (t) => {
  const problems = [];
  for (const theme of ['light', 'dark']) {
    const { page, context } = await t.open({ query: `/?theme=${theme}`, viewport: MOBILE, colorScheme: theme });
    await settle(page);
    let m = await overflowReport(page);
    if (m.sw > m.iw) problems.push(`${theme}: scrollWidth ${m.sw} > innerWidth ${m.iw}; offenders: ${m.offenders.join(', ') || 'unknown'}`);
    for (const key of ['balance', 'monthly', 'categories']) await page.locator(tid(`table-toggle-${key}`)).click();
    await sleep(150);
    m = await overflowReport(page);
    if (m.sw > m.iw) problems.push(`${theme} with chart tables open: scrollWidth ${m.sw} > innerWidth ${m.iw}; offenders: ${m.offenders.join(', ') || 'unknown'}`);
    await context.close();
  }
  assert(problems.length === 0, problems.join('\n        '));
});

// ======================================================================
// Regressions from review findings
// ======================================================================

// Overlap (px²) of the visible tooltip of `chartId` with the marks it describes:
// the hover dots (line), the non-dimmed columns, or the non-dimmed bar row.
async function tooltipCover(page, chartId) {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    const tipEl = el.querySelector('[data-testid="chart-tooltip"]');
    if (!tipEl || tipEl.hidden) return { shown: false, area: 0 };
    const tip = tipEl.getBoundingClientRect();
    const marks = [
      ...[...el.querySelectorAll('.hover-layer circle')].filter((c) => c.getAttribute('visibility') === 'visible'),
      ...el.querySelectorAll('.bar-group:not(.dim) .bar, .hbar-row:not(.dim) .bar, .hbar-row:not(.dim) text'),
    ].map((n) => n.getBoundingClientRect());
    let area = 0;
    for (const r of marks) {
      const w = Math.min(r.right, tip.right) - Math.max(r.left, tip.left);
      const h = Math.min(r.bottom, tip.bottom) - Math.max(r.top, tip.top);
      if (w > 0 && h > 0) area += w * h;
    }
    return { shown: true, area: Math.round(area), title: tipEl.querySelector('.tt-title')?.textContent };
  }, chartId);
}

test('m · tooltips never cover the point, column group or bar row they describe (390 / 768 / 1440 px)', async (t) => {
  const problems = [];
  for (const viewport of [MOBILE, { width: 768, height: 900 }, DESKTOP]) {
    const { page, context } = await t.open({ query: '/?theme=light', viewport });
    await settle(page);
    for (const id of CHARTS) {
      const svg = page.locator(`${tid(id)} svg[role="img"]`);
      await svg.scrollIntoViewIfNeeded();
      const box = await svg.boundingBox();
      const spots = id === 'chart-balance'
        ? Array.from({ length: 22 }, (_, i) => ({ x: box.x + box.width * (0.1 + i * 0.04), y: box.y + box.height * 0.5 }))
        : await page.evaluate((cid) => [...document.querySelectorAll(`[data-testid="${cid}"] .hover-band`)].map((b) => {
          const r = b.getBoundingClientRect();
          return { x: r.left + r.width * (cid === 'chart-monthly' ? 0.5 : 0.3), y: r.top + r.height / 2 };
        }), id);
      for (const spot of spots) {
        await page.mouse.move(spot.x, spot.y);
        const c = await tooltipCover(page, id);
        if (!c.shown) problems.push(`${viewport.width}px ${id}: no tooltip at x=${Math.round(spot.x)}`);
        else if (c.area > 0) problems.push(`${viewport.width}px ${id} "${c.title}": tooltip covers ${c.area} px² of the hovered marks`);
      }
      // Bar series use square swatches like the legend.
      if (id !== 'chart-balance') {
        const keys = await page.evaluate((cid) => [...document.querySelectorAll(`[data-testid="${cid}"] .tt-key`)].map((k) => k.classList.contains('rect')), id);
        if (!keys.length || keys.some((r) => !r)) problems.push(`${viewport.width}px ${id}: tooltip keys are not square swatches`);
      }
    }
    await context.close();
  }
  assert(problems.length === 0, problems.slice(0, 8).join('\n        '));
});

test('n · the forecast end value is labelled in every scenario (390 / 768 / 1440 px)', async (t) => {
  const problems = [];
  for (const viewport of [MOBILE, { width: 768, height: 900 }, DESKTOP]) {
    for (const sc of ['base', 'conservative', 'optimistic']) {
      const { page, context } = await t.open({ query: `/?theme=light&scenario=${sc}`, viewport });
      const expected = await page.evaluate(async (id) => {
        const m = await import('./src/data/model.js');
        const f = m.forecastSeries(window.__app.getState().dataset, id);
        return m.formatEUR(f[f.length - 1].balance);
      }, sc);
      const labels = await page.evaluate(() => [...document.querySelectorAll('[data-testid="chart-balance"] .value-label')].map((n) => n.textContent));
      if (!labels.map(norm).includes(norm(expected))) problems.push(`${viewport.width}px ${sc}: end value ${expected} missing (labels: ${labels.join(' | ')})`);
      await context.close();
    }
  }
  assert(problems.length === 0, problems.join('\n        '));
});

test('o · tour with charts in "Tabelle" view points at the targets; stopping keeps a scenario the user picked', async (t) => {
  const { page } = await t.open({ query: '/?theme=light&tourSpeed=fast' });
  await settle(page);
  for (const key of ['balance', 'monthly', 'categories']) await page.locator(tid(`table-toggle-${key}`)).click();
  // The table fills its bordered box; text row headers have no tabular figures.
  const tables = await page.evaluate(() => ['chart-balance', 'chart-monthly', 'chart-categories'].map((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    const wrap = el.querySelector('.chart-table-wrap');
    return { id, wrap: wrap.clientWidth, table: el.querySelector('table').getBoundingClientRect().width };
  }));
  for (const tb of tables) assert(tb.table >= tb.wrap - 1, `${tb.id}: table ${tb.table}px is narrower than its box ${tb.wrap}px`);
  const tnum = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="chart-categories"] tbody th')).fontVariantNumeric);
  assert(tnum === 'normal', `category row headers use tabular figures (${tnum}), which widens hyphens`);
  await page.locator(tid('tour-start')).click();
  const seen = new Map();
  const started = Date.now();
  while (Date.now() - started < 40_000) {
    const s = await page.evaluate(() => {
      const cursor = document.querySelector('[data-testid="agent-cursor"]');
      const m = cursor && /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(cursor.style.transform);
      const focus = document.querySelector('.agent-focus');
      const r = focus && focus.getBoundingClientRect();
      const tip = m ? { x: Number(m[1]) + 4, y: Number(m[2]) + 3 } : null;
      const tt = document.querySelector('[data-testid="chart-balance"] [data-testid="chart-tooltip"]');
      return {
        step: window.__tour.step,
        done: window.__tour.done,
        target: focus ? focus.dataset.testid : null,
        inside: !!(tip && r && tip.x >= r.left - 6 && tip.x <= r.right + 6 && tip.y >= r.top - 6 && tip.y <= r.bottom + 6),
        tip,
        balanceTooltip: !!tt && !tt.hidden,
      };
    });
    if (s.target && s.target.startsWith('chart-')) {
      const prev = seen.get(s.target) || { inside: true, tooltip: false };
      seen.set(s.target, { inside: prev.inside && s.inside, tooltip: prev.tooltip || s.balanceTooltip, tip: s.tip });
    }
    if (s.done) break;
    await sleep(20);
  }
  for (const id of CHARTS) {
    const v = seen.get(id);
    assert(v, `the tour never focused ${id}`);
    assert(v.inside, `${id}: the cursor tip ${JSON.stringify(v.tip)} left the highlighted target (table view)`);
  }
  assert(seen.get('chart-balance').tooltip, 'the hover step did not show the balance tooltip while the chart was in table view');
  const views = await page.evaluate(() => ['chart-balance', 'chart-monthly', 'chart-categories'].map((id) => document.querySelector(`[data-testid="${id}"]`).dataset.view));
  assert(views.every((v) => v === 'table'), `the tour did not restore the table views: ${views.join(', ')}`);

  // A scenario picked by the user during the tour survives "Tour stoppen";
  // the tour's own pick ("Vorsichtig") is undone.
  for (const [pick, expected] of [['optimistic', 'optimistic'], [null, 'base']]) {
    await page.locator(tid('tour-start')).click();
    await eventually('the tour passes the "Vorsichtig" click', async () => {
      const s = await page.evaluate(() => ({ step: window.__tour.step, scenario: window.__app.getState().scenario }));
      return { ok: s.step >= 6 && s.scenario === 'conservative', value: s };
    }, { timeout: 20_000, interval: 30 });
    if (pick) await page.locator(tid(`scenario-${pick}`)).click();
    await page.locator(tid('tour-stop')).click();
    await eventually(`scenario is "${expected}" after stopping`, async () => {
      const s = await page.evaluate(() => ({ running: window.__tour.running, scenario: window.__app.getState().scenario }));
      return { ok: !s.running && s.scenario === expected, value: s };
    }, { timeout: 3000 });
    if (pick) await clickScenario(page, 'base');
  }
});

test('p · short import: KPIs average only months with data; monthly chart names the right months', async (t) => {
  const { page } = await t.open({ query: '/?theme=light' });
  await settle(page);
  const csv = '﻿date;amount;category;label;status\r\n01.11.2026;10000;opening;Eröffnung;booked\r\n05.11.2026;1000;kunden;Rechnung;booked\r\n10.11.2026;-4000;personal;Gehalt;booked\r\n02.12.2026;-10;buero;Kaffee;booked\r\n';
  await page.locator(tid('import-input')).setInputFiles({ name: 'kurz.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
  await eventually('mode-badge switches to "Lokale Daten"', async () => {
    const badge = await text(page.locator(tid('mode-badge')));
    return { ok: badge === 'Lokale Daten', value: badge };
  });
  const burn = await text(page.locator(tid('kpi-burn')));
  const runway = await text(page.locator(tid('kpi-runway')));
  assert(burn.includes('4.000,00 €') && /Nov 26/.test(burn) && !/Sep/.test(burn), `kpi-burn should average November only: "${burn}"`);
  assert(runway.includes('2,3 Monate'), `kpi-runway should be 2,3 Monate (6.990 € / 3.000 €): "${runway}"`);

  // Today on the last day of a month: that month is complete.
  const r = await page.evaluate(async () => {
    const { createDemoData } = await import('./src/data/demo.js');
    window.__app.loadDataset(createDemoData({ today: '2026-11-30' }));
    const endOfMonth = {
      aria: document.querySelector('[data-testid="chart-monthly"] svg[role="img"]').getAttribute('aria-label'),
      partial: document.querySelectorAll('[data-testid="chart-monthly"] .bar-group.is-partial').length,
    };
    window.__app.loadDataset(createDemoData());
    const running = {
      partialKey: [...document.querySelectorAll('[data-testid="chart-monthly"] .bar-group.is-partial')].map((g) => g.dataset.key),
    };
    return { endOfMonth, running };
  });
  assert(/Letzter voller Monat Nov 26/.test(r.endOfMonth.aria), `aria-label names the wrong last full month: ${r.endOfMonth.aria}`);
  assert(r.endOfMonth.partial === 0, 'a complete month is drawn as running');
  assert(r.running.partialKey.join() === '2026-12', `the running month should be marked: ${r.running.partialKey.join()}`);
});

test('q · KPI values line up in one row at 1024 / 1100 / 1440 px', async (t) => {
  for (const width of [1024, 1100, 1440]) {
    const { page, context } = await t.open({ query: '/?theme=light', viewport: { width, height: 900 } });
    const tops = await page.evaluate((ids) => ids.slice(1).map((id) => Math.round(document.querySelector(`[data-testid="${id}"] .kpi-value`).getBoundingClientRect().top)), KPI_TILES);
    assert(new Set(tops).size === 1, `${width}px: KPI values at different heights ${tops.join(' / ')}`);
    await context.close();
  }
});

test('r · 390 px: amount column visible, long imported labels wrap, "Demo laden" keeps keyboard focus', async (t) => {
  const { page } = await t.open({ query: '/?theme=light', viewport: MOBILE });
  await settle(page);
  const amount = await page.evaluate(() => {
    const cell = document.querySelector('[data-testid="tx-row"] td.num');
    const scroller = cell.closest('.table-scroll');
    const c = cell.getBoundingClientRect();
    const s = scroller.getBoundingClientRect();
    return { right: c.right, left: c.left, boxRight: s.right, sw: scroller.scrollWidth, cw: scroller.clientWidth };
  });
  assert(amount.right <= amount.boxRight + 1 && amount.sw <= amount.cw + 1, `the amount column needs sideways scrolling at 390 px: ${JSON.stringify(amount)}`);

  const csv = 'date;amount;category;label;status\n2026-11-01;9000;opening;Saldo;booked\n2026-11-20;-100;buero;Porto;booked\n2026-12-01;-50;buero;Papier;booked\n2026-12-10;-2.400,00;steuer;FINANZAMTZAHLUNGSREFERENZ0123456789ABCDEFGH;planned\n';
  await page.locator(tid('import-input')).setInputFiles({ name: 'referenz.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
  await eventually('mode-badge switches to "Lokale Daten"', async () => {
    const badge = await text(page.locator(tid('mode-badge')));
    return { ok: badge === 'Lokale Daten', value: badge };
  });
  await settle(page);
  const m = await overflowReport(page);
  assert(m.sw <= m.iw, `long label overflows: scrollWidth ${m.sw} > innerWidth ${m.iw}; offenders: ${m.offenders.join(', ')}`);
  const clipped = await page.evaluate(() => [...document.querySelectorAll('.alert-title, .alert-detail, .agent-entry__text, .agent-eod__list li, .agent-eod__steps li')]
    .filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className || n.tagName));
  assert(clipped.length === 0, `text is cut off: ${clipped.join(', ')}`);

  await page.focus('#demo-reset');
  await page.keyboard.press('Enter');
  await eventually('demo data is back', async () => {
    const badge = await text(page.locator(tid('mode-badge')));
    return { ok: badge === 'Offline-Demo', value: badge };
  });
  const active = await page.evaluate(() => ({ tag: document.activeElement.tagName, id: document.activeElement.id }));
  assert(active.tag !== 'BODY', 'keyboard focus fell back to <body> after "Demo laden"');
});

// ======================================================================
// Screenshots (deviceScaleFactor 2) and the tour video
// ======================================================================

async function savePage(page, file, opts = {}) {
  const dest = path.join(SHOTS_DIR, file);
  await page.screenshot({ path: dest, animations: 'disabled', caret: 'hide', ...opts });
  const size = await fileSize(dest);
  assert(size > 5000, `${file} is suspiciously small (${size} bytes)`);
  return dest;
}

async function saveElement(locator, file) {
  const dest = path.join(SHOTS_DIR, file);
  await locator.scrollIntoViewIfNeeded();
  await locator.screenshot({ path: dest, animations: 'disabled', caret: 'hide' });
  const size = await fileSize(dest);
  assert(size > 5000, `${file} is suspiciously small (${size} bytes)`);
  return dest;
}

for (const [file, theme, viewport] of [
  ['01-desktop-hell.png', 'light', DESKTOP],
  ['02-desktop-dunkel.png', 'dark', DESKTOP],
  ['03-mobil-hell.png', 'light', MOBILE],
  ['04-mobil-dunkel.png', 'dark', MOBILE],
]) {
  shot(`screenshot ${file}`, async (t) => {
    const { page } = await t.open({ query: `/?theme=${theme}`, viewport, colorScheme: theme, deviceScaleFactor: 2 });
    await settle(page);
    await savePage(page, file, { fullPage: true });
  });
}

shot('screenshot 05-agent-tour.png (mid-tour, normal speed)', async (t) => {
  const { page } = await t.open({ query: '/?theme=light&tour=1', viewport: DESKTOP, colorScheme: 'light', deviceScaleFactor: 2 });
  // The hover step on the balance chart (or, failing that, the scenario click).
  await eventually('the tour reaches the balance chart or the scenario step', async () => {
    const s = await page.evaluate(() => ({
      chart: !!document.querySelector('[data-testid="chart-balance"].agent-focus'),
      scenario: !!document.querySelector('[data-testid="scenario-conservative"].agent-focus'),
      tour: window.__tour ? { ...window.__tour } : null,
    }));
    return { ok: s.chart || s.scenario, value: s };
  }, { timeout: 60_000, interval: 50 });
  await waitShown(page, tid('agent-caption'), 'agent-caption is visible mid-tour');
  await waitShown(page, tid('agent-cursor'), 'agent-cursor is visible mid-tour');
  await sleep(600);
  const still = await page.evaluate(() => !!document.querySelector('[data-testid="chart-balance"].agent-focus, [data-testid="scenario-conservative"].agent-focus'));
  assert(still, 'the tour moved on before the screenshot could be taken');
  await savePage(page, '05-agent-tour.png', { animations: 'allow' });
  await page.keyboard.press('Escape');
}, { timeout: 90_000 });

shot('screenshot 06-agent-protokoll.png (agent-log element)', async (t) => {
  const { page } = await t.open({ query: '/?theme=light', viewport: DESKTOP, colorScheme: 'light', deviceScaleFactor: 2 });
  await settle(page);
  await waitShown(page, tid('agent-eod'), 'agent-eod is visible');
  await saveElement(page.locator(tid('agent-log')), '06-agent-protokoll.png');
});

shot('screenshot 07-szenario-vorsichtig.png (balance chart, "Vorsichtig")', async (t) => {
  const { page } = await t.open({ query: '/?theme=light', viewport: DESKTOP, colorScheme: 'light', deviceScaleFactor: 2 });
  await settle(page);
  await clickScenario(page, 'conservative');
  await sleep(300);
  const section = page.locator('section').filter({ has: page.locator(tid('chart-balance')) }).last();
  assert((await section.count()) > 0, 'no <section> around chart-balance');
  await saveElement(section, '07-szenario-vorsichtig.png');
});

shot('screenshot 08-import-lokal.png (after the CSV import)', async (t) => {
  const { page } = await t.open({ query: '/?theme=light', viewport: DESKTOP, colorScheme: 'light', deviceScaleFactor: 2 });
  await settle(page);
  await page.locator(tid('import-input')).setInputFiles(FIXTURE_CSV);
  await eventually('mode-badge switches to "Lokale Daten"', async () => {
    const badge = await text(page.locator(tid('mode-badge')));
    return { ok: badge === 'Lokale Daten', value: badge };
  });
  await settle(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await savePage(page, '08-import-lokal.png', { fullPage: true });
});

shot('video agent-tour.webm (full tour, normal speed, 1280x800)', async (t) => {
  await mkdir(TMP_DIR, { recursive: true });
  const dir = await mkdtemp(path.join(TMP_DIR, 'video-'));
  const dest = path.join(SHOTS_DIR, 'agent-tour.webm');
  try {
    const { page, context } = await t.open({
      query: '/?theme=light&tour=1&tourSpeed=normal',
      viewport: VIDEO,
      colorScheme: 'light',
      recordVideo: { dir, size: VIDEO },
    });
    await eventually('the tour starts', async () => {
      const s = await page.evaluate(() => (window.__tour ? { ...window.__tour } : null));
      return { ok: !!s && (s.running || s.done), value: s };
    }, { timeout: 10_000 });
    await eventually('the tour reaches done', async () => {
      const s = await page.evaluate(() => ({ ...window.__tour }));
      return { ok: s.done === true, value: s };
    }, { timeout: 180_000, interval: 250 });
    await sleep(900);
    const video = page.video();
    assert(video, 'Playwright did not record a video');
    await context.close();
    await moveFile(await video.path(), dest);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  const size = await fileSize(dest);
  assert(size > 20_000, `agent-tour.webm is suspiciously small (${size} bytes)`);
}, { timeout: 240_000, video: true });

// ======================================================================
// Runner
// ======================================================================

function selectSteps() {
  let list = steps;
  if (ARGS.screenshotsOnly) list = list.filter((s) => s.kind !== 'test');
  if (ARGS.skipScreenshots) list = list.filter((s) => s.kind === 'test');
  if (ARGS.skipVideo) list = list.filter((s) => s.kind !== 'video');
  if (ARGS.grep) list = list.filter((s) => s.name.toLowerCase().includes(ARGS.grep.toLowerCase()));
  return list;
}

async function captureFailure(t, name) {
  const dir = path.join(TMP_DIR, 'failures');
  const saved = [];
  try {
    await mkdir(dir, { recursive: true });
    let i = 0;
    for (const page of t.pages) {
      if (page.isClosed()) continue;
      i += 1;
      const file = path.join(dir, `${slug(name)}-${i}.png`);
      await page.screenshot({ path: file, timeout: 5000 });
      saved.push(file);
    }
  } catch {
    // best effort only
  }
  return saved;
}

async function runStep(step) {
  const t = { contexts: [], pages: [], records: [] };
  t.open = (opts) => openPage(t, opts);
  const started = Date.now();
  let timer;
  let error = null;
  try {
    await Promise.race([
      step.fn(t),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new AssertionError(`timed out after ${step.timeout / 1000} s`)), step.timeout);
      }),
    ]);
    // Global guards for every page the step opened.
    const issues = [];
    for (const rec of t.records) {
      if (rec.external.length) issues.push(`external requests (${rec.label}): ${rec.external.join(', ')}`);
      if (rec.pageErrors.length) issues.push(`uncaught page errors (${rec.label}): ${rec.pageErrors.join(' | ')}`);
      if (rec.consoleErrors.length) issues.push(`console errors (${rec.label}): ${rec.consoleErrors.join(' | ')}`);
    }
    if (issues.length) throw new AssertionError(issues.join('\n        '));
  } catch (err) {
    error = err;
  } finally {
    clearTimeout(timer);
  }
  const shots = error ? await captureFailure(t, step.name) : [];
  await Promise.all(t.contexts.map((c) => c.close().catch(() => {})));
  return { step, ms: Date.now() - started, error, shots };
}

function printHelp() {
  console.log(`Usage: node tests/e2e/run.mjs [--screenshots-only] [--skip-screenshots] [--skip-video] [--grep <text>]`);
}

async function main() {
  if (ARGS.help) {
    printHelp();
    process.exitCode = ARGS.bad ? 2 : 0;
    return;
  }
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (err) {
    console.error(`FAIL  setup: Playwright could not be loaded (${err.message.split('\n')[0]}).`);
    console.error('      It must be installed globally and reachable via NODE_PATH.');
    process.exitCode = 1;
    return;
  }

  const list = selectSteps();
  if (!list.length) {
    console.error('No steps match the given options.');
    process.exitCode = 1;
    return;
  }
  if (list.some((s) => s.kind !== 'test')) await mkdir(SHOTS_DIR, { recursive: true });

  const server = await startServer({ port: 0 });
  BASE_URL = `http://127.0.0.1:${server.port}/`;
  const t0 = Date.now();
  const results = [];
  try {
    browser = await chromium.launch();
    console.log(`Cashflow-Dashboard E2E · ${BASE_URL} · Chromium ${browser.version()} · ${list.length} steps\n`);
    for (const step of list) {
      const r = await runStep(step);
      results.push(r);
      const secs = `${(r.ms / 1000).toFixed(1)} s`;
      if (!r.error) {
        console.log(`PASS  ${step.name}  (${secs})`);
      } else {
        console.log(`FAIL  ${step.name}  (${secs})`);
        const msg = r.error instanceof AssertionError ? r.error.message : (r.error.stack || String(r.error)).split('\n').slice(0, 4).join('\n        ');
        console.log(`        ${msg}`);
        if (r.shots.length) console.log(`        failure screenshot: ${r.shots.join(', ')}`);
      }
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    await server.close();
  }

  const failed = results.filter((r) => r.error);
  const passed = results.length - failed.length;
  const tests = results.filter((r) => r.step.kind === 'test');
  const media = results.length - tests.length;
  console.log(`\n${'─'.repeat(72)}`);
  console.log(`Summary: ${passed} passed, ${failed.length} failed, ${results.length} total`
    + ` (${tests.length} tests, ${media} screenshot/video steps) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (failed.length) {
    const shortName = (n) => (n.includes(' · ') ? n.split(' · ')[0] : n.split(' (')[0]);
    console.log(`Failed: ${failed.map((r) => shortName(r.step.name)).join(', ')}`);
  }
  if (media) console.log(`Screenshots: ${SHOTS_DIR}`);
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((err) => {
  console.error('FAIL  runner crashed:', err && err.stack ? err.stack : err);
  process.exitCode = 1;
});
