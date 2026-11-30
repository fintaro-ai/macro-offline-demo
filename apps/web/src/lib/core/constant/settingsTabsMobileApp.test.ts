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

async function downloadsTabs(host: string, env: string | undefined) {
  platform.current = host;
  vi.stubEnv('VITE_ENABLE_APP_STORE_QR_CODE', env);
  vi.resetModules();
  const { useSettingsTabs } = await import('./settingsTabsConfig');
  return createRoot((cleanup) => {
    dispose = cleanup;
    return useSettingsTabs();
  });
}

// The Downloads page leads to the upstream App Store and Google Play listings
// through its phone-app QR code. In the desktop app that QR code is the whole
// page, so the flag hides the tab there; in a browser the page keeps its
// desktop installers and only the QR section goes (see Downloads.tsx).
describe('Downloads settings with store links', () => {
  it.each(['web', 'desktop'])(
    'is available on %s by default (upstream behavior)',
    async (host) => {
      const tabs = await downloadsTabs(host, undefined);
      expect(tabs.isAvailable('Downloads')).toBe(true);
      expect(tabs.flatTabs().some((item) => item.tab === 'Downloads')).toBe(
        true
      );
    }
  );

  it('keeps the installers in a browser when VITE_ENABLE_APP_STORE_QR_CODE=false', async () => {
    const tabs = await downloadsTabs('web', 'false');
    expect(tabs.isAvailable('Downloads')).toBe(true);
  });

  it('is hidden in the desktop app when VITE_ENABLE_APP_STORE_QR_CODE=false', async () => {
    const tabs = await downloadsTabs('desktop', 'false');
    expect(tabs.isAvailable('Downloads')).toBe(false);
    expect(tabs.flatTabs().some((item) => item.tab === 'Downloads')).toBe(
      false
    );
    expect(
      tabs
        .searchGroups()
        .some((group) => group.items.some((i) => i.tab === 'Downloads'))
    ).toBe(false);
  });
});
