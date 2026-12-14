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
  return { context, page, kind, live };
}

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

const toast = (page, pattern) =>
  page.getByText(pattern).first().waitFor({ state: 'visible', timeout: 30_000 });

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

  // A shares its pointer; B sees it with A's name, and it fades.
  await openRail(a);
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
    await a.page.goto(withLocale(host.links[0]));
    await ready(a.page);
    await a.page.locator('[data-demo-live-screen="host"]').waitFor({ timeout: 30_000 });
    await a.page.locator('[data-demo-live-qr]').waitFor();
    await shot(a, `${prefix}-05-host-invite`);
    // B opens the guest link (as the QR code would) while A waits.
    await b.page.goto(withLocale(host.links[1]));
    await ready(b.page);
    await session(a, b, prefix);
    results.push({ scenario: 'host', scheme, ok: true, liveRequests: a.live.length + b.live.length });
  } catch (error) {
    await failed([a, b], `host-${scheme}`, error);
  } finally {
    await Promise.all([a.context.close(), b.context.close()]);
    await host.close?.();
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
      a.page.goto(withLocale(url.href)).then(() => ready(a.page)),
      b.page.goto(withLocale(base)).then(() => ready(b.page)),
    ]);
    await a.page.locator('[data-demo-live-dialog="start"]').waitFor({ timeout: 30_000 });
    await shot(a, `${prefix}-00-start`);
    await a.page.locator('[data-demo-live-start]').click();
    const code = a.page.locator('[data-demo-live-code]');
    await code.waitFor({ timeout: 30_000 });
    const link = await code.inputValue();
    await shot(a, `${prefix}-01-invite`);
    if (!link.includes('#offer=ML2.')) throw Error(`invite is not a compact link: ${link.slice(0, 60)}`);

    // B "scans": the link opens the scan screen and connects only on Join.
    await b.page.goto(link.replace(/\?/, `?demo-fast&demo-locale=${values.locale}&`));
    await ready(b.page);
    await b.page.locator('[data-demo-live-screen="scan"]').waitFor({ timeout: 30_000 });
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
    results.push({ scenario: name, scheme, ok: true, liveRequests: a.live.length + b.live.length });
  } catch (error) {
    await failed([a, b], `${name}-${scheme}`, error);
  } finally {
    await Promise.all([a.context.close(), b.context.close()]);
  }
}

async function fileScenario(browser, single, scheme) {
  const a = await device(browser, 'A', scheme);
  try {
    await a.page.goto(withLocale(`${pathToFileURL(single).href}?demo-connect=1`));
    await ready(a.page);
    await a.page.locator('[data-demo-live-dialog="start"]').waitFor({ timeout: 30_000 });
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
    await a.page.goto(withLocale(base));
    await ready(a.page);
    await a.page.waitForTimeout(3000);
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
