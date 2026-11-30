import { afterEach, expect, it, vi } from 'vitest';
import { installConnectMediaCsp } from './connect-media-csp';

vi.mock('@macro-inc/observability', () => ({
  Telemetry: {
    span: async (
      _name: string,
      run: (span: {
        setAttr: () => void;
        error: () => void;
      }) => Promise<unknown>
    ) => run({ setAttr: () => {}, error: () => {} }),
  },
}));

afterEach(() => {
  document.head.innerHTML = '';
  localStorage.clear();
  vi.useRealTimers();
});

it.each([
  { boot: 'first start', hasCache: false, runtimeHostDelay: 0 },
  { boot: 'cached start', hasCache: true, runtimeHostDelay: 3000 },
])(
  'installs a CSP in under eight seconds on $boot',
  async ({ hasCache, runtimeHostDelay }) => {
    vi.useFakeTimers();

    if (hasCache) {
      localStorage.setItem(
        'macro.csp-origins.v1',
        JSON.stringify({
          connectOrigins: ['wss://calls.example.test'],
          mediaOrigins: [],
        })
      );
    }

    const pending = installConnectMediaCsp(
      () => new Promise(() => {}),
      () => ({
        appOrigin: 'https://app.example.test',
        connectHosts: [],
        mediaHosts: [],
        tauri: true,
      }),
      () =>
        new Promise<readonly string[]>((resolve) => {
          setTimeout(() => resolve([]), runtimeHostDelay);
        })
    );

    try {
      await vi.advanceTimersByTimeAsync(7999);
      const policy = document.head.querySelector<HTMLMetaElement>(
        'meta[http-equiv="Content-Security-Policy"][data-connect-media-csp]'
      );
      expect(policy, 'CSP meta element at 7999 ms').not.toBeNull();
      expect(policy?.content).toContain('connect-src');
      expect(policy?.content).toContain('media-src');
    } finally {
      await vi.advanceTimersByTimeAsync(16000);
      await pending;
    }
  }
);
