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
  vi.restoreAllMocks();
  document.head.innerHTML = '';
  localStorage.clear();
});

it('finishes starting when the browser cannot save updated CSP origins', async () => {
  localStorage.setItem(
    'macro.csp-origins.v1',
    JSON.stringify({
      connectOrigins: ['wss://old-calls.example.test'],
      mediaOrigins: [],
    })
  );
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage is full', 'QuotaExceededError');
  });

  const reload = vi.fn();
  const start = () =>
    installConnectMediaCsp(
      async () => ({
        connectOrigins: ['wss://new-calls.example.test'],
        mediaOrigins: [],
      }),
      () => ({
        appOrigin: 'https://app.example.test',
        connectHosts: [],
        mediaHosts: [],
        tauri: true,
      }),
      async () => [],
      reload
    );

  await start();
  if (reload.mock.calls.length > 0) {
    document.head.innerHTML = '';
    await start();
  }

  expect(reload.mock.calls.length).toBeLessThanOrEqual(1);
  expect(
    document.head.querySelector('[data-connect-media-csp]')
  ).not.toBeNull();
});

it('keeps the policy, skips the reload and warns when the cache can neither be written nor removed', async () => {
  localStorage.setItem(
    'macro.csp-origins.v1',
    JSON.stringify({
      connectOrigins: ['wss://old-calls.example.test'],
      mediaOrigins: [],
    })
  );
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage is full', 'QuotaExceededError');
  });
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new DOMException('Storage is blocked', 'SecurityError');
  });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

  const reload = vi.fn();
  await installConnectMediaCsp(
    async () => ({
      connectOrigins: ['wss://new-calls.example.test'],
      mediaOrigins: [],
    }),
    () => ({
      appOrigin: 'https://app.example.test',
      connectHosts: [],
      mediaHosts: [],
      tauri: true,
    }),
    async () => [],
    reload
  );

  expect(reload).not.toHaveBeenCalled();
  expect(warn).toHaveBeenCalled();
  expect(
    document.head.querySelector('[data-connect-media-csp]')
  ).not.toBeNull();
});

it('removes the stale cache and reloads once when only the write fails', async () => {
  localStorage.setItem(
    'macro.csp-origins.v1',
    JSON.stringify({
      connectOrigins: ['wss://old-calls.example.test'],
      mediaOrigins: [],
    })
  );
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage is full', 'QuotaExceededError');
  });

  const reload = vi.fn();
  await installConnectMediaCsp(
    async () => ({
      connectOrigins: ['wss://new-calls.example.test'],
      mediaOrigins: [],
    }),
    () => ({
      appOrigin: 'https://app.example.test',
      connectHosts: [],
      mediaHosts: [],
      tauri: true,
    }),
    async () => [],
    reload
  );

  expect(reload).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('macro.csp-origins.v1')).toBeNull();
});
