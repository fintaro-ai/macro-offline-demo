import { expect, type Page, test } from '@playwright/test';

type ImageOutcome = {
  loaded: boolean;
  naturalWidth: number;
  violations: string[];
};

type Outcome = { loaded: boolean; violations: string[] };

type Harness = {
  ownOriginFont: string;
  probeFontFace(url: string): Promise<Outcome>;
  probeFontRule(url: string): Promise<Outcome>;
  probeStylesheetLink(url: string): Promise<Outcome>;
  probeStylesheetImport(url: string): Promise<Outcome>;
  probeInlineStyle(): { element: boolean; attribute: boolean };
  probeImage(src: string): Promise<ImageOutcome>;
  blobImageUrl(): Promise<string>;
  ownOriginImage: string;
};

declare global {
  interface Window {
    imageCspHarness: Harness;
  }
}

const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function openHarness(page: Page, remote?: string) {
  const query = remote ? `?remote=${encodeURIComponent(remote)}` : '';
  await page.goto(`/tests/functional/image-csp/index.html${query}`);
  await page.waitForFunction(() => 'imageCspHarness' in window);
}

test.describe('image CSP', () => {
  test('sets one meta policy with img-src, font-src and style-src only', async ({
    page,
  }) => {
    await openHarness(page);
    const metas = page.locator('meta[http-equiv="Content-Security-Policy"]');
    await expect(metas).toHaveCount(1);
    const policy = await metas.getAttribute('content');
    expect(policy).toMatch(/^img-src 'self' data: blob: /);
    const directives = policy!.split('; ');
    expect(directives.map((directive) => directive.split(' ')[0])).toEqual([
      'img-src',
      'font-src',
      'style-src',
    ]);
    expect(directives[1]).toBe(
      "font-src 'self' data: https://fonts.gstatic.com"
    );
    expect(directives[1]).not.toContain('blob:');
    expect(directives[2]).toBe("style-src 'self' 'unsafe-inline'");
  });

  test('blocks an image from a foreign origin', async ({ page }) => {
    await openHarness(page);
    const outcome = await page.evaluate(() =>
      window.imageCspHarness.probeImage('https://example.com/x.png')
    );
    expect(outcome.loaded).toBe(false);
    expect(outcome.violations).toContain('img-src');
  });

  test('blocks a foreign image added through markup', async ({ page }) => {
    await openHarness(page);
    const violation = page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          document.addEventListener('securitypolicyviolation', (event) =>
            resolve(`${event.violatedDirective} ${event.blockedURI}`)
          );
          document.body.insertAdjacentHTML(
            'beforeend',
            '<img src="https://example.org/track.gif?reader=1" alt="">'
          );
        })
    );
    expect(await violation).toBe(
      'img-src https://example.org/track.gif?reader=1'
    );
  });

  test('loads a data image', async ({ page }) => {
    await openHarness(page);
    const outcome = await page.evaluate(
      (src) => window.imageCspHarness.probeImage(src),
      PNG_DATA_URL
    );
    expect(outcome.loaded).toBe(true);
    expect(outcome.naturalWidth).toBeGreaterThan(0);
    expect(outcome.violations).toEqual([]);
  });

  test('loads a blob image', async ({ page }) => {
    await openHarness(page);
    const outcome = await page.evaluate(async () => {
      const src = await window.imageCspHarness.blobImageUrl();
      return window.imageCspHarness.probeImage(src);
    });
    expect(outcome.loaded).toBe(true);
    expect(outcome.naturalWidth).toBeGreaterThan(0);
    expect(outcome.violations).toEqual([]);
  });

  test('loads an image from the own origin, which the proxy shares here', async ({
    page,
  }) => {
    await openHarness(page);
    const outcome = await page.evaluate(() =>
      window.imageCspHarness.probeImage(window.imageCspHarness.ownOriginImage)
    );
    expect(outcome.loaded).toBe(true);
    expect(outcome.naturalWidth).toBeGreaterThan(0);
    expect(outcome.violations).toEqual([]);
  });

  test('loads an image from an allowed remote origin and blocks another', async ({
    page,
  }) => {
    const png = Buffer.from(PNG_DATA_URL.split(',')[1]!, 'base64');
    const requests: string[] = [];
    // Both origins would answer; only the policy tells them apart.
    await page.route(
      /^https:\/\/(allowed|blocked)\.example\.test\//,
      (route) => {
        requests.push(new URL(route.request().url()).host);
        return route.fulfill({ contentType: 'image/png', body: png });
      }
    );
    await openHarness(page, 'https://allowed.example.test/image-proxy');

    const allowed = await page.evaluate(() =>
      window.imageCspHarness.probeImage('https://allowed.example.test/a.png')
    );
    expect(allowed.loaded).toBe(true);
    expect(allowed.naturalWidth).toBeGreaterThan(0);
    expect(allowed.violations).toEqual([]);

    const blocked = await page.evaluate(() =>
      window.imageCspHarness.probeImage('https://blocked.example.test/a.png')
    );
    expect(blocked.loaded).toBe(false);
    expect(blocked.violations).toContain('img-src');
    // The browser never sent the request to the blocked origin.
    expect(requests).toEqual(['allowed.example.test']);
  });
});

const FONT_ROUTE =
  /^https:\/\/(fonts\.gstatic\.com|blocked\.example\.test)\/.*\.woff2$/;
const SHEET_ROUTE =
  /^https:\/\/(fonts\.googleapis\.com|blocked\.example\.test)\//;
