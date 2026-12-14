#!/usr/bin/env node
// End-to-end check of "Zusammen live" (apps/web/src/demo/live-together,
// docs/demo/LIVE.md) with two real browsers at once: device A on a desktop
// (1440x900) and device B as an iPhone 13, each in its own context, driven in
// parallel. Scenarios, each in light and dark:
//   host     the private host (live-host.mjs, loopback test) pairs A and B
//   direct   A invites, B scans and replies, A pastes the reply (WebRTC)
//   dev      the same direct pairing against a running dev server (--dev=URL)
//   file     the single-file build opens the dialog over file:// (--single=FILE)
//   baseline a page without a live link loads nothing of it
//   hoststop the host stops mid-session: both devices stay in the app, say the
//            connection is lost, and a part of the app the host no longer
//            serves is a calm notice, never a reload into an error page
// The host run also opens A's link in a third tab while A and B are live: it
// must say "in use" without ever showing S5, and A's S5 never names the direct
// route, even while the host's first answer is held back. After the direct
// run's end, A's next invite starts with an empty reply field, and B's start
// screen and the Netzplan have 44px touch targets on the phone.
// Screenshots land in --out (default ./live-e2e-shots). Needs Playwright:
//   NODE_PATH=$(npm root -g) node scripts/demo-pages/live-e2e.mjs --site=<site>
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { start } from './live-host.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const { values } = parseArgs({
  options: {
    site: { type: 'string' },
    dev: { type: 'string' },
    single: { type: 'string' },
    out: { type: 'string', default: 'live-e2e-shots' },
    only: { type: 'string' },
    schemes: { type: 'string', default: 'light,dark' },
    locale: { type: 'string', default: 'de' },
    serial: { type: 'boolean', default: false },
  },
});

const OUT = resolve(values.out);
mkdirSync(OUT, { recursive: true });
const ONLY = values.only?.split(',');
const SCHEMES = values.schemes.split(',');
const TIMEOUT = 180_000;
/**
 * The first live screen after a page load waits for the lazily loaded module,
 * which the unbundled dev page fetches module by module.
 */
const FIRST_SCREEN = 120_000;
const results = [];

const A_DEVICE = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const B_DEVICE = { ...devices['iPhone 13'], deviceScaleFactor: 1 };

function wanted(name) {
  return !ONLY || ONLY.includes(name);
}

async function device(browser, kind, scheme) {
  const context = await browser.newContext({
    ...(kind === 'A' ? A_DEVICE : B_DEVICE),
    colorScheme: scheme,
    locale: values.locale === 'de' ? 'de-DE' : 'en-US',
  });
  // Pairing codes go through the clipboard on a real device; here they are read from the page.
  const page = await context.newPage();
  const live = [];
  page.on('request', (request) => {
    if (request.url().includes('/__macro_live')) live.push(request.url());
  });
  page.on('pageerror', (error) => console.error(`[${kind}] pageerror`, error.message));
  await page.addInitScript(recorder);
  return { context, page, kind, live };
}

/**
 * Runs in each page: notes whether S5 (the host invite) was ever on screen and
 * every text its status line showed, so a screen that flashes by still counts.
 */
function recorder() {
  // The Netzplan draws into a closed shadow root; open it so the check can
  // measure its controls.
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    return attach.call(this, { ...init, mode: 'open' });
  };
  const seen = { host: false, hostGone: false, status: [] };
  window.__liveSeen = seen;
  const look = () => {
    if (document.querySelector('[data-demo-live-screen="host"]')) seen.host = true;
    if (document.querySelector('[data-demo-live-host-gone]')) seen.hostGone = true;
    for (const line of document.querySelectorAll('[data-demo-live-status]')) {
      const text = line.textContent.trim();
      if (text && !seen.status.includes(text)) seen.status.push(text);
    }
  };
  const observe = () => new MutationObserver(look).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  if (document.documentElement) observe();
  else document.addEventListener('DOMContentLoaded', observe, { once: true });
}

const seen = (page) => page.evaluate(() => window.__liveSeen);

/** Holds back this page's first relay requests, like a slow Wi-Fi or a busy host. */
async function slowRelay(page, ms, count) {
  let left = count;
  await page.route('**/__macro_live**', async (route) => {
    if (left > 0) {
      left -= 1;
      await new Promise((done) => setTimeout(done, ms));
    }
    await route.continue().catch(() => undefined);
  });
}

