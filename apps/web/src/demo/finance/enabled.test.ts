import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  localStorage.removeItem('macro-demo-tools');
  history.replaceState(null, '', '/');
});

it.each(['/', '/?demo-tools=off', '/?demo-tools'])(
  'registers the Finance destination in the offline demo at %s',
  async (url) => {
    vi.stubEnv('VITE_DEMO_MODE', 'true');
    vi.stubEnv('VITE_DEMO_FINANCE', undefined);
    history.replaceState(null, '', url);
    const { financeEnabled } = await import('./enabled');
    const { isMobileNavViewId } = await import(
      '@components/app/mobile/mobile-nav-views'
    );
    expect(financeEnabled).toBe(true);
    expect(isMobileNavViewId('finance')).toBe(true);
  }
);

it.each([
  { demo: 'false', finance: 'true' },
  { demo: 'true', finance: 'false' },
])('respects the build boundary with %o', async ({ demo, finance }) => {
  vi.stubEnv('VITE_DEMO_MODE', demo);
  vi.stubEnv('VITE_DEMO_FINANCE', finance);
  history.replaceState(null, '', '/?demo-tools');
  const { financeEnabled } = await import('./enabled');
  const { isMobileNavViewId } = await import(
    '@components/app/mobile/mobile-nav-views'
  );
  expect(financeEnabled).toBe(false);
  expect(isMobileNavViewId('finance')).toBe(false);
});
