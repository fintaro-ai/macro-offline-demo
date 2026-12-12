const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
if (!process.argv[2])
  throw Error('Usage: node finance-smoke.cjs Fintaro-Offline.html [mobile]');
const file = pathToFileURL(process.argv[2]).href;
const mobile = process.argv[3] === 'mobile';
const label = mobile ? 'Mobile' : 'Desktop';
const results = { steps: [], errors: [], external: [], warnings: [] };
function pass(step) {
  results.steps.push(step);
  console.log('PASS', step);
}
(async () => {
  const browser = await chromium.launch({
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
    timezoneId: 'Europe/Vienna',
    offline: file.startsWith('file:'),
  });
  const p = await context.newPage();
  p.setDefaultTimeout(11000);
  p.on('pageerror', (e) => {
    results.errors.push(e.message);
    console.log('ERR', e.stack.slice(0, 320));
  });
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) results.warnings.push(m.text());
  });
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) results.external.push(new URL(r.url()).hostname);
  });
  const root = p.locator('[data-finance]').first();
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
  const layout = async () => {
    const v = await root.evaluate((x) => [
      x.scrollWidth,
      x.clientWidth,
      document.documentElement.scrollWidth,
      innerWidth,
    ]);
    console.log('widths', v);
    assert(v[0] <= v[1] + 1 && v[2] <= v[3] + 1);
  };
  try {
    await p.goto(file, { waitUntil: 'domcontentloaded', timeout: 85000 });
    const draft = p
      .locator('[contenteditable=true]')
      .filter({ hasText: 'BK-4471' })
      .first();
    const mail = p
      .getByText('auf der Rechnung stehen 45 Lizenzen', { exact: false })
      .filter({ visible: true })
      .first();
    await mail.waitFor({ timeout: 30000 });
    const fimura = process.env.MACRO_FINANCE_DEMO === 'fimura';
    const brand = fimura ? 'fimura' : 'fintaro-workspace';
    await p.locator(`html[data-brand-kit="${brand}"]`).waitFor();
    const draftNote = 'Bitte bis Freitag prüfen.';
    if (fimura) assert.match(await p.title(), /FIMURA/);
    if (mobile) {
      const preview = p.getByRole('button', { name: /PO-4410.*BK-4471/ }).first();
      await preview.waitFor();
      assert.equal(await draft.isVisible(), false);
      assert(
        await mail.evaluate((el) => {
          const { top, bottom } = el.getBoundingClientRect();
          return top >= 0 && bottom <= innerHeight;
        })
      );
      await p.screenshot({ path: label + '-Mail.png' });
      pass('Kundenmail und Vorschau vor dem Öffnen des Editors sichtbar');
      await preview.tap();
      await draft.waitFor();
      await p.getByRole('button', { name: 'Go Back' }).first().tap();
      await p.getByText('Save Draft', { exact: true }).tap();
      await preview.waitFor();
      await p.getByRole('button', { name: 'Finanzen', exact: true }).first().tap();
    } else {
      await draft.waitFor();
      if (fimura) {
        await draft.press('Control+End');
        await p.keyboard.press('Enter');
        await p.keyboard.insertText(draftNote);
        await draft.filter({ hasText: draftNote }).waitFor();
      }
      await p.locator('[data-sidebar-next-item=finance]').first().click();
    }
    pass('Vom Rechnungsentwurf zu Finanzen');
    await root.waitFor({ timeout: 30000 });
    await check('Finanzübersicht');
    await p.waitForTimeout(1000);
    console.log('title', await p.title());
    await layout();
    await p.screenshot({ path: label + '.png' });
    pass('Kaltstart und Layout');
    await click('Geschäftsführung');
    await click('Anpassen');
    await click('Ausblenden');
    await click('Fertig');
    await click('Buchhaltung');
    pass('Rollen und Dashboard');
    await click('Finanzen fragen');
    await click('Offene Forderungen');
    await click('Posten anzeigen →');
    assert.equal(await root.locator('[data-entry]').count(), 4);
    await row('B-1024');
    await check('2026-1187');
    assert.match((await root.innerText()).replaceAll('\u00a0', ' '), /51\.192,00 €/);
    const thread = (await find('Kundenmail öffnen').getAttribute('href')).split('/').at(-1);
    assert.equal(thread, '3e3e812f-8166-505a-9041-fb3b167c73ff');
    await check('Lizenzen abgleichen');
    await check('In Prüfung');
    await check('PO-4410');
    if (mobile) {
      const area = await root.boundingBox();
      const dock = await p
        .getByRole('button', { name: 'Finanzen', exact: true })
        .first()
        .boundingBox();
      assert(area && dock && area.y + area.height <= dock.y);
    }
    const order = await find('Bestellung BK-4471').boundingBox();
    assert(order && order.y > 0 && order.y + order.height < p.viewportSize().height);
    await layout();
    for (const [label, href] of [
      ['Rahmenvertrag', '#/pdf/0ca873a9-9ea1-5e5e-9cf1-ebe3c721ae5a'],
      ['Bestellung BK-4471', '#/pdf/3c3fb92a-06f8-5fea-9880-f3bb4a7a8fe3'],
      ['Aufgabe öffnen', '#/tasks/f73a1c74-ee6d-59f3-89fc-221a50956417'],
      ['Theresa Aigner', '#/companies/contact/0854c91a-778c-56c6-a3be-f0b406c8fc36'],
      ['Firmenakte', '#/companies/company/9dfdb8b5-1eb1-566b-ae52-7e888f62fafc'],
    ])
      assert.equal(await find(label).getAttribute('href'), href);
    await p.screenshot({ path: label + '-Invoice.png' });
    pass('Direktziele der Forderung und Darstellung');
    const readReminder = () =>
      p.evaluate(async (id) => {
        const result = await fetch('https://demo.invalid/dss/reminders/email/' + id);
        if (!result.ok) throw Error('Reminder read failed: ' + result.status);
        return (await result.json()).followup;
      }, thread);
    assert.equal(await readReminder(), null);
    await click('Morgen um 9 Uhr erinnern');
    await check('Erinnerung entfernen');
    const reminder = await readReminder();
    assert.equal(reminder?.threadId, thread);
    assert.equal(reminder?.state, 'pending');
    const nine = new Date();
    nine.setDate(nine.getDate() + 1);
    nine.setHours(9, 0, 0, 0);
    assert.equal(reminder.remindAt, nine.toISOString());
    await click('Erinnerung entfernen');
    await check('Morgen um 9 Uhr erinnern');
    assert.equal(await readReminder(), null);
    pass('Macro-Wiedervorlage setzen, im Postfach nachlesen und zurücknehmen');
    for (const [link, target] of [
      ['Aufgabe öffnen', 'auf der Rechnung ergänzen.'],
      ['Theresa Aigner', 'theresa.aigner@brauerei-kaltenbach.example'],
    ]) {
      await click(link);
      await p
        .getByText(target, { exact: false })
        .filter({ visible: true })
        .first()
        .waitFor();
      assert(!(await p.locator('body').innerText()).includes('[[doc:'));
      await p.goBack({ waitUntil: 'commit' });
      await check('Lizenzen abgleichen');
    }
    pass('Aufgabe und Kontakt öffnen und jeweils zur Rechnung zurückkehren');
    await click('← Zurück');
    pass('Vier Forderungen inklusive der offenen Rechnung von Kaltenbach');
    await click('Übersicht');
    await row('B-1041');
    assert.equal(
      await find('Originalbeleg öffnen').getAttribute('href'),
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
    await check('Gespeicherte Aufgabe öffnen');
    const href = await find('Gespeicherte Aufgabe öffnen').getAttribute('href');
    console.log(href);
    pass('Aufgabenentwurf verwerfen und speichern');
    await p.waitForTimeout(700);
    await p.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.locator(`html[data-brand-kit="${brand}"]`).waitFor({ timeout: 30000 });
    await root.waitFor({ timeout: 25000 });
    await check('3 Vorgänge');
    await row('B-1047');
    assert.equal(await find('Gespeicherte Aufgabe öffnen').getAttribute('href'), href);
    pass('Persistenz über Reload');
    await click('← Zurück');
    await click('Buchungen');
    await p.getByLabel('Buchungen suchen').first().fill('Moser');
    assert.equal(await root.locator('[data-entry]').count(), 1);
    await layout();
    const downloadButton = async (s) => {
      const [dl] = await Promise.all([p.waitForEvent('download'), click(s)]);
      return fs.readFileSync(await dl.path(), 'utf8');
    };
    const csv = await downloadButton('CSV exportieren');
    assert(csv.includes('Moser'));
    pass('Buchungen suchen und CSV exportieren');
    await click('Quellen');
    await click('Pausieren');
    await click('Aktivieren');
    const tpl = await downloadButton('Vorlage laden');
    const upload = async (data) =>
      root.locator('input[type=file]').setInputFiles({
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
    await p.getByLabel('Werkzeuge suchen').first().fill('Moser');
    assert((await root.locator('a').count()) > 0);
    pass('Werkzeugverzeichnis und Suche');
    await click('Aktivität');
    await check('Buchung freigegeben');
    await click('Einrichtung');
    await click('Finanzdaten zurücksetzen');
    await click('Zurücksetzen bestätigen');
    await check('4 Vorgänge');
    pass('Protokoll und Rücksetzung');
    await row('B-1047');
    await click('Beleg anfordern');
    await click('Aufgabe speichern');
    await click('Gespeicherte Aufgabe öffnen');
    await p.waitForTimeout(1700);
    await p
      .getByText(/Beleg anfordern.*Druckerei Prater OG/)
      .first()
      .waitFor({ timeout: 10000 });
    pass('Echter Macro-Task geöffnet');
    await p.screenshot({ path: label + '-Task.png' });
    if (mobile) {
      const dock = p.getByRole('button', { name: 'Finanzen', exact: true }).first();
      if (await dock.isVisible()) {
        await dock.tap();
        await check('Finanzübersicht');
        pass('Finanzen im mobilen Dock');
      }
    }
    if (!mobile) {
      await p.locator('[data-sidebar-next-item=home]').first().click();
      await p.waitForTimeout(600);
      await p.locator('[data-sidebar-next-item=finance]').first().click();
      await check('Finanzübersicht');
      pass('Start und Sidebar zurück zu Finanzen');
      await row('B-1041');
      await click('Originalbeleg öffnen');
      await p.locator('[data-page-number] canvas, .textLayer').first().waitFor({
        state: 'visible',
        timeout: 25000,
      });
      assert.match(await p.title(), /Rechnung RZ Süd/);
      pass('PDF der Buchung lokal geladen');
    }
    if (fimura && !mobile) {
      // Both brands use the same synthetic user, thread and browser profile.
      for (const kit of ['fintaro-workspace', 'fimura']) {
        const url = new URL(file);
        url.search = `?demo-preset=minimal&demo-tools&demo-shell&demo-brand=${kit}`;
        url.hash = `/mail/${thread}`;
        await p.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 85000 });
        await p.locator(`html[data-brand-kit="${kit}"]`).waitFor({ timeout: 30000 });
        await draft.waitFor({ timeout: 30000 });
        assert.equal((await draft.innerText()).includes(draftNote), kit === 'fimura');
        if (kit === 'fintaro-workspace') {
          // A direct link alone cannot prove the theme is in the picker.
          await p.locator('[data-demo-shell-trigger] button').press('Enter');
          await p.locator('[data-demo-panel-brand]').click();
          await p.getByRole('option', { name: 'FIMURA', exact: true }).click();
          await p.locator('html[data-brand-kit="fimura"]').waitFor();
          assert.equal(new URL(p.url()).hash, url.hash);
          pass('FIMURA direkt im Markenmenü aktivieren');
        }
      }
      pass('Eigener Mailentwurf nach Wechsel zu Fintaro und zurück');
    }
    assert.deepEqual(results.errors, []);
    assert.deepEqual(results.external, []);
    pass('Keine unbehandelten Fehler oder externen Requests');
  } catch (e) {
    console.log('FAIL', e.message.slice(0, 600), p.url());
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
    await p.screenshot({ path: label + '-error.png', timeout: 2500 }).catch(() => {});
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(label + '.json', JSON.stringify(results, null, 2));
    await browser.close();
  }
})();