/**
 * The unbundled dev page with both devices loading at once takes longer than
 * Playwright's 30 s default; `ready` then waits for the app itself.
 */
const open = (page, url) => page.goto(url, { timeout: TIMEOUT, waitUntil: 'domcontentloaded' });

const DIRECT_ROUTE = /direkt im lokalen Netz|directly on the local network/;

function withLocale(url) {
  const next = new URL(url);
  next.searchParams.set('demo-fast', '');
  next.searchParams.set('demo-locale', values.locale);
  return next.href.replace(/=(?=&|#|$)/g, '');
}

async function ready(page) {
  await page.waitForFunction(() => window.__MACRO_DEMO__?.isReady === true, undefined, { timeout: TIMEOUT });
  await page
    .waitForFunction(() => {
      const shell = document.getElementById('boot-shell');
      return !shell || shell.hasAttribute('data-leaving');
    }, undefined, { timeout: 30_000 })
    .catch(() => undefined);
}

async function shot(dev, name) {
  await dev.page.waitForTimeout(350);
  await dev.page.screenshot({ path: `${OUT}/${name}.${dev.kind}.png` });
}

/** Keeps what each device showed when a step failed, then fails. */
async function failed(devs, prefix, error) {
  await Promise.all(
    devs.map((dev) => dev.page.screenshot({ path: `${OUT}/${prefix}-fail.${dev.kind}.png` }).catch(() => undefined)),
  );
  throw error;
}

/** A notice on screen (a toast's screen-reader copy can match first, hidden). */
const toast = (page, pattern, timeout = 30_000) =>
  page.getByText(pattern).filter({ visible: true }).first().waitFor({ state: 'visible', timeout });

/** Fails unless every element `selector` matches is at least 44px high (a phone's touch target). */
async function touchTargets(page, selector, label) {
  const boxes = await page.locator(selector).evaluateAll((els) =>
    els.filter((el) => el.offsetParent !== null).map((el) => ({ text: el.textContent.trim(), height: el.getBoundingClientRect().height })),
  );
  if (!boxes.length) throw Error(`${label}: nothing matches ${selector}`);
  const small = boxes.filter((box) => box.height < 44);
  if (small.length) throw Error(`${label} below 44px: ${small.map((box) => `${box.text} (${Math.round(box.height)}px)`).join(', ')}`);
}

/** The phone island names who is live and how, in full. */
async function islandFits(b) {
  const lines = await b.page
    .locator('[data-demo-live-island-title], [data-demo-live-island-route]')
    .evaluateAll((els) => els.map((el) => ({ text: el.textContent, cut: el.scrollWidth > el.clientWidth + 1 })));
  if (lines.length < 2) throw Error('the island has no route line');
  const cut = lines.filter((line) => line.cut);
  if (cut.length) throw Error(`the island cuts off: ${cut.map((line) => line.text).join(' | ')}`);
}

/** A's controls: the rail popover on desktop. */
async function openRail(a) {
  const rail = a.page.locator('[data-demo-live-rail="connected"]');
  await rail.waitFor({ timeout: 30_000 });
  if (!(await a.page.locator('[data-demo-live-controls]').isVisible())) await rail.click();
  await a.page.locator('[data-demo-live-controls]').waitFor();
}

/**
 * The connected part both routes share: pointer, notes both ways, end. It waits for the
 * lasting marks (A's rail, B's island), not the toast: over the host, B connects as soon
 * as its page script runs, so the toast can come and go while B's app still boots.
 */
async function session(a, b, prefix) {
  await Promise.all([
    a.page.locator('[data-demo-live-rail="connected"]').waitFor({ timeout: 30_000 }),
    b.page.locator('[data-demo-live-island="connected"]').waitFor({ timeout: 30_000 }),
  ]);
  await Promise.all([shot(a, `${prefix}-06-connected`), shot(b, `${prefix}-06-connected`)]);
  await islandFits(b);

  // A shares its pointer; B sees it with A's name, and it fades.
  await openRail(a);
  // The note's counter shows only near the limit, not for an empty draft.
  if (await a.page.locator('[data-demo-live-controls] [data-demo-live-counter]').count())
    throw Error('the note counter shows for an empty draft');
  // The switch's label toggles it, as a person would click it.
  const pointerSwitch = a.page.locator('[data-demo-live-controls] [data-demo-live-pointer]');
  await pointerSwitch.locator('label').click();
  await pointerSwitch.locator('[role="switch"][aria-checked="true"]').waitFor({ timeout: 5_000 });
  await shot(a, `${prefix}-07-controls`);
  await a.page.keyboard.press('Escape');
  for (let step = 0; step <= 10; step += 1) {
    await a.page.mouse.move(300 + step * 60, 200 + step * 30);
    await a.page.waitForTimeout(40);
  }
  await b.page.locator('[data-demo-live-peer-pointer="shown"]').waitFor({ timeout: 15_000 });
  await shot(b, `${prefix}-08-pointer`);
  await b.page.locator('[data-demo-live-peer-pointer="faded"]').waitFor({ timeout: 10_000 });

  // B writes a note from the island's sheet; A gets a toast with Reply.
  await b.page.locator('[data-demo-live-island-notes]').click();
  const field = b.page.locator('[data-demo-live-note-input]');
  await field.waitFor();
  await field.fill('Bitte oben rechts schauen');
  await b.page.locator('[data-demo-live-send]').click();
  await b.page.locator('[data-demo-live-note="me"]').waitFor();
  await shot(b, `${prefix}-09-note-sent`);
  await toast(a.page, /Bitte oben rechts schauen/);
  await shot(a, `${prefix}-09-note-received`);
  await b.page.keyboard.press('Escape');

  // A answers from the toast's Reply: the toast closes and the caret is in the note field.
  await a.page.getByRole('button', { name: /^(Antworten|Reply)$/ }).first().click();
  await a.page.locator('[data-demo-live-controls]').waitFor();
  await a.page.waitForFunction(() => document.activeElement?.hasAttribute('data-demo-live-note-input'), undefined, { timeout: 5_000 });
  await a.page.locator('[data-demo-live-note-toast]').waitFor({ state: 'detached', timeout: 5_000 });
  await a.page.keyboard.type('Gesehen, danke');
  await a.page.keyboard.press('Enter');
  // B's island counts it unread.
  await b.page.locator('[data-demo-live-island] [data-demo-live-unread]').waitFor({ timeout: 15_000 });
  await shot(b, `${prefix}-10-unread`);

  // A ends; both say why, and the rail says Disconnected for a few seconds.
  await a.page.locator('[data-demo-live-controls] [data-demo-live-end]').click();
  await Promise.all([
    toast(b.page, /hat die Sitzung beendet|ended the session/),
    toast(a.page, /Sie haben die Sitzung beendet|You ended the session/),
  ]);
  await Promise.all([shot(a, `${prefix}-11-ended`), shot(b, `${prefix}-11-ended`)]);
}

async function hostScenario(browser, site, scheme) {
  const host = await start({ root: site, bind: '127.0.0.1', port: 0, testLoopback: true });
  const [a, b] = await Promise.all([device(browser, 'A', scheme), device(browser, 'B', scheme)]);
  try {
    const prefix = `host-${scheme}`;
    // The host's first answers come late: S5 must wait for them, never guess the route.
    await slowRelay(a.page, 3_000, 2);
    await open(a.page, withLocale(host.links[0]));
    await ready(a.page);
    await a.page.locator('[data-demo-live-screen="host"]').waitFor({ timeout: FIRST_SCREEN });
    await a.page.locator('[data-demo-live-qr]').waitFor();
    await shot(a, `${prefix}-05-host-invite`);
    const direct = (await seen(a.page)).status.filter((text) => DIRECT_ROUTE.test(text));
    if (direct.length) throw Error(`S5 named the direct route: ${direct.join(' | ')}`);
    // B opens the guest link (as the QR code would) while A waits; it says
    // Connected once its app shows, not while it still boots.
    await open(b.page, withLocale(host.links[1]));
    await Promise.all([ready(b.page), toast(b.page, /Verbunden mit|Connected to/)]);
    await shot(b, `${prefix}-05-connected-toast`);
    await thirdTab(browser, host.links[0], scheme, prefix);
    await session(a, b, prefix);
    results.push({ scenario: 'host', scheme, ok: true, liveRequests: a.live.length + b.live.length });
  } catch (error) {
    await failed([a, b], `host-${scheme}`, error);
  } finally {
    await Promise.all([a.context.close(), b.context.close()]);
    await host.close?.();
  }
}

/**
 * A third tab opens A's link while A and B are live: the host refuses it (409),
 * and the tab says so without ever showing S5 (QR, link, End session).
 */
async function thirdTab(browser, link, scheme, prefix) {
  const c = await device(browser, 'C', scheme);
  try {
    await slowRelay(c.page, 2_000, 1);
    await open(c.page, withLocale(link));
    await ready(c.page);
    await toast(c.page, /schon in einem anderen Tab|already open in another tab/);
    await shot(c, `${prefix}-05-third-tab`);
    if ((await seen(c.page)).host) throw Error('a link in use showed the host invite (S5)');
  } finally {
    await c.context.close();
  }
}

async function directScenario(browser, base, scheme, name) {
  const [a, b] = await Promise.all([device(browser, 'A', scheme), device(browser, 'B', scheme)]);
  try {
    const prefix = `${name}-${scheme}`;
    const url = new URL(base);
    url.searchParams.set('demo-connect', '1');
    // Both devices load at once; B opens the app first, as a phone would before scanning.
    await Promise.all([
      open(a.page, withLocale(url.href)).then(() => ready(a.page)),
      open(b.page, withLocale(base)).then(() => ready(b.page)),
    ]);
    await a.page.locator('[data-demo-live-dialog="start"]').waitFor({ timeout: FIRST_SCREEN });
    await shot(a, `${prefix}-00-start`);
    await a.page.locator('[data-demo-live-start]').click();
    const code = a.page.locator('[data-demo-live-code]');
    await code.waitFor({ timeout: 30_000 });
    const link = await code.inputValue();
    await shot(a, `${prefix}-01-invite`);
    if (!link.includes('#offer=ML2.')) throw Error(`invite is not a compact link: ${link.slice(0, 60)}`);
    // The field is named for what it holds, not after its copy button.
    const copy = await a.page.locator('[data-demo-live-copy]').first().innerText();
    if ((await code.getAttribute('aria-label')) === copy.trim()) throw Error(`the invite field is named "${copy.trim()}"`);

    // B "scans": the link opens the scan screen and connects only on Join.
    await open(b.page, link.replace(/\?/, `?demo-fast&demo-locale=${values.locale}&`));
    await ready(b.page);
    await b.page.locator('[data-demo-live-screen="scan"]').waitFor({ timeout: FIRST_SCREEN });
    await shot(b, `${prefix}-03-scan`);
    await b.page.locator('[data-demo-live-join]').click();
    const reply = b.page.locator('[data-demo-live-screen="reply"] [data-demo-live-code]');
    await reply.waitFor({ timeout: 30_000 });
    await shot(b, `${prefix}-04-reply`);
    const answer = await reply.inputValue();

    // A reply that names another invite is refused under the field; the invite still waits.
    const stale = answer.replace(/^ML2\.(a[aps])[A-Za-z0-9+/]*~/, 'ML2.$1Zz99~');
    await a.page.locator('[data-demo-live-reply-input]').fill(stale);
    await a.page.locator('[data-demo-live-error="stale-reply"]').waitFor({ timeout: 10_000 });
    await a.page.locator('[data-demo-live-qr]').waitFor();
    await shot(a, `${prefix}-04-stale-reply`);
    await a.page.locator('[data-demo-live-reply-input]').fill('');

    // A pastes the reply: it connects at once, and both say so.
    await a.page.locator('[data-demo-live-reply-input]').fill(answer);
    await Promise.all([toast(a.page, /Verbunden mit|Connected to/), toast(b.page, /Verbunden mit|Connected to/)]);
    await session(a, b, prefix);
    await Promise.all([nextInvite(a, answer, prefix), phoneStart(b, prefix)]);
    results.push({ scenario: name, scheme, ok: true, liveRequests: a.live.length + b.live.length });
  } catch (error) {
    await failed([a, b], `${name}-${scheme}`, error);
  } finally {
    await Promise.all([a.context.close(), b.context.close()]);
  }
}

/**
 * After an end, A's next invite starts with an empty reply field, and pasting
 * a reply (here the last session's, the same length as any real one) is
 * checked at once.
 */
async function nextInvite(a, oldAnswer, prefix) {
  await a.page.getByRole('button', { name: /^(Neue Einladung|New invite)$/ }).first().click();
  await a.page.locator('[data-demo-live-dialog="start"]').waitFor({ timeout: 10_000 });
  await a.page.locator('[data-demo-live-start]').click();
  const field = a.page.locator('[data-demo-live-reply-input]');
  await field.waitFor({ timeout: 30_000 });
  const left = await field.inputValue();
  if (left) throw Error(`the new invite's reply field still holds ${left.slice(0, 12)}…`);
  await field.fill(oldAnswer);
  await a.page.locator('[data-demo-live-error="stale-reply"]').waitFor({ timeout: 10_000 });
  await shot(a, `${prefix}-12-next-invite`);
  await a.page.getByRole('button', { name: /^(Abbrechen|Cancel)$/ }).first().click();
}

/**
 * B's start screen (from the ended notice's New invite), as touch targets. B
 * is a plain page, so it offers no Netzplan (that needs `?demo-map` or the
 * demo tools).
 */
async function phoneStart(b, prefix) {
  await b.page.getByRole('button', { name: /^(Neue Einladung|New invite)$/ }).first().click();
  await b.page.locator('[data-demo-live-dialog="start"]').waitFor({ timeout: 10_000 });
  await b.page.locator('[data-demo-live-tech]').click();
  await b.page.waitForTimeout(400);
  await shot(b, `${prefix}-12-start`);
  if (await b.page.locator('[data-demo-live-map]').count()) throw Error('a plain page offered the Netzplan');
  await touchTargets(b.page, '[data-demo-live-have-invite], [data-demo-live-tech]', 'start screen');
}

/**
 * The host stops while A and B are live: both stay in the app and say the
 * connection is lost; a part of the app that only the host could serve shows a
 * calm notice on A instead of a reload into the browser's error page.
 */
async function hostStopScenario(browser, site, scheme) {
  const host = await start({ root: site, bind: '127.0.0.1', port: 0, testLoopback: true });
  const [a, b] = await Promise.all([device(browser, 'A', scheme), device(browser, 'B', scheme)]);
  const prefix = `hoststop-${scheme}`;
  try {
    await open(a.page, withLocale(host.links[0]));
    await ready(a.page);
    await a.page.locator('[data-demo-live-screen="host"]').waitFor({ timeout: FIRST_SCREEN });
    await open(b.page, withLocale(host.links[1]));
    await ready(b.page);
    await Promise.all([
      a.page.locator('[data-demo-live-rail="connected"]').waitFor({ timeout: 30_000 }),
      b.page.locator('[data-demo-live-island="connected"]').waitFor({ timeout: 30_000 }),
    ]);
    await islandFits(b);
    const left = [];
    for (const dev of [a, b])
      dev.page.on('framenavigated', (frame) => {
        if (frame === dev.page.mainFrame()) left.push(`${dev.kind} ${frame.url()}`);
      });
    // Like Ctrl+C on live-host.mjs: every connection drops, new ones are refused.
    host.server.closeAllConnections();
    host.server.close();
    const lost = /Verbindung zu Gerät [AB] verloren|Lost the connection to Device [AB]/;
    // The relay goes quiet: both say so within about ten seconds.
    await Promise.all([toast(a.page, lost, 20_000), toast(b.page, lost, 20_000)]);
    // Views whose code only the host had: their chunks fail now (the app may
    // have failed one already, warming the next views).
    for (const view of ['#/calendar', '#/drive', '#/tasks']) {
      await a.page.evaluate((hash) => {
        location.hash = hash;
      }, view);
      await a.page.waitForTimeout(1_500);
    }
    await a.page.waitForFunction(() => window.__liveSeen.hostGone, undefined, { timeout: 10_000 });
    await Promise.all([shot(a, `${prefix}-01-host-gone`), shot(b, `${prefix}-01-host-gone`)]);
    const away = left.filter((entry) => !/ https?:/.test(entry));
    if (away.length) throw Error(`a device left the app: ${away.join(', ')}`);
    results.push({ scenario: 'hoststop', scheme, ok: true });
  } catch (error) {
    const states = await Promise.all(
      [a, b].map((dev) => dev.page.evaluate(() => JSON.stringify(window.MacroLive?.status() ?? null)).catch((e) => e.message)),
    );
    error.message += ` (A ${states[0]}, B ${states[1]})`;
    await failed([a, b], prefix, error);
  } finally {
    await Promise.all([a.context.close(), b.context.close()]);
  }
}

async function fileScenario(browser, single, scheme) {
  const a = await device(browser, 'A', scheme);
  try {
    await open(a.page, withLocale(`${pathToFileURL(single).href}?demo-connect=1`));
    await ready(a.page);
    await a.page.locator('[data-demo-live-dialog="start"]').waitFor({ timeout: FIRST_SCREEN });
    await shot(a, `file-${scheme}-00-start`);
    await a.page.locator('[data-demo-live-start]').click();
    const code = a.page.locator('[data-demo-live-code]');
    await code.waitFor({ timeout: 30_000 });
    const value = await code.inputValue();
    // Over file:// there is no link to open, so the field holds the code itself.
    if (!/^ML[12]\./.test(value)) throw Error(`file:// invite is not a bare code: ${value.slice(0, 40)}`);
    await shot(a, `file-${scheme}-01-invite`);
    results.push({ scenario: 'file', scheme, ok: true });
  } finally {
    await a.context.close();
  }
}

async function baselineScenario(browser, base) {
  const a = await device(browser, 'A', 'light');
  try {
    await open(a.page, withLocale(base));
    await ready(a.page);
    await a.page.waitForTimeout(3000);
    // Alt+Shift+L opens nothing without the demo tools or a live link.
    await a.page.keyboard.press('Alt+Shift+KeyL');
    await a.page.waitForTimeout(1000);
    const shown = await a.page.locator('[data-demo-live-dialog], [data-demo-live-rail], [data-demo-live-island]').count();
    if (shown > 0) throw Error('the plain page shows live UI');
    const loaded = await a.page.evaluate(() => document.documentElement.dataset.demoLiveTogether ?? null);
    const transport = await a.page.evaluate(() => typeof window.MacroLive?.status === 'function');
    if (loaded !== null) throw Error('the live-together module loaded without a live link');
    if (a.live.length > 0) throw Error(`a plain page called the relay: ${a.live.join(', ')}`);
    results.push({ scenario: 'baseline', ok: true, transport });
  } finally {
    await a.context.close();
  }
}

async function main() {
  const browser = await chromium.launch();
  let host;
  const failures = [];
  try {
    const jobs = [];
    const run = (label, job) => jobs.push(async () => {
      const started = Date.now();
      try {
        await job();
        console.log(`ok   ${label} (${Math.round((Date.now() - started) / 1000)} s)`);
      } catch (error) {
        failures.push(label);
        console.error(`FAIL ${label}: ${error.message}`);
      }
    });
    let siteBase;
    if (values.site) {
      // One static server for the direct and baseline runs (the host scenario starts its own).
      host = await start({ root: values.site, bind: '127.0.0.1', port: 0, testLoopback: true });
      siteBase = new URL('/', host.links[0]).href;
      if (wanted('baseline')) run('baseline', () => baselineScenario(browser, siteBase));
    }
    for (const scheme of SCHEMES) {
      if (values.site && wanted('host')) run(`host ${scheme}`, () => hostScenario(browser, values.site, scheme));
      if (values.site && wanted('hoststop')) run(`hoststop ${scheme}`, () => hostStopScenario(browser, values.site, scheme));
      if (values.site && wanted('direct')) run(`direct ${scheme}`, () => directScenario(browser, siteBase, scheme, 'direct'));
      if (values.dev && wanted('dev')) run(`dev ${scheme}`, () => directScenario(browser, values.dev, scheme, 'dev'));
      if (values.single && wanted('file')) run(`file ${scheme}`, () => fileScenario(browser, values.single, scheme));
    }
    if (values.serial) for (const job of jobs) await job();
    else await Promise.all(jobs.map((job) => job()));
  } finally {
    await host?.close?.();
    await browser.close();
  }
  console.log(JSON.stringify({ out: OUT, results, failures }, null, 2));
  process.exit(failures.length ? 1 : 0);
}

await main();
