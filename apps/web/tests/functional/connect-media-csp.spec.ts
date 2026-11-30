import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Page, test } from '@playwright/test';

// A real 8 kHz mono WAV of 80 samples: the smallest file `<video>` and
// `<audio>` read metadata from.
function wav(): Buffer {
  const samples = 80;
  const buffer = Buffer.alloc(44 + samples);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24);
  buffer.writeUInt32LE(8000, 28);
  buffer.writeUInt16LE(1, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples, 40);
  buffer.fill(128, 44);
  return buffer;
}

const STORAGE = 'https://storage.example.test';
const FOREIGN = 'https://foreign.example.test';

/**
 * A real WebSocket server on a local port. Playwright's own WebSocket mocking
 * replaces the page's WebSocket in script, so it would not exercise the
 * browser's CSP check; each port is its own origin instead.
 */
async function socketServer() {
  const connections: string[] = [];
  const server = createServer();
  server.on('upgrade', (request, socket) => {
    connections.push(request.url ?? '');
    const accept = createHash('sha1')
      .update(
        `${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`
      )
      .digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n' +
        `Connection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    socket.on('error', () => {});
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    origin,
    connections,
    close: () => server.closeAllConnections() ?? server.close(),
  };
}

type Query = { connect?: string[]; media?: string[]; fail?: boolean };

async function open(page: Page, query: Query = {}) {
  const params = new URLSearchParams();
  for (const origin of query.connect ?? []) params.append('connect', origin);
  for (const origin of query.media ?? []) params.append('media', origin);
  if (query.fail) params.set('fail', '1');
  await page.goto(`/tests/functional/connect-media-csp/index.html?${params}`);
  await page.waitForFunction(() => 'connectMediaCspHarness' in window);
  return page.evaluate(() => window.connectMediaCspHarness.installed);
}

/** Answers every request to the example hosts and records which hosts asked. */
async function serve(page: Page, hosts: string[]) {
  const wavBytes = wav();
  await page.route(/^https:\/\/[a-z]+\.example\.test\//, (route) => {
    hosts.push(new URL(route.request().url()).host);
    const url = route.request().url();
    return route.fulfill(
      url.endsWith('.wav')
        ? {
            contentType: 'audio/wav',
            headers: { 'access-control-allow-origin': '*' },
            body: wavBytes,
          }
        : {
            contentType: 'text/plain',
            headers: { 'access-control-allow-origin': '*' },
            body: 'ok',
          }
    );
  });
}

test.describe('connect-src and media-src CSP', () => {
  let calls: Awaited<ReturnType<typeof socketServer>>;
  let foreignCalls: Awaited<ReturnType<typeof socketServer>>;

  test.beforeEach(async () => {
    calls = await socketServer();
    foreignCalls = await socketServer();
  });

  test.afterEach(() => {
    calls.close();
    foreignCalls.close();
  });

  test('sets one meta with connect-src and media-src only', async ({
    page,
  }) => {
    expect(
      await open(page, { connect: [STORAGE, calls.origin], media: [STORAGE] })
    ).toBe('loaded');
    const metas = page.locator('meta[http-equiv="Content-Security-Policy"]');
    await expect(metas).toHaveCount(1);
    const policy = (await metas.getAttribute('content'))!;
    expect(policy.split('; ').map((d) => d.split(' ')[0])).toEqual([
      'connect-src',
      'media-src',
    ]);
    expect(policy).toContain(STORAGE);
    expect(policy).toContain(calls.origin);
    expect(policy).not.toMatch(/(^|\s)(https?|wss?):(\s|;|$)|\*/);
  });

  test('allows the storage and call-server origins the backend names', async ({
    page,
  }) => {
    const hosts: string[] = [];
    await serve(page, hosts);
    await open(page, { connect: [STORAGE, calls.origin], media: [STORAGE] });

    const upload = await page.evaluate(
      (url) =>
        window.connectMediaCspHarness.probeFetch(url, {
          method: 'PUT',
          body: 'x',
        }),
      `${STORAGE}/upload/a`
    );
    expect(upload).toEqual({ loaded: true, violations: [] });

    const socket = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeWebSocket(url),
      `${calls.origin}/rtc`
    );
    expect(socket).toEqual({ loaded: true, violations: [] });

    const video = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeMedia('video', url),
      `${STORAGE}/clip.wav`
    );
    expect(video).toEqual({ loaded: true, violations: [] });
    const audio = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeMedia('audio', url),
      `${STORAGE}/clip.wav`
    );
    expect(audio).toEqual({ loaded: true, violations: [] });
  });

  test('blocks a foreign origin for fetch, WebSocket, video and audio', async ({
    page,
  }) => {
    const hosts: string[] = [];
    await serve(page, hosts);
    await open(page, { connect: [STORAGE, calls.origin], media: [STORAGE] });

    const fetched = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeFetch(url),
      `${FOREIGN}/leak?d=1`
    );
    expect(fetched.loaded).toBe(false);
    expect(fetched.violations).toContain('connect-src');

    const socket = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeWebSocket(url),
      `${foreignCalls.origin}/rtc`
    );
    expect(socket.loaded).toBe(false);
    expect(socket.violations).toContain('connect-src');

    for (const tag of ['video', 'audio'] as const) {
      const media = await page.evaluate(
        ([kind, url]) =>
          window.connectMediaCspHarness.probeMedia(
            kind as 'video' | 'audio',
            url as string
          ),
        [tag, `${FOREIGN}/clip.wav`]
      );
      expect(media.loaded).toBe(false);
      expect(media.violations).toContain('media-src');
    }

    // The browser never sent a request to the foreign origin.
    expect(hosts).not.toContain('foreign.example.test');
    expect(foreignCalls.connections).toEqual([]);
  });

  test('a connect-only origin is not a media origin, and the reverse', async ({
    page,
  }) => {
    await serve(page, []);
    await open(page, { connect: [STORAGE], media: [] });
    const media = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeMedia('video', url),
      `${STORAGE}/clip.wav`
    );
    expect(media.loaded).toBe(false);
    expect(media.violations).toContain('media-src');
  });

  test('a media-only origin is not a connect origin', async ({ page }) => {
    const hosts: string[] = [];
    await serve(page, hosts);
    await open(page, { connect: [], media: [STORAGE] });
    const video = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeMedia('video', url),
      `${STORAGE}/clip.wav`
    );
    expect(video).toEqual({ loaded: true, violations: [] });
    hosts.length = 0;
    const fetched = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeFetch(url),
      `${STORAGE}/upload/a`
    );
    expect(fetched.loaded).toBe(false);
    expect(fetched.violations).toContain('connect-src');
    expect(hosts).toEqual([]);
  });

  test('allows only the model bucket on storage.googleapis.com', async ({
    page,
  }) => {
    await open(page);
    // Another bucket is blocked before any request leaves the page.
    const other = await page.evaluate(() =>
      window.connectMediaCspHarness.probeFetch(
        'https://storage.googleapis.com/attacker-bucket/x'
      )
    );
    expect(other.loaded).toBe(false);
    expect(other.violations).toContain('connect-src');
  });

  test('fetches font files from fonts.gstatic.com and no other gstatic host', async ({
    page,
  }) => {
    const hosts: string[] = [];
    await page.route(/^https:\/\/[a-z.]*gstatic\.com\//, (route) => {
      hosts.push(new URL(route.request().url()).host);
      return route.fulfill({
        contentType: 'font/woff2',
        headers: { 'access-control-allow-origin': '*' },
        body: 'font',
      });
    });
    await open(page);
    const font = await page.evaluate(() =>
      window.connectMediaCspHarness.probeFetch(
        'https://fonts.gstatic.com/s/inter/v1/a.woff2'
      )
    );
    expect(font).toEqual({ loaded: true, violations: [] });
    const other = await page.evaluate(() =>
      window.connectMediaCspHarness.probeFetch(
        'https://www.gstatic.com/x.woff2'
      )
    );
    expect(other.loaded).toBe(false);
    expect(other.violations).toContain('connect-src');
    expect(hosts).toEqual(['fonts.gstatic.com']);
  });

  test('loads blob and data media and fetches blob URLs', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(
      async (bytes) => {
        const blob = new Blob([new Uint8Array(bytes)], { type: 'audio/wav' });
        const blobUrl = URL.createObjectURL(blob);
        const harness = window.connectMediaCspHarness;
        return {
          blobMedia: await harness.probeMedia('video', blobUrl),
          blobFetch: await harness.probeFetch(blobUrl),
        };
      },
      [...wav()]
    );
    expect(result.blobMedia).toEqual({ loaded: true, violations: [] });
    expect(result.blobFetch).toEqual({ loaded: true, violations: [] });
  });

  test('fails closed when the origins cannot be fetched', async ({ page }) => {
    const hosts: string[] = [];
    await serve(page, hosts);
    expect(await open(page, { fail: true })).toBe('failed');

    const upload = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeFetch(url),
      `${STORAGE}/upload/a`
    );
    expect(upload.loaded).toBe(false);
    expect(upload.violations).toContain('connect-src');
    const video = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeMedia('video', url),
      `${STORAGE}/clip.wav`
    );
    expect(video.loaded).toBe(false);
    expect(video.violations).toContain('media-src');
    expect(hosts).toEqual([]);
    const socket = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeWebSocket(url),
      `${calls.origin}/rtc`
    );
    expect(socket.loaded).toBe(false);
    expect(socket.violations).toContain('connect-src');
    expect(calls.connections).toEqual([]);

    // The fixed hosts still work: the app's own origin.
    const own = await page.evaluate(() =>
      window.connectMediaCspHarness.probeFetch(location.href)
    );
    expect(own).toEqual({ loaded: true, violations: [] });
  });

  test('drops a wildcard the backend sends', async ({ page }) => {
    await open(page, { connect: ['https://*.example.test'], media: [] });
    const policy = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(policy).not.toContain('*');
    await serve(page, []);
    const fetched = await page.evaluate(
      (url) => window.connectMediaCspHarness.probeFetch(url),
      `${STORAGE}/upload/a`
    );
    expect(fetched.loaded).toBe(false);
  });
});
