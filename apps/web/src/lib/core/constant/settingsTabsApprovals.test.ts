import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { settingsSlugToTab, useSettingsTabs } from './settingsTabsConfig';

const approvals = vi.hoisted(() => ({ enabled: true }));

vi.mock('./featureFlags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./featureFlags')>()),
  enableDemoApprovals: {
    get enabled() {
      return approvals.enabled;
    },
  },
}));
vi.mock('@app/lib/analytics/posthog', () => ({
  useFeatureFlag: () => () => ({ enabled: false }),
}));
vi.mock('../context/user', () => ({
  useHasPermission: () => () => false,
  useEmail: () => () => undefined,
  useUserId: () => () => undefined,
}));

let dispose: () => void;
afterEach(() => {
  dispose?.();
  approvals.enabled = true;
});

describe('Approvals settings tab', () => {
  // The page is on for every demo build, plain link included, and does not
  // follow the SyncLogin demo-tools flag (a shared link must open anywhere).
  it.each([true, false])('is listed in Personal when enabled=%s', (enabled) => {
    approvals.enabled = enabled;
    const tabs = createRoot((cleanup) => {
      dispose = cleanup;
      return useSettingsTabs();
    });
    expect(tabs.isAvailable('SyncLogin Approvals')).toBe(enabled);
    expect(
      tabs.flatTabs().some((item) => item.tab === 'SyncLogin Approvals')
    ).toBe(enabled);
    expect(tabs.isAvailable('SyncLogin')).toBe(false);
  });

  it('keeps its shareable slug', () => {
    expect(settingsSlugToTab('synclogin-approvals')).toBe(
      'SyncLogin Approvals'
    );
  });
});
