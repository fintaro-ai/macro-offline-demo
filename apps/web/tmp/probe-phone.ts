import {
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
} from '../src/demo/scripts/smoke';

const base = process.argv[2];
const browser = await loadPlaywright().chromium.launch();
const { context } = await openDemoContext(browser, {
  baseUrl: base,
  viewport: 'phone',
  locale: 'en',
});
const page = await context.newPage();
const url = new URL(
  demoUrl({ baseUrl: base, locale: 'en', start: 'signed-in', reset: true }, '/home')
);
url.searchParams.set('demo-tools', '');
url.searchParams.set('demo-shell', '');
await page.goto(url.href.replace(/=(?=&|#|$)/g, ''), { waitUntil: 'domcontentloaded', timeout: 180000 });
await waitForDemo(page, 600, 180000);
await page.waitForTimeout(1500);
for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
const labels = (sel: string) =>
  page.locator(sel).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
console.log('dock', await labels('[data-mobile-dock-island] [aria-label]'));
await page.locator('[data-mobile-dock-island]').getByRole('button', { name: /More views/ }).click();
await page.waitForTimeout(500);
console.log('more', await labels('[role=dialog] [aria-label]'));
console.log('moreText', await page.locator('[role=dialog] button, [role=dialog] a').evaluateAll((els) => els.map((e) => e.textContent?.trim().slice(0, 30))));
for (let i = 0; i < 2; i++) await page.keyboard.press('Escape');
await page.waitForTimeout(400);
const newBtns = await page.getByRole('button', { name: /^New/ }).evaluateAll((els) => els.map((e) => e.outerHTML.slice(0, 200)));
console.log('newButtons', newBtns);
await page.getByRole('button', { name: /^New/ }).first().click();
await page.waitForTimeout(500);
console.log('quick', await page.locator('[role=menuitem], [role=option], [role=dialog] button, button').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? e.textContent?.trim() ?? '').slice(0, 30))));
await page.getByRole('button', { name: /^More$/ }).first().click().catch((e) => console.log('noMore', String(e).slice(0, 100)));
await page.waitForTimeout(600);
console.log('full', await page.locator('[role=menuitem], [role=option], [role=dialog] button').evaluateAll((els) => els.map((e) => e.textContent?.trim().slice(0, 30))));
await page.screenshot({ path: 'tmp/probe-phone.png' });
await browser.close();
