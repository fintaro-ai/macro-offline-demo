import { afterEach, expect, it, vi } from 'vitest';
import { allowedProperties, analyticsFileType } from '../properties';

const hostUrl = 'https://umami.test';

vi.mock('@core/util/platform', () => ({
  getPlatform: () => 'web',
  isTauri: () => false,
}));

vi.mock('@core/constant/featureFlags', () => ({ ENABLE_VIDEO_BLOCK: true }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('preserves video extensions accepted by the video block', async () => {
  const { VIDEO_MIMES } = await import('@app/features/block-video/core/video');
  const supportedVideoExtensions = Object.keys(VIDEO_MIMES);

  expect(supportedVideoExtensions).toContain('wmv');
  expect(supportedVideoExtensions.map(analyticsFileType)).toEqual(
    supportedVideoExtensions
  );
});

it('rejects an unlisted fileType even when passed directly to Umami', () => {
  expect(
    allowedProperties({ fileType: 'confidential', destination: 'dss' })
  ).toEqual({ destination: 'dss' });
});

it('sends the configured build version and client tag on page views and named events', async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv('VITE_UMAMI_HOST_URL', hostUrl);
  vi.stubEnv('VITE_UMAMI_WEBSITE_ID', 'test-site');
  vi.stubEnv('__APP_VERSION__', '1.2.3+abc1234');
  const fetchMock = vi.fn<typeof fetch>(async () =>
    Response.json({ cache: 'fixture' })
  );
  vi.stubGlobal('fetch', fetchMock);

  const { createUmamiProvider } = await import('../provider');
  const provider = createUmamiProvider();
  provider.arm();
  provider.start('fixture-pseudonym');
  try {
    provider.pageView();
    provider.track('open_view', { appVersion: 'other' });
    await vi.advanceTimersByTimeAsync(0);

    const events = fetchMock.mock.calls
      .filter(
        ([url, options]) =>
          url === `${hostUrl}/api/send` && options?.method === 'POST'
      )
      .map(([, options]) => JSON.parse(String(options?.body)))
      .filter((body) => body.type === 'event');

    expect(events).toHaveLength(2);
    expect(events.find(({ payload }) => !payload.name)?.payload).toMatchObject({
      tag: 'web',
      data: { appVersion: '1.2.3+abc1234' },
    });
    expect(
      events.find(({ payload }) => payload.name === 'open_view')?.payload
    ).toMatchObject({ tag: 'web', data: { appVersion: '1.2.3+abc1234' } });
  } finally {
    provider.disarm();
  }
});
