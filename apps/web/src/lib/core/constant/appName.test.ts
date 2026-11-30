import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([
  [undefined, 'Macro'],
  ['  Example Workspace  ', 'Example Workspace'],
])(
  'resolves the product identity with VITE_APP_NAME=%s',
  async (name, expected) => {
    vi.stubEnv('VITE_APP_NAME', name);
    vi.resetModules();
    const { APP_NAME } = await import('./appName');
    expect(APP_NAME).toBe(expected);
  }
);
