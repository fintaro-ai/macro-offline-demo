import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ANALYTICS_ID = 'pseud-3f9a1c';
const HOST = 'https://umami.test';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), capture: vi.fn() }));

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
    capture = mocks.capture;
    identify = vi.fn();
    init = vi.fn();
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

type Sent = { type: string; payload: Record<string, unknown> };

function frictionEvents(): Sent[] {
  return mocks.fetch.mock.calls
    .map(([, init]) => JSON.parse((init as RequestInit).body as string))
    .filter((b) => b.payload?.name === 'friction');
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function disabledClick() {
  document.body.innerHTML =
    '<button disabled data-friction-id="send">Send</button>';
  document
    .querySelector('button')
    ?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
}

beforeEach(() => {
  vi.resetModules();
  mocks.fetch.mockReset();
  mocks.capture.mockReset();
  mocks.fetch.mockResolvedValue({ json: async () => ({ cache: 'token' }) });
  vi.stubGlobal('fetch', mocks.fetch);
  vi.stubGlobal('gtag', vi.fn());
  vi.stubGlobal('fbq', vi.fn());
  vi.stubEnv('DEV', false);
  vi.stubEnv('VITE_POSTHOG_HOST', 'https://analytics.example.com');
  vi.stubEnv('VITE_POSTHOG_API_KEY', 'key');
});

afterEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('friction wiring', () => {
  it('sends a friction event to Umami only, with consent and the switch on', async () => {
    const analytics = await load({ VITE_UMAMI_FRICTION: 'on' });
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify(ANALYTICS_ID, {});
    await flush();

    disabledClick();
    await flush();
    await flush();

    const events = frictionEvents();
    expect(events).toHaveLength(1);
    expect(events[0].payload.data).toMatchObject({
      kind: 'disabled_click',
      page: '/(other)',
      target: 'send',
    });
    expect(mocks.capture.mock.calls.some(([name]) => name === 'friction')).toBe(
      false
    );
  });

  it('sends nothing with the switch off (default)', async () => {
    const analytics = await load();
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify(ANALYTICS_ID, {});
    await flush();

    disabledClick();
    await flush();

    expect(frictionEvents()).toHaveLength(0);
  });

  it('sends nothing before consent', async () => {
    const analytics = await load({ VITE_UMAMI_FRICTION: 'on' });
    analytics.identify(ANALYTICS_ID, {});
    disabledClick();
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('removes the listeners as soon as consent is withdrawn', async () => {
    const analytics = await load({ VITE_UMAMI_FRICTION: 'on' });
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.identify(ANALYTICS_ID, {});
    await flush();
    analytics.setConsent({ statistik: false, heatmaps: false });
    mocks.fetch.mockClear();

    disabledClick();
    await flush();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
