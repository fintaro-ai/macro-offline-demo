import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([undefined, 'Upstream label'])(
  'keeps the product identity with VITE_APP_NAME=%s',
  async (name) => {
    vi.stubEnv('VITE_APP_NAME', name);
    vi.resetModules();
    const { APP_NAME } = await import('./appName');
    expect(APP_NAME).toBe('Fintaro Workspace');
  }
);
