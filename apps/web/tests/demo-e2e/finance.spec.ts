/**
 * Run from apps/web with the packed Macro-Offline.html (file URL).
 * No real mailbox, bank, browser profile or approval service is used.
 */
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const base = new URL(process.argv[2]);
assert.equal(base.protocol, 'file:', 'Expected the offline HTML file');
base.searchParams.set('demo-tools', '1');
base.searchParams.set('demo-brand', 'fintaro-workspace');
base.searchParams.set('demo-locale', 'de');
base.hash = '/finance';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const touch = viewport.width < 600;
    const context = await browser.newContext({
      viewport,
      offline: true,
      isMobile: touch,
      hasTouch: touch,
      locale: 'de-AT',
      timezoneId: 'Europe/Vienna',
    });
    const errors: string[] = [];
    context.on('request', (req) => {
      if (/^https?:/.test(req.url())) errors.push(new URL(req.url()).origin);
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('websocket', (socket) => errors.push(new URL(socket.url()).origin));
    await page.goto(base.href);
    const pane = page.locator('[data-finance]');
    const button = (name: string) =>
      pane.getByRole('button', { name, exact: true });
    const saveAndReload = async () => {
      await page.locator('[data-finance][aria-busy=false]').waitFor();
      await page.reload();
      await pane.waitFor();
    };
    const close = () => button('Schließen').click();
    await pane.locator('.fn-ring').waitFor();
    assert.equal(await pane.locator('.fn-ring b').innerText(), '76%');
    assert(await pane.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await pane.locator('[data-filter=multiple]').click();
    await pane.locator('[data-row=AB-4-119]').click();
    await pane.locator('.fn-choice').last().click();
    assert(await button('Zuordnung bestätigen').isDisabled());
    await pane.locator('.fn-choice').first().click();
    await button('Zuordnung bestätigen').click();
    await button('Zuordnung lösen').waitFor();
    await saveAndReload();
    await button('Zuordnung lösen').click();
    await close();
    await saveAndReload();
    await pane.locator('[data-row=AB-4-119]').click();
    assert.equal(await pane.locator('.fn-choice').count(), 2);
    await pane.locator('.fn-choice').first().click();
    await button('Zuordnung bestätigen').click();
    await button('Zuordnung lösen').waitFor();
    await close();
    await pane.locator('[data-view=overview]').click();
    assert.equal(await pane.locator('.fn-ring b').innerText(), '82%');
    await pane.locator('[data-row=AB-4-120]').click();
    await button('Aufgabe vorbereiten').click();
    await button('Abbrechen').click();
    await button('Aufgabe vorbereiten').click();
    await button('Aufgabe erstellen').click();
    await button('Aufgabe öffnen').waitFor();
    await pane.locator('dialog .fn-link').click();
    await button('Ablehnen').click();
    await pane.locator('.fn-warning').waitFor();
    await saveAndReload();
    await pane.locator('.fn-warning').waitFor();
    assert.equal(await button('Jetzt abrufen').count(), 0);
    await button('Freigabe erneut anfragen').click();
    await button('Zugriff erlauben').click();
    await button('Jetzt abrufen').click();
    await pane.locator('[data-row=AB-4-120]').click();
    await pane.locator('.fn-choice').click();
    await button('Zuordnung bestätigen').click();
    await button('Zuordnung lösen').waitFor();
    await close();
    await pane.locator('[data-view=bookings]').click();
    await pane.getByRole('searchbox').fill('Nordlicht');
    const pending = page.waitForEvent('download');
    await button('CSV').click();
    const csv = await readFile(await (await pending).path(), 'utf8');
    assert(csv.includes('Nordlicht') && !csv.includes('Formwerk'));
    await pane.locator('[data-view=quarter]').click();
    await pane.getByText(/Beleg prüfen · Formwerk/).waitFor();
    assert.deepEqual(errors, []);
    console.log('Finance flow passed', viewport);
    await context.close();
  }
} finally {
  await browser.close();
}