const OWN_SHEET = '/tests/functional/image-csp/own-probe.css';

/** Answers a font request with the app's own font, and records the host. */
async function serveFonts(page: Page, requests: string[]) {
  const bytes = await (
    await page.request.get(
      await page.evaluate(() => window.imageCspHarness.ownOriginFont)
    )
  ).body();
  await page.route(FONT_ROUTE, (route) => {
    requests.push(new URL(route.request().url()).host);
    return route.fulfill({
      contentType: 'font/woff2',
      headers: { 'access-control-allow-origin': '*' },
      body: bytes,
    });
  });
}

/** Answers stylesheet requests, the own-origin one included, and records hosts. */
async function serveStylesheets(page: Page, requests: string[]) {
  await page.route(SHEET_ROUTE, (route) => {
    requests.push(new URL(route.request().url()).host);
    return route.fulfill({
      contentType: 'text/css',
      body: `:root { --sheet: "${route.request().url()}"; --foreign: 1; }`,
    });
  });
  await page.route(new RegExp(OWN_SHEET.replace('.', '\\.')), (route) =>
    route.fulfill({
      contentType: 'text/css',
      body: `:root { --sheet: "${route.request().url()}"; }`,
    })
  );
}

test.describe('font CSP', () => {
  test('loads a font from the own origin through FontFace and @font-face', async ({
    page,
  }) => {
    await openHarness(page);
    const face = await page.evaluate(() =>
      window.imageCspHarness.probeFontFace(window.imageCspHarness.ownOriginFont)
    );
    expect(face).toEqual({ loaded: true, violations: [] });
    const rule = await page.evaluate(() =>
      window.imageCspHarness.probeFontRule(window.imageCspHarness.ownOriginFont)
    );
    expect(rule).toEqual({ loaded: true, violations: [] });
  });

  test('loads a data font', async ({ page }) => {
    await openHarness(page);
    const outcome = await page.evaluate(async () => {
      const bytes = await (
        await fetch(window.imageCspHarness.ownOriginFont)
      ).arrayBuffer();
      let binary = '';
      for (const byte of new Uint8Array(bytes)) {
        binary += String.fromCharCode(byte);
      }
      return window.imageCspHarness.probeFontFace(
        `data:font/woff2;base64,${btoa(binary)}`
      );
    });
    expect(outcome.loaded).toBe(true);
    expect(outcome.violations).toEqual([]);
  });

  test('loads from the Google font host and blocks another origin', async ({
    page,
  }) => {
    const requests: string[] = [];
    await openHarness(page);
    await serveFonts(page, requests);

    const allowed = await page.evaluate(() =>
      window.imageCspHarness.probeFontFace(
        'https://fonts.gstatic.com/s/a.woff2'
      )
    );
    expect(allowed).toEqual({ loaded: true, violations: [] });

    const blockedFace = await page.evaluate(() =>
      window.imageCspHarness.probeFontFace(
        'https://blocked.example.test/a.woff2'
      )
    );
    expect(blockedFace.loaded).toBe(false);
    expect(blockedFace.violations).toContain('font-src');

    const blockedRule = await page.evaluate(() =>
      window.imageCspHarness.probeFontRule(
        'https://blocked.example.test/b.woff2'
      )
    );
    expect(blockedRule.loaded).toBe(false);
    expect(blockedRule.violations).toContain('font-src');

    // The browser never sent a request to the blocked origin.
    expect(requests).toEqual(['fonts.gstatic.com']);
  });
});

test.describe('style CSP', () => {
  test('loads a stylesheet from the own origin by link and by @import', async ({
    page,
  }) => {
    await openHarness(page);
    await serveStylesheets(page, []);
    const link = await page.evaluate(
      (url) => window.imageCspHarness.probeStylesheetLink(url),
      OWN_SHEET
    );
    expect(link).toEqual({ loaded: true, violations: [] });
    const imported = await page.evaluate(
      (url) => window.imageCspHarness.probeStylesheetImport(url),
      OWN_SHEET
    );
    expect(imported.loaded).toBe(true);
    expect(imported.violations).toEqual([]);
  });

  test('applies inline style elements and style attributes', async ({
    page,
  }) => {
    await openHarness(page);
    const applied = await page.evaluate(() =>
      window.imageCspHarness.probeInlineStyle()
    );
    expect(applied).toEqual({ element: true, attribute: true });
  });

  test('blocks a stylesheet from a foreign origin, by link and by @import', async ({
    page,
  }) => {
    const requests: string[] = [];
    await openHarness(page);
    await serveStylesheets(page, requests);

    for (const url of [
      'https://blocked.example.test/a.css',
      // The Google stylesheet host is not allowed either: the app only fetches
      // those stylesheets as text, never as a stylesheet.
      'https://fonts.googleapis.com/css2?family=Inter',
    ]) {
      const link = await page.evaluate(
        (href) => window.imageCspHarness.probeStylesheetLink(href),
        url
      );
      expect(link.loaded).toBe(false);
      expect(link.violations).toContain('style-src-elem');

      const imported = await page.evaluate(
        (href) => window.imageCspHarness.probeStylesheetImport(href),
        url
      );
      expect(imported.loaded).toBe(false);
      expect(imported.violations).toContain('style-src-elem');
    }
    // The browser never sent a request to a foreign origin.
    expect(requests).toEqual([]);
    const foreign = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--foreign')
    );
    expect(foreign).toBe('');
  });
});
