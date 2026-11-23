import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ current: 'web' }));

vi.mock('@app/lib/analytics', () => ({ analytics: { posthog: {} } }));
vi.mock('@app/lib/analytics/posthog', () => ({
  useFeatureFlag: () => () => ({ enabled: false }),
}));
vi.mock('../mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));
vi.mock('../context/user', () => ({
  useHasPermission: () => () => false,
  useEmail: () => () => undefined,
  useUserId: () => () => undefined,
}));
vi.mock('../util/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../util/platform')>()),
  isPlatform: (target: string) => target === platform.current,
  getNativeMobilePlatform: () =>
    ['ios', 'android'].includes(platform.current)
      ? platform.current
      : undefined,
}));

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function mobileAppTabs(host: string, env: string | undefined) {
  platform.current = host;
  vi.stubEnv('VITE_ENABLE_APP_STORE_QR_CODE', env);
  vi.resetModules();
  const { useSettingsTabs } = await import('./settingsTabsConfig');
  return createRoot((cleanup) => {
    dispose = cleanup;
    return useSettingsTabs();
  });
}

// The sidebar's "Get the mobile app" button and the Settings tab content both
// read `isAvailable('Mobile App')`, so this is the one gate for every web and
// desktop entry that leads to the upstream App Store and Google Play listings.
describe('Mobile App settings with store links', () => {
  it.each(['web', 'desktop'])(
    'is available on %s by default (upstream behavior)',
    async (host) => {
      const tabs = await mobileAppTabs(host, undefined);
      expect(tabs.isAvailable('Mobile App')).toBe(true);
      expect(tabs.flatTabs().some((item) => item.tab === 'Mobile App')).toBe(
        true
      );
    }
  );

  it.each(['web', 'desktop'])(
    'is hidden everywhere on %s when VITE_ENABLE_APP_STORE_QR_CODE=false',
    async (host) => {
      const tabs = await mobileAppTabs(host, 'false');
      expect(tabs.isAvailable('Mobile App')).toBe(false);
      expect(tabs.flatTabs().some((item) => item.tab === 'Mobile App')).toBe(
        false
      );
      expect(
        tabs
          .searchGroups()
          .some((group) => group.items.some((i) => i.tab === 'Mobile App'))
      ).toBe(false);
    }
  );

  it.each(['ios', 'android'])(
    'keeps the installed-version page on %s with the flag off',
    async (host) => {
      const tabs = await mobileAppTabs(host, 'false');
      expect(tabs.isAvailable('Mobile App')).toBe(true);
    }
  );
});
