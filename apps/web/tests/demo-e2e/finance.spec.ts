/**
 * Run from apps/web with the packed Macro-Offline.html (file URL).
 * No real mailbox, bank, browser profile or approval service is used.
 */
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const base = new URL(process.argv[2]);
assert.equal(base.protocol, 'file:', 'Expected the offline HTML file');
base.searchParams.set('demo-tools', 'off');
base.searchParams.set('demo-locale', 'de');
base.hash = '/finance';

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args:
      process.env.LOW_MEMORY === '1'
        ? [
            '--no-zygote',
            '--single-process',
            '--js-flags=--max-old-space-size=440',
            '--renderer-process-limit=1',
            '--disable-webgl',
            '--disable-software-rasterizer',
            '--disable-dev-shm-usage',
            '--disable-gpu',
          ]
        : [],
  });
  try {
    const touch = viewport.width < 600;
    const mode = touch ? 'dark' : 'light';
    const start = new URL(base);
    start.searchParams.set('demo-brand', 'fintaro-finance');
    start.searchParams.set('demo-theme', mode);
    start.searchParams.set('workspace-shell', 'off');
    const context = await browser.newContext({
      viewport,
      offline: true,
      isMobile: touch,
      hasTouch: touch,
      ...(touch
        ? {
            userAgent:
              'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36',
          }
        : {}),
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
    page.setDefaultTimeout(45000);
    await page.goto(start.href, { waitUntil: 'domcontentloaded' });
    const theme = page.locator(
      `html[data-brand-kit="fintaro-finance"][data-theme-light="${!touch}"]`
    );
    const assertTheme = async () => {
      await theme.waitFor({ state: 'attached' });
      assert.equal(
        await theme.evaluate((el) =>
          getComputedStyle(el).getPropertyValue('--brand-primary').trim()
        ),
        touch ? '#99b9ff' : '#4360b4'
      );
    };
    const module = page.locator('[data-macro-finance]').first();
    const pane = module.locator('.finance-pane');
    const nav = (name: string) =>
      page.getByRole('button', { name, exact: true }).first();
    const button = (name: string) =>
      pane.getByRole('button', { name, exact: true });
    const saveAndReload = async () => {
      await page.locator('[data-finance][aria-busy=false]').waitFor();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await pane.waitFor();
      await assertTheme();
    };
    const close = () => button('Schließen').click();
    await pane.locator('.fn-ring').waitFor();
    await assertTheme();
    const paper = () =>
      module
        .locator('.finance-pane, .ff-root')
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    const ground = await paper();
    assert.equal(ground, touch ? 'rgb(10, 15, 30)' : 'rgb(244, 247, 252)');
    console.log('Macro running', viewport.width);
    await nav(touch ? 'Chat' : 'Aufgaben').click();
    await page.waitForURL(touch ? /#\/channels/ : /#\/tasks/);
    await nav('Finanzen').click();
    await module
      .getByRole('radio', { name: 'Konten & Planung', exact: true })
      .click();
    await module
      .locator('[data-finance-accounts]')
      .getByText('Finanzübersicht', { exact: true })
      .waitFor();
    assert.equal(await paper(), ground);
    await module
      .getByRole('radio', { name: 'Belegprüfung', exact: true })
      .click();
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
    console.log('State reloaded', viewport.width, page.url().split('#')[1]);
    await button('Zuordnung lösen').click();
    await close();
    await saveAndReload();
    console.log('State reloaded', viewport.width, page.url().split('#')[1]);
    await pane.locator('[data-row=AB-4-119]').click();
    assert.equal(await pane.locator('.fn-choice').count(), 2);
    await pane.locator('.fn-choice').first().click();
    await button('Zuordnung bestätigen').click();
    await button('Zuordnung lösen').waitFor();
    await close();
    await pane.getByRole('radio', { name: 'Übersicht', exact: true }).click();
    assert.equal(await pane.locator('.fn-ring b').innerText(), '82%');
    await pane.locator('[data-row=AB-4-120]').click();
    await button('Aufgabe vorbereiten').click();
    await button('Abbrechen').click();
    await button('Aufgabe vorbereiten').click();
    await button('Aufgabe erstellen').click();
    await button('Aufgabe öffnen').waitFor();
    await pane
      .locator('dialog')
      .getByRole('button', { name: 'Aufgabe öffnen', exact: true })
      .click();
    await page.waitForURL(/#\/tasks?\/[0-9a-f-]{36}/);
    await page
      .getByText('Beleg zur Buchung AB-4-120 im Finanzbereich prüfen.', {
        exact: true,
      })
      .first()
      .waitFor();
    await page.goBack();
    await page.waitForURL(/#\/finance(?:\?|$)/);
    await pane.waitFor();
    if (!(await pane.locator('dialog[open]').count())) {
      await pane.locator('[data-row=AB-4-120]').click();
    }
    await button('Aufgabe öffnen').waitFor();
    await pane.locator('dialog .fn-link').click();
    await button('Ablehnen').click();
    await pane.locator('.fn-warning').waitFor();
    await saveAndReload();
    console.log('State reloaded', viewport.width, page.url().split('#')[1]);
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
    await pane.getByRole('radio', { name: 'Buchungen', exact: true }).click();
    await pane.getByRole('searchbox').fill('Nordlicht');
    const pending = page.waitForEvent('download');
    await button('CSV').click();
    const csv = await readFile(await (await pending).path(), 'utf8');
    assert(csv.includes('Nordlicht') && !csv.includes('Formwerk'));
    await pane.getByRole('radio', { name: 'Quartal', exact: true }).click();
    await pane.getByText(/Beleg prüfen · Formwerk/).waitFor();
    console.log('Task and CSV verified', viewport.width);
    await module
      .getByRole('radio', { name: 'Konten & Planung', exact: true })
      .click();
    const accounts = module.locator('[data-finance-accounts]');
    await accounts.locator('[data-entry="B-1041"]').first().click();
    await accounts
      .getByRole('button', { name: 'Vorschau', exact: true })
      .click();
    const preview = accounts.locator('.ff-proof[data-ready="true"] canvas');
    await preview.waitFor();
    assert(await preview.evaluate((el: HTMLCanvasElement) => el.width > 0));
    await preview.click();
    assert.equal(await preview.getAttribute('aria-pressed'), 'true');
    await preview.press('Escape');
    await preview.waitFor({ state: 'detached' });
    await accounts
      .getByRole('link', { name: /Originalbeleg öffnen/ })
      .first()
      .click();
    await page.waitForURL(/\/pdf\/a1069634-a7ac-53a2-8410-c8e66daa97df/);
    await page.locator('[data-page-number] canvas:visible').first().waitFor();
    await page
      .locator('.textLayer')
      .filter({ hasText: '0847' })
      .first()
      .waitFor();
    console.log('Native invoice verified', viewport.width);
    await page.goBack();
    await accounts.getByRole('button', { name: 'Weiterprüfen' }).click();
    await accounts
      .locator('.ff-detail')
      .getByText(/RZS-2026-11-0847/)
      .first()
      .waitFor();
    if (!touch) {
      // The bank example can be reset independently from Macro tasks.
      const tab = (label: string) =>
        accounts.locator('nav').getByText(label, { exact: true }).click();
      await tab('Buchungen');
      const missing = accounts.locator('[data-entry="B-1047"]').first();
      await missing.click();
      const action = (name: string) =>
        accounts.getByRole('button', { name, exact: true });
      await action('Beleg anfordern').click();
      const draft = accounts.getByLabel('Aufgabenentwurf', { exact: true });
      const body = 'Bitte den Testbeleg für DP-2641 zuordnen';
      await draft.fill(body);
      await accounts.locator('[data-review="B-1047"]').press('j');
      await accounts
        .locator('[data-review="B-1047"][aria-current="false"]')
        .waitFor({ state: 'attached' });
      await page.keyboard.press('k');
      assert.equal(await draft.inputValue(), body);
      await action('Aufgabe speichern').click();
      const task = accounts
        .locator('.ff-detail')
        .getByRole('link', { name: /Gespeicherte Aufgabe/ });
      const href = await task.getAttribute('href');
      assert(href);
      await tab('Einrichtung');
      await action('Finanzdaten zurücksetzen').click();
      await action('Zurücksetzen bestätigen').click();
      await tab('Buchungen');
      await missing.click();
      assert.equal(await task.getAttribute('href'), href);
      assert.equal(await action('Beleg anfordern').count(), 0);
      console.log('Keyboard draft and task recovery verified');
    }
    assert.deepEqual(errors, []);
    console.log('Finance flow passed', viewport);
    await context.close();
  } finally {
    await browser.close();
  }
}
