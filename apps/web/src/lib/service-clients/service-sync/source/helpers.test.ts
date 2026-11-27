import { ThrownResultError } from '@core/util/result';
import {
  UrlRefusedError,
  type UrlResolver,
  WebsocketBuilder,
  WebsocketConnectionState,
} from '@macro-inc/collaboration/websocket';
import { createWebsocketStateSignal } from '@macro-inc/collaboration/websocket/solid/state-signal';
import { NOOP_SPAN } from '@macro-inc/observability';
import { err } from 'neverthrow';
import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createPermissionToken: vi.fn(),
  socket: vi.fn<(resolver: UrlResolver) => object>(() => ({
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })),
  isFeatureEnabled: vi.fn(() => false),
  currentQueryAccount:
    vi.fn<() => { userId: string; session: number } | undefined>(),
}));
vi.mock('@queries/auth/account-scope', () => ({
  currentQueryAccount: mocks.currentQueryAccount,
}));
vi.mock('@macro-inc/collaboration/sync-service/socket', () => ({
  createSyncSocket: mocks.socket,
}));
vi.mock('@core/constant/servers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/constant/servers')>()),
  SYNC_SERVICE_HOSTS: { ws: 'wss://sync.test' },
}));
vi.mock('@core/constant/featureFlags', () => ({
  syncViaGateway: { key: 'sync-via-gateway', override: undefined },
  isFeatureEnabled: mocks.isFeatureEnabled,
}));
vi.mock('../websocket-url', () => ({
  resolveSyncRouterWsUrl: () => 'ws://dss.test/sync/ws',
}));
vi.mock('@service-storage/client', () => ({
  storageServiceClient: {
    permissionsTokens: { createPermissionToken: mocks.createPermissionToken },
  },
}));

import {
  createSyncServiceSocket,
  createSyncServiceSource,
  createTokenRefreshingSocket,
} from './helpers';

function resolveUrl() {
  const resolver = mocks.socket.mock.calls.at(-1)![0];
  if (typeof resolver !== 'function')
    throw new Error('Expected lazy URL resolver');
  return resolver();
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentQueryAccount.mockReset();
  mocks.isFeatureEnabled.mockReturnValue(false);
});

it('uses the scoped document token without an account when DSS sync is enabled', async () => {
  mocks.isFeatureEnabled.mockReturnValue(true);
  const dispose = createRoot((dispose) => {
    createSyncServiceSource('document', 'public-view-token');
    return dispose;
  });
  try {
    expect(await resolveUrl()).toBe(
      'wss://sync.test/document/document/connect?token=public-view-token'
    );
  } finally {
    dispose();
  }
});

describe('deferred document authorization', () => {
  it('reports failed authorization as disconnected rather than waiting for a nonexistent close event', async () => {
    const { ws, state, dispose } = createRoot((dispose) => {
      const ws = new WebsocketBuilder(async () => {
        throw new Error('Offline');
      }).build();
      return { ws, state: createWebsocketStateSignal(ws), dispose };
    });
    try {
      await vi.waitFor(() =>
        expect(state()).toBe(WebsocketConnectionState.Closed)
      );
    } finally {
      ws.close();
      dispose();
    }
  });

  it('never connects without fresh authority or falls back to a previously fetched token', async () => {
    const getToken = vi
      .fn<() => Promise<string | undefined>>()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce('fresh-token')
      .mockResolvedValueOnce(undefined);
    createTokenRefreshingSocket('doc', undefined, getToken);
    await expect(resolveUrl()).rejects.toThrow('Offline');
    expect(new URL(await resolveUrl()).searchParams.get('token')).toBe(
      'fresh-token'
    );
    await expect(resolveUrl()).rejects.toThrow('Unable to authorize');
    expect(getToken).toHaveBeenCalledTimes(3);
  });

  it('does not use a supplied initial token for a session-bound source', async () => {
    const getToken = vi.fn(async () => 'authorized-token');
    createSyncServiceSocket('doc', 'stale-token', {
      getToken,
      isCurrent: () => true,
      canWrite: () => true,
      onInvalidated: () => () => {},
    });
    expect(new URL(await resolveUrl()).searchParams.get('token')).toBe(
      'authorized-token'
    );
    expect(getToken).toHaveBeenCalledOnce();
  });

  it('preserves the existing initial-token path for other callers', async () => {
    const getToken = vi
      .fn<() => Promise<string | undefined>>()
      .mockResolvedValue(undefined);
    createTokenRefreshingSocket('doc', 'initial-token', getToken);
    expect(new URL(await resolveUrl()).searchParams.get('token')).toBe(
      'initial-token'
    );
    expect(getToken).not.toHaveBeenCalled();
    expect(new URL(await resolveUrl()).searchParams.get('token')).toBe(
      'initial-token'
    );
    expect(getToken).toHaveBeenCalledOnce();
  });
});

it('uses the supplied load context for initial and renewed document sockets', async () => {
  const parent = {
    ...NOOP_SPAN,
    traceparent: () =>
      '00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01',
  };
  createSyncServiceSocket(
    'document',
    undefined,
    {
      isCurrent: () => true,
      canWrite: () => true,
      getToken: async () => 'fresh',
      onInvalidated: () => () => {},
    },
    parent
  );
  expect(await resolveUrl()).toContain(
    '&traceparent=00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01'
  );
  expect(await resolveUrl()).toContain(
    '&traceparent=00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01'
  );
});

describe('refused document authorization', () => {
  const refusals = ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'GONE'] as const;
  const failures = [
    'NETWORK_ERROR',
    'SERVER_ERROR',
    'HTTP_ERROR',
    'CONFLICT',
  ] as const;

  it.each(refusals)(
    'stops on %s without reusing the initial token',
    async (code) => {
      mocks.createPermissionToken.mockResolvedValue(
        err([{ code, message: code }])
      );
      createSyncServiceSocket('doc', 'initial-token');
      await resolveUrl();
      await expect(resolveUrl()).rejects.toBeInstanceOf(UrlRefusedError);
    }
  );

  it.each(failures)(
    'keeps the signed-in initial token through %s',
    async (code) => {
      mocks.currentQueryAccount.mockReturnValue({ userId: 'user', session: 1 });
      mocks.createPermissionToken.mockResolvedValue(
        err([{ code, message: code }])
      );
      createSyncServiceSocket('doc', 'initial-token');
      await resolveUrl();
      expect(new URL(await resolveUrl()).searchParams.get('token')).toBe(
        'initial-token'
      );
    }
  );

  it.each(failures)('requires a fresh public token after %s', async (code) => {
    mocks.createPermissionToken.mockResolvedValue(
      err([{ code, message: code }])
    );
    createSyncServiceSocket('doc', 'public-view-token');
    await resolveUrl();
    await expect(resolveUrl()).rejects.toThrow('Unable to authorize');
  });

  const authorization = (code: string) => ({
    isCurrent: () => true,
    canWrite: () => true,
    onInvalidated: () => () => {},
    getToken: async (): Promise<string> => {
      throw new ThrownResultError([{ code, message: code }]);
    },
  });

  it.each(refusals)('stops a session-bound source on %s', async (code) => {
    createSyncServiceSocket('doc', undefined, authorization(code));
    await expect(resolveUrl()).rejects.toBeInstanceOf(UrlRefusedError);
  });

  it.each(failures)('retries a session-bound source after %s', async (code) => {
    createSyncServiceSocket('doc', undefined, authorization(code));
    await expect(resolveUrl()).rejects.toBeInstanceOf(ThrownResultError);
  });
});
