import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  capture: vi.fn(),
  identify: vi.fn(),
  init: vi.fn(),
  optIn: vi.fn(),
  optOut: vi.fn(),
  reset: vi.fn(),
  setConfig: vi.fn(),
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
    capture = mocks.capture;
    identify = mocks.identify;
    init = mocks.init;
    opt_in_capturing = mocks.optIn;
    opt_out_capturing = mocks.optOut;
    reset = mocks.reset;
    set_config = mocks.setConfig;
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

async function load(mode: 'required' | 'none') {
  vi.stubEnv('VITE_ANALYTICS_CONSENT', mode);
  const { analytics } = await import('./analytics');
  return analytics;
}

const allProviderCalls = () => [
  mocks.capture,
  mocks.identify,
  mocks.init,
  mocks.gtag,
  mocks.fbq,
];

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('DEV', false);
  vi.stubEnv('VITE_POSTHOG_API_KEY', 'key');
  vi.stubGlobal('gtag', mocks.gtag);
  vi.stubGlobal('fbq', mocks.fbq);
  localStorage.clear();
});

afterEach(() => {
  document.head.replaceChildren();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('with consent required', () => {
  it('contacts no provider before a decision', async () => {
    const analytics = await load('required');

    analytics.initializeProviders();
    analytics.track('event', {}, ['posthog', 'ga', 'meta-pixel']);
    analytics.trackMeta('Lead');
    analytics.trackGoogleConversion('signup' as never);
    analytics.identify('user', { email: 'a@b.c' });
    analytics.pageView('Home');
    analytics.setPlanProperties('free');

    for (const call of allProviderCalls()) expect(call).not.toHaveBeenCalled();
    expect(document.head.children).toHaveLength(0);
  });

  it('stays silent after a refusal', async () => {
    const analytics = await load('required');

    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.track('event');

    for (const call of allProviderCalls()) expect(call).not.toHaveBeenCalled();
    expect(document.head.children).toHaveLength(0);
  });

  it('starts the providers on a yes and sends events', async () => {
    const analytics = await load('required');

    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.track('event', {}, ['posthog']);

    expect(mocks.init).toHaveBeenCalledWith(
      'key',
      expect.objectContaining({
        capture_heatmaps: false,
        disable_session_recording: true,
      })
    );
    expect(
      document.head.querySelector('[data-analytics-consent]')
    ).not.toBeNull();
    expect(mocks.capture).toHaveBeenCalledWith(
      'event',
      expect.any(Object),
      undefined
    );
  });

  it('unloads the providers and resets on a revocation', async () => {
    const analytics = await load('required');
    analytics.setConsent({ statistik: true, heatmaps: true });
    mocks.capture.mockClear();

    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.track('event', {}, ['posthog', 'ga']);
    analytics.pageView('Home');

    expect(mocks.optOut).toHaveBeenCalled();
    expect(mocks.reset).toHaveBeenCalled();
    expect(mocks.capture).not.toHaveBeenCalled();
    expect(mocks.gtag).not.toHaveBeenCalled();
    expect(document.head.querySelector('[data-analytics-consent]')).toBeNull();
  });

  it('opts back in without initializing PostHog twice', async () => {
    const analytics = await load('required');
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.setConsent({ statistik: true, heatmaps: false });

    expect(mocks.init).toHaveBeenCalledTimes(1);
    expect(mocks.optIn).toHaveBeenCalled();
  });

  it('follows the heatmaps choice while running', async () => {
    const analytics = await load('required');
    analytics.setConsent({ statistik: true, heatmaps: false });
    analytics.setConsent({ statistik: true, heatmaps: true });

    expect(mocks.setConfig).toHaveBeenCalledWith({ capture_heatmaps: true });
  });
});

describe('with consent none', () => {
  it('behaves as before and ignores setConsent', async () => {
    const analytics = await load('none');

    expect(mocks.init).toHaveBeenCalled();
    analytics.setConsent({ statistik: false, heatmaps: false });
    analytics.track('event', {}, ['posthog']);

    expect(mocks.capture).toHaveBeenCalled();
    expect(mocks.optOut).not.toHaveBeenCalled();
  });
});
