import { afterEach, describe, expect, it, vi } from 'vitest';

// Both modules keep per-page state (the signal, this load's link): a fresh
// copy per test.
async function load() {
  vi.resetModules();
  const request = await import('./logo-request');
  const variant = await import('./logo-variant');
  return { ...request, ...variant };
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  history.replaceState(null, '', '/');
});

describe('demoLogoVariant', () => {
  it('follows another tab or frame through storage events', async () => {
    const { demoLogoVariant, DEMO_LOGO_STORAGE_KEY } = await load();
    expect(demoLogoVariant()).toBe('workspace');

    localStorage.setItem(DEMO_LOGO_STORAGE_KEY, 'classic');
    window.dispatchEvent(
      new StorageEvent('storage', { key: DEMO_LOGO_STORAGE_KEY })
    );
    expect(demoLogoVariant()).toBe('classic');

    // Another tab's reset clears the whole storage (`key: null`).
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(demoLogoVariant()).toBe('workspace');
  });

  it("ignores other keys' storage events", async () => {
    const { demoLogoVariant, DEMO_LOGO_STORAGE_KEY } = await load();
    expect(demoLogoVariant()).toBe('workspace');
    localStorage.setItem(DEMO_LOGO_STORAGE_KEY, 'classic');
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'macro-demo:other' })
    );
    expect(demoLogoVariant()).toBe('workspace');
  });

  it("keeps this load's link when storage is unavailable", async () => {
    const { applyLogoBootParam, bootLogoVariant, demoLogoVariant } =
      await load();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    history.replaceState(null, '', '/?demo-logo=classic#/mail');

    applyLogoBootParam();

    expect(bootLogoVariant()).toBe('classic');
    expect(demoLogoVariant()).toBe('classic');
    expect(location.search).toBe('?demo-logo=classic');
  });
});
