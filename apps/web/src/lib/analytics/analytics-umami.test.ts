import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ANALYTICS_ID = 'pseud-3f9a1c';
const HOST = 'https://umami.test';

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  posthogInit: vi.fn(),
  gtag: vi.fn(),
  fbq: vi.fn(),
}));

vi.mock('@core/util/platform', () => ({
  getPlatform: () => 'web',
  isTauri: () => false,
}));
vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));
vi.mock('@core/constant/featureFlags', () => ({
  DEV_MODE_ENV: false,
  LOCAL_ONLY: false,
  PROD_MODE_ENV: true,
}));
vi.mock('posthog-js', () => ({
  PostHog: class {
    capture = vi.fn();
    identify = vi.fn();
    init = mocks.posthogInit;
    opt_in_capturing = vi.fn();
    opt_out_capturing = vi.fn();
    reset = vi.fn();
    set_config = vi.fn();
    get_distinct_id = () => 'anon';
    group = vi.fn();
    resetGroups = vi.fn();
    getGroups = () => ({});
    unregister = vi.fn();
    setPersonProperties = vi.fn();
    setPersonPropertiesForFlags = vi.fn();
    register = vi.fn();
  },
}));

async function load(env: Record<string, string> = {}) {
  vi.stubEnv('VITE_ANALYTICS_CONSENT', 'required');
  vi.stubEnv('VITE_UMAMI_HOST_URL', HOST);
  vi.stubEnv('VITE_UMAMI_WEBSITE_ID', 'site-id');
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const { analytics } = await import('./analytics');
  return analytics;
}

type Sent = { url: string; type: string; payload: Record<string, unknown> };

function sent(): Sent[] {
  return mocks.fetch.mock.calls.map(([url, init]) => {
    const body = JSON.parse((init as RequestInit).body as string);
    return { url: String(url), type: body.type, payload: body.payload };
  });
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  mocks.fetch.mockReset();
  mocks.fetch.mockResolvedValue({ json: async () => ({ cache: 'token' }) });
  vi.stubGlobal('fetch', mocks.fetch);
  vi.stubGlobal('gtag', mocks.gtag);
  vi.stubGlobal('fbq', mocks.fbq);
  vi.stubEnv('DEV', false);
  vi.stubEnv('__VITE_COMMAND__', 'build');
  vi.stubEnv('VITE_POSTHOG_HOST', 'https://analytics.example.com');
  vi.stubEnv('VITE_POSTHOG_API_KEY', 'key');
});

