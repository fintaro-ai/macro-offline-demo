import { SessionExpiredRedirect } from '@app/components/app/SessionExpiredRedirect';
import { createRoot, createSignal } from 'solid-js';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const effect = vi.hoisted(() => ({
  pending: (): boolean => false,
  unauthorized: true,
  confirm: vi.fn<() => Promise<boolean>>(),
  clear: vi.fn<() => Promise<void>>(),
  invalidate: vi.fn<() => Promise<void>>(),
  replace: vi.fn(),
}));
vi.mock('@app/constants/routerBase', () => ({ ROUTER_BASE: '/app' }));
vi.mock('@app/observability/reload', () => ({ reloadApp: vi.fn() }));
vi.mock('@core/auth/direct-oidc-session', () => ({
  isDirectOidcLogoutPending: () => effect.pending(),
}));
vi.mock('@core/auth/logout', () => ({ clearLocalAuthSession: effect.clear }));
vi.mock('@core/mobile/isNativeMobilePlatform', () => ({
  isNativeMobilePlatform: () => false,
}));
vi.mock('@core/util/fetchWithToken', () => ({
  confirmSessionExpired: effect.confirm,
}));
vi.mock('@core/util/platform', () => ({ isTauri: () => false }));
vi.mock('@core/util/result', () => ({
  thrownResultErrorHasCode: () => effect.unauthorized,
}));
vi.mock('@queries/auth/user-info', () => ({
  authKeys: { userInfo: { queryKey: ['auth', 'user-info'] } },
  invalidateUserInfo: effect.invalidate,
}));
vi.mock('@queries/client', () => ({
  queryClient: { getQueryState: () => ({ error: 'synthetic expiry' }) },
}));
vi.mock('@solidjs/router', () => ({
  useLocation: () => ({ search: '' }),
  useNavigate: () => vi.fn(),
  Navigate: () => null,
}));

let dispose: (() => void) | undefined;
let setPending: (value: boolean) => void;
function mountExpiry() {
  dispose = createRoot((dispose) => {
    SessionExpiredRedirect();
    return dispose;
  });
}

beforeEach(() => {
  [effect.pending, setPending] = createSignal(false);
  effect.unauthorized = true;
  effect.confirm.mockReset().mockResolvedValue(true);
  effect.clear.mockReset().mockResolvedValue(undefined);
  effect.invalidate.mockReset().mockResolvedValue(undefined);
  effect.replace.mockReset();
  vi.stubGlobal('window', {
    location: { search: '', replace: effect.replace },
  });
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.unstubAllGlobals();
});

test('expiry recovery cannot duplicate a deliberate logout cleanup', async () => {
  setPending(true);
  mountExpiry();
  await Promise.resolve();
  expect(effect.confirm).not.toHaveBeenCalled();
  expect(effect.clear).not.toHaveBeenCalled();
  expect(effect.replace).not.toHaveBeenCalled();
});

test('logout starting during expiry confirmation retains provider navigation', async () => {
  const confirmation = Promise.withResolvers<boolean>();
  effect.confirm.mockReturnValue(confirmation.promise);
  mountExpiry();
  setPending(true);
  confirmation.resolve(true);
  await confirmation.promise;
  await Promise.resolve();
  expect(effect.clear).not.toHaveBeenCalled();
  expect(effect.replace).not.toHaveBeenCalled();
});

test('logout starting during user-info invalidation prevents a second cleanup', async () => {
  const invalidating = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  effect.confirm.mockResolvedValue(false);
  effect.invalidate.mockImplementation(() => {
    started.resolve();
    return invalidating.promise;
  });
  mountExpiry();
  await started.promise;
  setPending(true);
  invalidating.resolve();
  await invalidating.promise;
  await Promise.resolve();
  expect(effect.clear).not.toHaveBeenCalled();
  expect(effect.replace).not.toHaveBeenCalled();
});

test('expiry cleanup already in flight cannot replace a later explicit logout', async () => {
  const clearing = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  effect.clear.mockImplementation(() => {
    started.resolve();
    return clearing.promise;
  });
  mountExpiry();
  await started.promise;
  setPending(true);
  clearing.resolve();
  await clearing.promise;
  await Promise.resolve();
  expect(effect.clear).toHaveBeenCalledTimes(1);
  expect(effect.replace).not.toHaveBeenCalled();
});

test('a real expiry without local logout still clears and reloads welcome', async () => {
  const replaced = Promise.withResolvers<void>();
  effect.replace.mockImplementation(() => replaced.resolve());
  mountExpiry();
  await replaced.promise;
  expect(effect.clear).toHaveBeenCalledExactlyOnceWith('session-expired');
  expect(effect.replace).toHaveBeenCalledExactlyOnceWith('/app/welcome');
});

test('a recovered session still refetches user info without clearing it', async () => {
  const invalidated = Promise.withResolvers<void>();
  effect.confirm.mockResolvedValue(false);
  effect.unauthorized = false;
  effect.invalidate.mockImplementation(async () => invalidated.resolve());
  mountExpiry();
  await invalidated.promise;
  await Promise.resolve();
  expect(effect.clear).not.toHaveBeenCalled();
  expect(effect.replace).not.toHaveBeenCalled();
});

test('failed logout ownership releases the mounted expiry recovery', async () => {
  const replaced = Promise.withResolvers<void>();
  effect.replace.mockImplementation(() => replaced.resolve());
  setPending(true);
  mountExpiry();
  expect(effect.confirm).not.toHaveBeenCalled();
  setPending(false);
  await replaced.promise;
  expect(effect.clear).toHaveBeenCalledExactlyOnceWith('session-expired');
  expect(effect.replace).toHaveBeenCalledExactlyOnceWith('/app/welcome');
});

test('an expiry attempt superseded by logout cannot resume after release', async () => {
  const old = Promise.withResolvers<boolean>();
  const replaced = Promise.withResolvers<void>();
  effect.confirm.mockReturnValueOnce(old.promise).mockResolvedValue(true);
  effect.replace.mockImplementation(() => replaced.resolve());
  mountExpiry();
  setPending(true);
  setPending(false);
  await replaced.promise;
  old.resolve(true);
  await old.promise;
  await Promise.resolve();
  expect(effect.clear).toHaveBeenCalledTimes(1);
  expect(effect.replace).toHaveBeenCalledTimes(1);
});
