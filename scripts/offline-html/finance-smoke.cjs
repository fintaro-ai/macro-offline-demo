const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
if (!process.argv[2])
  throw Error('Usage: node finance-smoke.cjs FILE_OR_HTTPS_SITE [mobile]');
const hosted = /^https:\/\//.test(process.argv[2]);
const site = hosted ? new URL(process.argv[2]) : pathToFileURL(process.argv[2]);
if (site.username || site.password || site.search)
  throw Error('Use a clean site URL without credentials or query parameters.');
const file = site.href;
const cdp = process.env.BCLI_CDP_URL;
if (hosted && !cdp) throw Error('Hosted E2E requires a remote bcli session.');
if (cdp && (!hosted || !cdp.startsWith('https://')))
  throw Error('Remote E2E needs an HTTPS site and an HTTPS discovery endpoint.');
const mobile = process.argv[3] === 'mobile';
const label = mobile ? 'Mobile' : 'Desktop';
const results = { steps: [], errors: [], external: [], warnings: [] };
function pass(step) {
  results.steps.push(step);
  console.log('PASS', step);
}
(async () => {
  const browser = cdp ? await chromium.connectOverCDP(cdp, {timeout: 30000})
    .catch(() => { throw Error('Remote browser connection failed. Check session status.'); })
    : await chromium.launch({
    executablePath: process.env.CHROME,
    args:
      process.env.LOW_MEMORY === '1'
        ? [
            '--no-zygote',
            '--single-process',
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--disable-webgl',
            '--disable-software-rasterizer',
            '--renderer-process-limit=1',
            '--js-flags=--max-old-space-size=440',
            '--disk-cache-size=1048576',
            '--disable-background-networking',
          ]
        : [],
  });
  results.browser = browser.version();
  results.runner = cdp ? 'bcli' : 'offline';
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...(mobile
      ? {
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
          deviceScaleFactor: 1,
          userAgent:
            'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36',
        }
      : {}),
    locale: 'de-AT',
    offline: file.startsWith('file:'),
  });
  const authorization = process.env.FINANCE_SITE_TOKEN;
  if (hosted && authorization) {
    if (site.origin !== process.env.FINANCE_SITE_ORIGIN)
      throw Error('The review token is restricted to the private Fintaro site.');
    await context.route(site.origin + '/**', async (route) => {
      const request = route.request();
      if (new URL(request.url()).origin !== site.origin) return route.abort();
      // Scope the header to this one first-party request. Never pass it to redirects.
      const response = await route.fetch({
        headers: { ...request.headers(), 'OAI-Sites-Authorization': 'Bearer ' + authorization },
        maxRedirects: 0,
      });
      await route.fulfill({ response });
    });
  }
  const p = await context.newPage();
  const shot = async (path) => {
    if (!cdp) return p.screenshot({path});
    const protocol = await context.newCDPSession(p);
    try {
      const {data} = await protocol.send('Page.captureScreenshot', {format:'png'});
      fs.writeFileSync(path,Buffer.from(data,'base64'));
    } finally { await protocol.detach(); }
  };
  p.setDefaultTimeout(11000);
  p.on('pageerror', (e) => {
    results.errors.push(e.message);
    console.log('ERR', e.stack.slice(0, 320));
  });
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type()) && results.warnings.length < 14)
      results.warnings.push(m.text().slice(0, 150));
  });
  p.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== site.origin)
      results.external.push(new URL(r.url()).hostname);
  });
  // The header and navigation are siblings of the scrollable finance content.
  const root = p.locator('.ff-root:visible').first();
  const shell = root.locator('.ff-shell[data-surface]');
  const scroll = root.locator('[data-finance-scroll]');
  const laptop = { width: 1280, height: 800 };
  const resize = async (size) => {
    await p.setViewportSize(size);
    // Let Macro update its sidebar and container queries before reading geometry.
    await root.evaluate(() => new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => done(true)))
    ));
  };
  const find = (t) => root.getByText(t, { exact: true }).first();
  const check = async (t) => find(t).waitFor({ state: 'visible' });
  const click = async (t) => {
    const el = find(t);
    if (mobile) {
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await el.tap();
    } else await el.click();
  };
  const row = (id) =>
    root
      .locator('[data-entry="' + id + '"]')
      .first()
      .click();
  const proof = root.locator('.ff-proof[data-ready="true"] canvas');
  const checkPreview = async () => {
    await proof.waitFor({ state: 'visible', timeout: 25000 });
    assert((await proof.evaluate((canvas) => canvas.width)) >= 1199);
  };
  const layout = async () => {
    const v = await root.evaluate((x) => {
      const scroller = x.querySelector('[data-finance-scroll]');
      return [
        x.scrollWidth,
        x.clientWidth,
        document.documentElement.scrollWidth,
        innerWidth,
        scroller?.scrollWidth ?? 0,
        scroller?.clientWidth ?? 0,
      ];
    });
    console.log('widths', v);
    assert(v[0] <= v[1] + 1 && v[2] <= v[3] + 1 && v[4] <= v[5] + 1);
  };
  const nativeOverview = async () => {
    await shell.locator('.ff-head').waitFor({ state: 'visible' });
    await scroll.waitFor({ state: 'visible' });
    await scroll.locator('.ff-kpis[data-slot="card"]').waitFor({ state: 'visible' });
    const rows = scroll.locator('[data-entry] [data-slot="item"]');
    await rows.nth(3).waitFor({ state: 'visible' });
    const entries = await rows.evaluateAll((items) =>
      items.map((item) => item.closest('[data-entry]').dataset.entry)
    );
    assert(new Set(entries).size >= 4, 'Mindestens vier Buchungen müssen Macro Item verwenden');
    await layout();
  };
  const nativeRail = async (rail) => {
    await rail.waitFor({ state: 'visible' });
    await root.locator('.ff-native-keys').first().waitFor({ state: 'visible' });
    const buttons = rail.locator('button[data-review][data-button][data-slot="button"]');
    await buttons.first().waitFor({ state: 'visible' });
    assert.equal(await buttons.count(), await rail.locator('[data-review]').count());
    await check('Beleg zuordnen');
    const railBox = await rail.boundingBox();
    const actionBox = await find('Beleg zuordnen').boundingBox();
    assert(railBox && actionBox && railBox.x + railBox.width <= actionBox.x);
    await layout();
  };
  try {
    await p.goto(file, { waitUntil: 'domcontentloaded', timeout: 85000 });
    await root.waitFor({ timeout: 30000 });
    await check('Finanzübersicht');
    await p.waitForTimeout(1000);
    console.log('title', await p.title());
    await nativeOverview();
    await shot(label + '.png');
    pass('Kaltstart und Layout');
    pass('Macro Panel, Scroll, Card und Item in der Übersicht');
    if (!mobile) {
      const desktop = p.viewportSize();
      await resize(laptop);
      await nativeOverview();
      await shot('MacBook-1280.png');
      await resize(desktop);
      pass('Native Übersicht bei 1280 × 800');
    }
    await click('Geschäftsführung');
    await click('Anpassen');
    await click('Ausblenden');
    await click('Fertig');
    await click('Buchhaltung');
    pass('Rollen und Dashboard');
    await click('Finanzen fragen');
    await click('Offene Forderungen');
    await click('Posten anzeigen →');
    assert.equal(await root.locator('[data-entry]').count(), 3);
    pass('Lokale Frage mit drei Forderungen');
    await click('Übersicht');
    if (!mobile) {
      await root.locator('[data-entry="B-1048"]').first().focus();
      await p.keyboard.press('ArrowDown');
      assert.equal(await p.evaluate(() => document.activeElement?.dataset.entry), 'B-1047');
      await p.keyboard.press('Enter');
      await check('Beleg anfordern');
      await find('Beleg anfordern').focus();
      await p.keyboard.press('Escape');
      await check('Finanzübersicht');
      pass('Tastatur in der Prüfliste');

      await click('Prüfung starten');
      await root.locator('.ff-review').waitFor({ state: 'visible' });
      assert((await root.evaluate((el) => el.clientWidth)) >= 900);
      const rail = root.locator('.ff-rail');
      await nativeRail(rail);
      const desktop = p.viewportSize();
      await resize(laptop);
      if ((await root.evaluate((el) => el.clientWidth)) >= 900) {
        await nativeRail(rail);
      } else {
        await rail.waitFor({ state: 'hidden' });
        await check('Beleg zuordnen');
        await layout();
      }
      await shot('MacBook-Review-1280.png');
      await resize(desktop);
      await nativeRail(rail);
      pass('Macro-Schaltflächen und Tastaturhinweise bei 1280 und 1440 px');
      const current = (id) => rail.locator(`[data-review="${id}"][aria-current="true"]`);
      await current('B-1048').click();
      await current('B-1048').press('j');
      await current('B-1047').waitFor({ state: 'visible' });
      await click('Beleg anfordern');
      const draft = root.getByLabel('Aufgabenentwurf', { exact: true });
      await draft.fill('');
      await draft.waitFor({ state: 'visible' });
      assert.equal(await draft.inputValue(), '');
      assert(await root.getByRole('button', { name: 'Aufgabe speichern' }).isDisabled());
      await draft.press('j');
      await draft.press('k');
      assert.equal(await draft.inputValue(), 'jk');
      assert(await current('B-1047').isVisible());
      pass('Leerer Entwurf bleibt offen und J/K im Eingabefeld schreiben Text');
      const text = 'Bitte den fehlenden Beleg für B-1047 nachreichen.';
      await draft.fill(text);
      await rail.locator('[data-review="B-1041"]').click();
      await current('B-1041').press('k');
      await current('B-1047').waitFor({ state: 'visible' });
      assert.equal(await draft.inputValue(), text);
      await click('← Zurück');
      await click('Buchungen');
      await click('Entwürfe');
      assert.equal(await root.locator('[data-entry]').count(), 1);
      await row('B-1047');
      assert.equal(await draft.inputValue(), text);
      await click('Verwerfen');
      await click('← Zurück');
      assert.equal(await root.locator('[data-entry]').count(), 0);
      await click('Übersicht');
      await row('B-1047');
      await check('Beleg anfordern');
      pass('Prüfliste links und Entwurf beim Wechsel mit J/K');
      await click('Nächster Prüffall →');
      await current('B-1041').press('Escape');
      await check('Finanzübersicht');
      pass('Nächster Prüffall in Reihenfolge und Escape zurück zur Übersicht');
    }
    await row('B-1041');
    await check('Umsatzsteuervoranmeldung');
    if (!mobile) {
      const current = root.locator('[data-review="B-1041"]');
      await current.press('Space');
      await checkPreview();
      const wide = p.viewportSize();
      const rail = root.locator('.ff-rail');
      await resize({ width: 880, height: 800 });
      await rail.waitFor({ state: 'hidden' });
      assert((await root.evaluate((el) => el.clientWidth)) < 900);
      await checkPreview();
      await layout();
      await resize(wide);
      await rail.waitFor({ state: 'visible' });
      assert((await root.evaluate((el) => el.clientWidth)) >= 900);
      assert.equal(await current.getAttribute('aria-current'), 'true');
      await checkPreview();
      await layout();
      pass('PDF und Auswahl bleiben beim Wechsel über die 900-px-Grenze erhalten');
      await proof.click();
      assert.equal(await proof.getAttribute('aria-pressed'), 'true');
      await proof.press('Escape');
      await proof.waitFor({state: 'detached'});
      await click('Fokus');
      assert(!(await root.locator('.ff-rail').isVisible()));
      await click('Liste zeigen');
      await root.locator('.ff-rail').waitFor({state:'visible'});
      pass('PDF-Vorschau, Vergrößerung und Fokusmodus');
    }
    assert.equal(
      await find('Originalbeleg öffnen ↗︎').getAttribute('href'),
      '#/pdf/a1069634-a7ac-53a2-8410-c8e66daa97df'
    );
    await click('← Zurück');
    pass('Direktlink zum Originalbeleg');
    await row('B-1048');
    await check('Beleg zuordnen');
    await click('Beleg zuordnen');
    await click('Freigeben');
    await check('Buchung freigegeben');
    await click('Rückgängig');
    await click('Freigeben');
    await click('← Zurück');
    await check('3 Vorgänge');
    pass('Beleg, Freigabe und Rückgängig');
    await row('B-1047');
    await click('Beleg anfordern');
    await click('Verwerfen');
    await check('Beleg anfordern');
    await click('Beleg anfordern');
    await click('Aufgabe speichern');
    await check('Gespeicherte Aufgabe öffnen ↗︎');
    const href = await find('Gespeicherte Aufgabe öffnen ↗︎').getAttribute('href');
    console.log(href);
    pass('Aufgabenentwurf verwerfen und speichern');
    await p.waitForTimeout(700);
    await p.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    await root.waitFor({ timeout: 25000 });
    await check('3 Vorgänge');
    await row('B-1047');
    assert.equal(await find('Gespeicherte Aufgabe öffnen ↗︎').getAttribute('href'), href);
    pass('Persistenz über Reload');
    await click('← Zurück');
    await click('Buchungen');
    await click('Mit Aufgabe');
    assert.deepEqual(
      await root.locator('[data-entry]').evaluateAll((buttons) =>
        buttons.map((button) => button.dataset.entry)
      ),
      ['B-1047']
    );
    pass('Filter mit genau einer verknüpften Aufgabe');
    await click('Alle');
    if (!mobile) {
      await row('B-1027');
      await click('Vorschau');
      await checkPreview();
      const original = find('Originalbeleg öffnen ↗︎');
      assert.equal(await original.getAttribute('href'), '#/pdf/3d680413-4509-5177-b4d4-59521f84267e');
      await root.locator('[data-review="B-1024"]').click();
      await root.locator('.ff-proof').waitFor({ state: 'detached' });
      assert.equal(await original.getAttribute('href'), '#/pdf/9cdc6409-fa47-5cd6-a5ad-eab9afa1278d');
      await click('Vorschau');
      await checkPreview();
      await click('← Zurück');
      pass('PDF-Wechsel von Moser zu Kaltenbach entfernt die vorherige Vorschau');
    }
    await root.getByLabel('Buchungen suchen').first().fill('Moser');
    assert.equal(await root.locator('[data-entry]').count(), 1);
    await layout();
    if (!mobile) {
      const field = root.getByLabel('Buchungen suchen', { exact: true });
      await field.press('ArrowDown');
      assert.equal(await p.evaluate(() => document.activeElement?.dataset.entry), 'B-1027');
      await p.keyboard.press('ArrowUp');
      assert(await field.evaluate((el) => el === document.activeElement));
      await field.press('Enter');
      await check('Vorschau');
      await click('← Zurück');
      assert.equal(await field.inputValue(), 'Moser');
      pass('Tastatur von der Suche zur Buchung und zurück mit aktivem Filter');
    }
    const downloadButton = async (s) => {
      const [dl] = await Promise.all([p.waitForEvent('download'), click(s)]);
      if (!cdp) return fs.readFileSync(await dl.path(), 'utf8');
      // CDP runs on a different host. Read the short-lived export in its own tab.
      assert.match(dl.url(), /^blob:/);
      return p.evaluate(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw Error('CSV-Export konnte nicht gelesen werden');
        return response.text();
      }, dl.url());
    };
    const csv = await downloadButton('CSV exportieren');
    assert(csv.includes('Moser'));
    pass('Buchungen suchen und CSV exportieren');
    await click('Quellen');
    await click('Pausieren');
    await click('Aktivieren');
    const tpl = await downloadButton('Vorlage laden');
    const upload = async (data) =>
      root
        .locator('input[type=file]')
        .setInputFiles({
          name: 'Demo.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(data),
        });
    await upload(tpl);
    await click('Import bestätigen');
    await upload(tpl);
    await root.getByText(/1 doppelt/).waitFor();
    pass('Quellen und Import mit Dublettenprüfung');
    await click('Quartal');
    await click('Abschluss vorbereiten');
    await click('Abbrechen');
    await click('Abschluss vorbereiten');
    await click('Abschluss bestätigen');
    await check('Q4 geschlossen');
    await click('Quartal wieder öffnen');
    await click('Öffnen bestätigen');
    pass('Abschluss abbrechen, bestätigen und wieder öffnen');
    await click('Werkzeuge');
    await layout();
    const links = await root
      .locator('a')
      .evaluateAll((as) =>
        as.map((a) => [a.innerText.split('\n')[0], a.getAttribute('href')])
      );
    console.log('links', links.length);
    assert.equal(new Set(links.map(([, href]) => href)).size, 46);
    assert.equal(links.length, 46);
    assert(links.every(([, href]) => href.startsWith('#/')));
    await root.getByLabel('Werkzeuge suchen').first().fill('Moser');
    assert((await root.locator('a').count()) > 0);
    pass('Werkzeugverzeichnis und Suche');
    await click('Aktivität');
    await check('Buchung freigegeben');
    if (!mobile) {
      const activity = root.locator('[data-activity]').filter({hasText:'Buchung freigegeben'}).last();
      const from = await activity.getAttribute('data-activity');
      await activity.getByRole('button', {name:'Zum Vorgang →'}).click();
      await click('← Zurück');
      await p.waitForFunction((at) =>
        document.activeElement?.closest('[data-activity]')?.dataset.activity === at, from);
      pass('Aktivitätsliste erhält den ursprünglichen Tastaturfokus');
    }
    await click('Einrichtung');
    await click('Finanzdaten zurücksetzen');
    await click('Zurücksetzen bestätigen');
    await check('4 Vorgänge');
    pass('Protokoll und Rücksetzung');
    await row('B-1047');
    await check('Gespeicherte Aufgabe öffnen ↗︎');
    assert.equal(await find('Gespeicherte Aufgabe öffnen ↗︎').getAttribute('href'), href);
    assert.equal(await find('Beleg anfordern').count(), 0);
    pass('Die vorhandene Macro-Aufgabe bleibt nach dem Zurücksetzen verknüpft');
    await click('Gespeicherte Aufgabe öffnen ↗︎');
    await p.waitForTimeout(1700);
    await p
      .getByText(/Beleg anfordern.*Druckerei Prater OG/)
      .first()
      .waitFor({ timeout: 10000 });
    pass('Echter Macro-Task geöffnet');
    await shot(label + '-Task.png');
    if (mobile) {
      const dock = p.getByRole('button', { name: 'Finanzen', exact: true }).first();
      await dock.tap();
      await check('Finanzübersicht');
      pass('Finanzen im mobilen Dock');
    }
    if (!mobile) {
      await p.locator('[data-sidebar-next-item=home]').first().click();
      await p.waitForTimeout(600);
      await p.locator('[data-sidebar-next-item=finance]').first().click();
      await check('Finanzübersicht');
      pass('Start und Sidebar zurück zu Finanzen');
    }
    await click('Weiterprüfen');
    await check('Gespeicherte Aufgabe öffnen ↗︎');
    await click('← Zurück');
    pass('Zum Vorgang nach der Macro-Aufgabe zurückkehren');
    if (!mobile) {
      await row('B-1041');
      await click('Originalbeleg öffnen ↗︎');
      await p.locator('[data-page-number] canvas, .textLayer').first().waitFor({
        state: 'visible',
        timeout: 25000,
      });
      assert.match(await p.title(), /Rechnung RZ Süd/);
      pass('PDF der Buchung lokal geladen');
    }
    assert.deepEqual(results.errors, []);
    assert.deepEqual(results.external, []);
    pass('Keine unbehandelten Fehler oder externen Requests');
  } catch (e) {
    console.log('FAIL', e.message.slice(0, 600), new URL(p.url()).origin);
    results.failed = e.message.slice(0, 430);
    console.log(
      (
        await root.innerText({ timeout: 500 }).catch(() =>
          p
            .locator('body')
            .innerText({ timeout: 500 })
            .catch(() => '')
        )
      ).slice(-1200)
    );
    if (!cdp) await p.screenshot({ path: label + '-error.png', timeout: 2500 }).catch(() => {});
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(label + '.json', JSON.stringify(results, null, 2));
    await context.close().catch(() => {});
    await browser.close();
  }
})();