afterEach(() => {
  document.head.replaceChildren();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Umami', () => {
  it('sends a page view after consent when identify arrived first', async () => {
    const analytics = await load({ DEV: 'true' });
    const id = 'ab'.repeat(16);

    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.identify(id, {});
    analytics.pageView('Home');
    await flush();
    expect(mocks.fetch).not.toHaveBeenCalled();

    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.pageView('Home');
    await flush();

    expect(sent().filter(({ type }) => type === 'event')).toEqual([
      {
        url: `${HOST}/api/send`,
        type: 'event',
        payload: expect.objectContaining({ id, url: '/(other)' }),
      },
    ]);
  });

  it('drops an early identity when statistics are refused', async () => {
    const analytics = await load();

    analytics.identify(ANALYTICS_ID, {});
    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.pageView('Home');
    await flush();
    expect(mocks.fetch).not.toHaveBeenCalled();

    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.pageView('Home');
    await flush();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('requires a new identity after consent is withdrawn and granted again', async () => {
    const analytics = await load();

    analytics.identify(ANALYTICS_ID, {});
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.pageView('Home');
    await flush();
    expect(sent().filter(({ type }) => type === 'event')).toHaveLength(1);
    mocks.fetch.mockClear();

    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.pageView('Home');
    await flush();
    expect(mocks.fetch).not.toHaveBeenCalled();

    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.pageView('Home');
    await flush();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('ignores an early account id even after consent', async () => {
    const analytics = await load();

    analytics.identify('macro|test-account', {});
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.pageView('Home');
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(analytics.posthog.identify).not.toHaveBeenCalled();
  });

  it('forgets an early identity when analytics is reset before consent', async () => {
    const analytics = await load();

    analytics.identify(ANALYTICS_ID, {});
    analytics.reset();
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.pageView('Home');
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('sends a page view from a self-hosted DEV build after consent and identification', async () => {
    const analytics = await load({ DEV: 'true' });
    const id = 'ab'.repeat(32);

    analytics.pageView('Home');
    await flush();
    expect(mocks.fetch).not.toHaveBeenCalled();

    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify(id, {});
    analytics.pageView('Home');
    await flush();

    expect(sent()).toContainEqual({
      url: `${HOST}/api/send`,
      type: 'event',
      payload: expect.objectContaining({ id, tag: 'web', url: '/(other)' }),
    });
  });

  it('sends nothing from a self-hosted DEV build after refusing statistics', async () => {
    const analytics = await load({ DEV: 'true' });

    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.identify('ab'.repeat(32), {});
    analytics.pageView('Home');
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('keeps providers off on the Vite dev server even with consent', async () => {
    vi.stubEnv('__VITE_COMMAND__', 'serve');
    const analytics = await load({ DEV: 'true' });

    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify('ab'.repeat(32), {});
    analytics.pageView('Home');
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.posthogInit).not.toHaveBeenCalled();
  });

  it('runs Umami without Google, Meta or unconfigured PostHog after acceptance', async () => {
    const analytics = await load({ VITE_POSTHOG_API_KEY: '' });
    analytics.setConsent({ statistik: true, heatmaps: true });
    analytics.identify(ANALYTICS_ID, {});
    analytics.track('open_view', { viewId: 'home' });
    analytics.pageView('Home');
    await flush();

    expect(document.head.innerHTML).not.toMatch(
      /googletagmanager\.com|google-analytics\.com|connect\.facebook\.net/
    );
    expect(mocks.gtag).not.toHaveBeenCalled();
    expect(mocks.fbq).not.toHaveBeenCalled();
    expect(mocks.posthogInit).not.toHaveBeenCalled();
    expect(sent()).toContainEqual(
      expect.objectContaining({
        url: `${HOST}/api/send`,
        payload: expect.objectContaining({ name: 'open_view' }),
      })
    );
  });

  it('sends no request before consent', async () => {
    const analytics = await load();

    analytics.identify(ANALYTICS_ID, {});
    analytics.track('open_view', { viewId: 'home' });
    analytics.pageView('Home');
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('sends no request after consent until the pseudonymous id is known', async () => {
    const analytics = await load();

    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.pageView('Home');
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('reports page views and events to /api/send with the channel and id', async () => {
    const analytics = await load();
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.pageView('Home');
    analytics.identify(ANALYTICS_ID, {
      email: 'jane@example.com',
      os: 'Linux',
    });
    analytics.track('open_view', {
      viewId: 'channel-title',
      source: 'launcher',
    });
    await flush();
    await flush();

    const calls = sent();
    expect(calls.every((call) => call.url === `${HOST}/api/send`)).toBe(true);
    expect(calls.map((call) => call.type)).toContain('identify');
    const page = calls.find((c) => c.type === 'event' && !c.payload.name);
    const event = calls.find((c) => c.payload.name === 'open_view');
    expect(page?.payload).toMatchObject({
      website: 'site-id',
      tag: 'web',
      id: ANALYTICS_ID,
      url: '/(other)',
    });
    expect(event?.payload.data).toEqual({
      source: 'launcher',
      appVersion: expect.stringMatching(/^[\w.+-]+$/),
    });
    expect(page?.payload.data).toEqual({
      appVersion: (event?.payload.data as { appVersion?: unknown } | undefined)
        ?.appVersion,
    });
  });

  it('puts no email, title, referrer or page URL on the wire', async () => {
    const analytics = await load();
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify(ANALYTICS_ID, { email: 'jane@example.com' });
    analytics.pageView('Quarterly numbers');
    analytics.track('share_entity', {
      entityType: 'md',
      entityId: '0197a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a6b',
      email: 'jane@example.com',
      query: 'salary of Jane',
    });
    await flush();
    await flush();

    const wire = JSON.stringify(sent());
    expect(wire).not.toContain('jane@');
    expect(wire).not.toContain('Quarterly');
    expect(wire).not.toContain('0197a1b2');
    expect(wire).not.toContain('salary');
    for (const call of sent()) {
      expect(call.payload).not.toHaveProperty('title');
      expect(call.payload).not.toHaveProperty('referrer');
    }
  });

  it('loads no script, from the Umami host or anywhere else', async () => {
    const analytics = await load();
    analytics.setConsent({ statistik: true, heatmaps: true });
    analytics.identify(ANALYTICS_ID, {});
    await flush();

    const scripts = [...document.querySelectorAll('script')].map((s) => s.src);
    expect(scripts.some((src) => src.includes('umami'))).toBe(false);
    expect(
      mocks.fetch.mock.calls.some(([url]) => String(url).endsWith('.js'))
    ).toBe(false);
  });

  it('stops at once when consent is withdrawn', async () => {
    const analytics = await load();
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify(ANALYTICS_ID, {});
    await flush();
    mocks.fetch.mockClear();

    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.track('open_view');
    analytics.pageView('Home');
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('is off without a host or website id', async () => {
    vi.stubEnv('VITE_ANALYTICS_CONSENT', 'required');
    vi.stubEnv('VITE_UMAMI_HOST_URL', '');
    vi.stubEnv('VITE_UMAMI_WEBSITE_ID', '');
    const { analytics } = await import('./analytics');

    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify(ANALYTICS_ID, {});
    analytics.track('open_view');
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('starts no recorder by default, even with the heatmaps yes', async () => {
    const analytics = await load();
    analytics.setConsent({ statistik: true, heatmaps: true });
    analytics.identify(ANALYTICS_ID, {});
    await flush();

    expect(
      mocks.fetch.mock.calls.some(([url]) => String(url).includes('/recorder'))
    ).toBe(false);
  });

  it('never fetches a recorder config, with or without the heatmaps yes', async () => {
    const analytics = await load({ VITE_UMAMI_HEATMAPS: 'on' });
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify(ANALYTICS_ID, {});
    await flush();
    expect(
      mocks.fetch.mock.calls.some(([url]) => String(url).includes('/recorder'))
    ).toBe(false);

    analytics.setConsent({ statistik: true, heatmaps: true });
    await flush();
    // Only POST collection endpoints leave the app, never a config GET.
    expect(
      mocks.fetch.mock.calls.every(
        ([, options]) => (options as RequestInit | undefined)?.method === 'POST'
      )
    ).toBe(true);
  });
});

describe('umami identity guard (FIN-14115 S1)', () => {
  it('ignores an account id or email passed to identify under consent', async () => {
    vi.stubGlobal('fetch', mocks.fetch);
    const analytics = await load();
    analytics.identify('macro|probe@example.test', {
      email: 'probe@example.test',
    });
    analytics.identify('probe@example.test', {});
    await flush();
    expect(JSON.stringify(mocks.fetch.mock.calls)).not.toContain('probe@');
  });
});
