import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@app/lib/analytics', () => ({ analytics: { posthog: {} } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** The flag is read at import, so each case loads the module under its env. */
async function load(storeLinks: 'true' | 'false') {
  vi.stubEnv('VITE_ENABLE_APP_STORE_QR_CODE', storeLinks);
  vi.resetModules();
  const { invoke } = await import('@tauri-apps/api/core');
  const link = await import('./native-update-link');
  vi.mocked(invoke).mockReset();
  return { invoke: vi.mocked(invoke), ...link };
}

describe('native update destination', () => {
  it('targets the production Android package using HTTPS', async () => {
    const { storeListingUrl } = await load('true');
    const url = new URL(storeListingUrl('android'));
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('play.google.com');
    expect(url.searchParams.get('id')).toBe('com.macro.workspace.mobile');
    expect(storeListingUrl('ios')).toContain('id6743133649');
  });

  it('keeps opener failures recoverable', async () => {
    const { invoke, openNativeUpdateLink, storeListingUrl } =
      await load('true');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    invoke
      .mockRejectedValueOnce(new Error('No handler'))
      .mockResolvedValueOnce(undefined);
    expect(await openNativeUpdateLink('android')).toBe(false);
    expect(await openNativeUpdateLink('android')).toBe(true);
    expect(invoke).toHaveBeenLastCalledWith('plugin:opener|open_url', {
      url: storeListingUrl('android'),
    });
    vi.restoreAllMocks();
  });

  it('never opens the upstream store when store links are disabled', async () => {
    const { invoke, openNativeUpdateLink } = await load('false');
    expect(await openNativeUpdateLink('ios')).toBe(false);
    expect(await openNativeUpdateLink('android')).toBe(false);
    expect(invoke).not.toHaveBeenCalled();
  });
});
