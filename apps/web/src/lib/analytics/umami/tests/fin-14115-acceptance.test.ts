import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hostUrl = 'https://umami.test';
const fetchMock = vi.fn<typeof fetch>();
let disarm: (() => void) | undefined;

vi.mock('@core/util/platform', () => ({
  getPlatform: () => 'web',
  isTauri: () => false,
}));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv('VITE_UMAMI_HOST_URL', hostUrl);
  vi.stubEnv('VITE_UMAMI_WEBSITE_ID', 'test-site');
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json({ cache: 'fixture' }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  disarm?.();
  disarm = undefined;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function startProvider(heatmapsBuild: string) {
  vi.stubEnv('VITE_UMAMI_HEATMAPS', heatmapsBuild);
  const { createUmamiProvider } = await import('../provider');
  const provider = createUmamiProvider();
  disarm = provider.disarm;
  provider.arm();
  provider.start('fixture-pseudonym');
  return provider;
}

function recordingRequests() {
  return fetchMock.mock.calls.filter(
    ([url, options]) =>
      url === `${hostUrl}/api/record` && options?.method === 'POST'
  );
}

async function scrollAndFlush() {
  window.dispatchEvent(new Event('scroll'));
  await vi.advanceTimersByTimeAsync(5400);
}

describe('FIN-14115', () => {
  it('keeps a filename without an extension out of upload event properties', async () => {
    const provider = await startProvider('');
    const fileName = 'confidential';
    // Upload derives fileType from the extension only; no dot gives ''.
    provider.track('upload_file', {
      fileName,
      fileType: fileName.includes('.') ? fileName.split('.').pop() : '',
      destination: 'dss',
      folder: false,
    });
    await vi.advanceTimersByTimeAsync(0);

    const upload = fetchMock.mock.calls
      .map(([, options]) => JSON.parse(String(options?.body)))
      .find((body) => body.payload.name === 'upload_file');
    expect(upload?.payload.data).toEqual({
      destination: 'dss',
      appVersion: 'unknown',
    });
  });

  it('does not record scroll under the default build setting even with consent', async () => {
    const provider = await startProvider('');
    provider.pageView();
    provider.setHeatmaps(true);
    await vi.advanceTimersByTimeAsync(0);
    await scrollAndFlush();

    expect(recordingRequests()).toHaveLength(0);
  });

  it('records scroll only while heatmap consent is granted', async () => {
    const provider = await startProvider('on');
    const { setRoutePatternSource } = await import('../route-pattern');
    let pattern = '/channel/:id';
    setRoutePatternSource(() => pattern);
    provider.pageView();
    await vi.advanceTimersByTimeAsync(0);
    await scrollAndFlush();
    expect(recordingRequests()).toHaveLength(0);

    provider.setHeatmaps(true);
    await scrollAndFlush();
    const requests = recordingRequests();
    expect(requests).toHaveLength(1);
    const body = JSON.parse(String(requests[0]?.[1]?.body));
    expect(body.payload.events).toMatchObject([
      { type: 'scroll', url: '/channel/:id' },
    ]);

    provider.setHeatmaps(false);
    pattern = '/task/:id';
    await scrollAndFlush();
    expect(recordingRequests()).toHaveLength(1);
  });
});
