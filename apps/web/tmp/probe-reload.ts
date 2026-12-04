import {
  demoUrl,
  loadPlaywright,
  openDemoContext,
  waitForDemo,
} from '../src/demo/scripts/smoke';

const base = process.argv[2];
const browser = await loadPlaywright().chromium.launch();
const { context, collector } = await openDemoContext(browser, {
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
await page.locator('[data-mobile-dock-island]').getByRole('button', { name: /More views/ }).click();
await page.waitForTimeout(400);
await page.locator('[data-demo-more-item]').click();
await page.locator('[data-demo-settings]').waitFor({ timeout: 10000 });
await page.locator('[data-demo-settings-toggle]').click();
const toggle = page.locator('[data-demo-settings-part="demo-agent"]');
await toggle.scrollIntoViewIfNeeded();
await Promise.all([page.waitForEvent('load', { timeout: 60000 }), toggle.click()]);
await waitForDemo(page, 400);
await page.locator('[data-demo-settings]').waitFor({ timeout: 10000 });
const box = async (tag: string) => {
  const b = await page.locator('[data-demo-panel]').boundingBox().catch(() => null);
  console.log(tag, JSON.stringify(b), await page.locator('[data-demo-panel]').count());
};
await box('reopened');
await page.screenshot({ path: 'tmp/probe-r1.png' });
await page.waitForTimeout(1500);
await box('after1.5s');
await page.screenshot({ path: 'tmp/probe-r2.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(1000);
await box('afterEscape');
await page.screenshot({ path: 'tmp/probe-r3.png' });
console.log('errors', collector.pageErrors);
await browser.close();
