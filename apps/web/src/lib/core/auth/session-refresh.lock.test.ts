/** @vitest-environment node */
import { locks } from 'node:worker_threads';
import { ok } from 'neverthrow';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@service-auth/client', () => ({ clearStoredAuthTokens: vi.fn() }));
vi.mock('../util/safeFetch', () => ({ safeFetch: request }));
vi.mock('../mobile/native-network-status', () => ({
  getNativeNetworkAbortSignal: () => new AbortController().signal,
}));
vi.mock('@app/observability/perf-marks', () => ({ perfMark: () => {} }));
vi.mock('@core/constant/servers', () => ({
  SERVER_HOSTS: { 'auth-service': 'https://macro-test.servas.ai/auth' },
}));
vi.mock('@macro-inc/observability', () => ({
  Telemetry: {
    span: (_name: string, callback: (span: unknown) => unknown) =>
      callback({
        setAttr: () => {},
        error: () => {},
        run: (fn: () => unknown) => fn(),
      }),
  },
}));

beforeEach(() => {
  vi.resetModules();
  request.mockReset();
  vi.stubGlobal('navigator', { locks });
  vi.stubGlobal('location', { origin: 'https://macro-test.servas.ai' });
  vi.stubGlobal('document', {
    cookie:
      'macro-auth-next=1; __Host-macro_session_epoch=11111111-1111-4111-8111-111111111111',
    addEventListener() {},
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('independent tab modules send rotated cookies only after the origin lock is acquired', async () => {
  let cookie = 'first-cookie';
  const observed: string[] = [];
  const firstStarted = Promise.withResolvers<void>();
  const finishFirst = Promise.withResolvers<void>();
  request.mockImplementation(async () => {
    observed.push(cookie);
    if (observed.length === 1) {
      firstStarted.resolve();
      await finishFirst.promise;
      cookie = 'rotated-cookie';
    }
    return ok({});
  });
  const firstTab = await import('./session-refresh');
  const first = firstTab.fetchToken();
  await firstStarted.promise;
  vi.resetModules();
  const secondTab = await import('./session-refresh');
  const second = secondTab.fetchToken();
  const snapshot = await locks.query();
  expect(
    snapshot.pending?.some((lock) => lock.name === 'macro:session-refresh')
  ).toBe(true);
  expect(observed).toEqual(['first-cookie']);
  finishFirst.resolve();
  expect((await first).isOk()).toBe(true);
  expect((await second).isOk()).toBe(true);
  expect(observed).toEqual(['first-cookie', 'rotated-cookie']);
});

test('a queued refresh rechecks account generation before sending HTTP', async () => {
  const acquired = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const held = locks.request('macro:session-refresh', async () => {
    acquired.resolve();
    await release.promise;
  });
  await acquired.promise;
  const tab = await import('./session-refresh');
  const refreshing = tab.fetchToken();
  tab.unsetTokenPromise();
  release.resolve();
  await held;
  expect((await refreshing).isErr()).toBe(true);
  expect(request).not.toHaveBeenCalled();
});

test('waiting for a held lock is bounded without revoking session state', async () => {
  const acquired = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const held = locks.request('macro:session-refresh', async () => {
    acquired.resolve();
    await release.promise;
  });
  await acquired.promise;
  vi.useFakeTimers();
  const tab = await import('./session-refresh');
  const refreshing = tab.fetchToken();
  await vi.advanceTimersByTimeAsync(12_000);
  expect((await refreshing)._unsafeUnwrapErr()).toEqual([
    { code: 'NETWORK_ERROR', message: 'Authentication refresh timed out' },
  ]);
  expect(request).not.toHaveBeenCalled();
  release.resolve();
  await held;
});

test('strict direct sessions fail closed without Web Locks; legacy sessions keep their contract', async () => {
  vi.stubGlobal('navigator', {});
  const tab = await import('./session-refresh');
  expect((await tab.fetchToken())._unsafeUnwrapErr()[0]?.message).toContain(
    'Web Locks'
  );
  expect(request).not.toHaveBeenCalled();
  vi.stubGlobal('location', { origin: 'https://legacy.example' });
  request.mockResolvedValue(ok({}));
  expect((await tab.fetchToken()).isOk()).toBe(true);
  expect(request).toHaveBeenCalledOnce();
});

test('a queued old session cannot refresh after logout and a later successful login', async () => {
  const acquired = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const held = locks.request('macro:session-refresh', async () => {
    acquired.resolve();
    await release.promise;
  });
  await acquired.promise;
  const tab = await import('./session-refresh');
  const oldRefresh = tab.fetchToken();
  document.cookie =
    'macro-auth-next=1; __Host-macro_session_epoch=22222222-2222-4222-8222-222222222222; __Host-macro_session_ending=1';
  // A subsequent successful callback establishes another epoch and clears ending.
  document.cookie =
    'macro-auth-next=1; __Host-macro_session_epoch=33333333-3333-4333-8333-333333333333';
  release.resolve();
  await held;
  expect((await oldRefresh).isErr()).toBe(true);
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValue(ok({}));
  expect((await tab.fetchToken()).isOk()).toBe(true);
  expect(request).toHaveBeenCalledOnce();
});

test('another tab ending the session prevents adoption of an in-flight refresh response', async () => {
  const started = Promise.withResolvers<void>();
  const response = Promise.withResolvers<ReturnType<typeof ok>>();
  request.mockImplementation(() => {
    started.resolve();
    return response.promise;
  });
  const tab = await import('./session-refresh');
  const refreshing = tab.fetchToken();
  await started.promise;
  document.cookie =
    'macro-auth-next=1; __Host-macro_session_epoch=22222222-2222-4222-8222-222222222222; __Host-macro_session_ending=1';
  response.resolve(ok(undefined));
  expect((await refreshing).isErr()).toBe(true);
  expect((await tab.ensureFreshSession()).isErr()).toBe(true);
  expect(request).toHaveBeenCalledOnce();
});

test('strict canary refresh requires the new server session metadata', async () => {
  document.cookie = 'macro-auth-next=1';
  request.mockResolvedValue(ok({}));
  const tab = await import('./session-refresh');
  expect((await tab.fetchToken()).isErr()).toBe(true);
  expect(request).not.toHaveBeenCalled();
});
