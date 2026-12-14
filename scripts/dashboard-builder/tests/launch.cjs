const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const input = process.argv[2];
if (!input) throw Error('Pass the offline builder HTML path or local HTTP entry URL');
const url = input.startsWith('http:') ? new URL(input) : pathToFileURL(path.resolve(input));
if (url.protocol === 'http:' && url.hostname !== '127.0.0.1') {
  throw Error('Use a local demo on 127.0.0.1');
}
async function check(browser, touch) {
  const page = await browser.newPage({
    locale: 'de-AT', colorScheme: 'light', isMobile: touch, hasTouch: touch,
    viewport: touch ? {width:390,height:844} : {width:1390,height:875}
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.context().route('**/*', route => {
    const target = new URL(route.request().url());
    if (['file:', 'data:', 'blob:'].includes(target.protocol) || target.hostname === '127.0.0.1') return route.continue();
    errors.push(target.hostname);
    return route.abort();
  });
  const button = name => page.getByRole('button', { name, exact:true }).first();
  try {
    await page.goto(url.href, { waitUntil:'domcontentloaded', timeout:65000 });
    const picker = page.locator('[data-dashboard-picker]:visible').first();
    await picker.waitFor({ timeout:45000 });
    await picker.locator('.db-template[aria-pressed=true]').waitFor();
    assert.equal(await picker.locator('.db-template').count(), 6);
    assert.equal(await button('Mein Tag').getAttribute('aria-pressed'), 'true');
    assert.equal(new URL(page.url()).searchParams.has('demo-dashboard-builder'), false);
    await button('Alle Module').click();
    const modal = page.getByRole('dialog',{ name:'Macro-Module' });
    await modal.getByRole('searchbox').fill('CRM');
    await modal.locator('[data-module=companies] .db-select').click();
    await modal.getByRole('button',{name:'Übernehmen'}).click();
    assert.match(await picker.innerText(), /Firmen nach Land/);
    if (touch) {
      await button('In Chat übernehmen').tap();
      assert.match(await page.locator('[contenteditable=true]:visible').last().innerText(),/Firmen nach Land/);
    } else {
      await page.locator('[contenteditable=true]:visible').last().press('Enter');
      await button('Im Chat bearbeiten · Mein Tag').waitFor();
      await page.frameLocator('iframe:visible').last().locator('[data-block=companies]').waitFor({state:'attached'});
    }
    assert.deepEqual(errors, []);
    console.log(touch ? 'Touch draft OK' : 'Desktop builder and artifact OK');
  } finally {
    await page.context().close();
  }
}
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || chromium.executablePath(),args:['--disable-dev-shm-usage','--disable-gpu','--disable-background-networking']});
  try { await check(browser, false); await check(browser, true); }
  finally {await browser.close();}
})().catch(err=>{console.error(err.message);process.exitCode=1});
