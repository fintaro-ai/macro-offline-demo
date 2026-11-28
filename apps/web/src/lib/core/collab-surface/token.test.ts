import { UrlRefusedError } from '@macro-inc/collaboration/websocket';
import { err, ok } from 'neverthrow';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createToken: vi.fn() }));
vi.mock('@service-storage/client', () => ({
  storageServiceClient: {
    collabSurfaces: { createToken: mocks.createToken },
  },
}));
vi.mock('@core/signal/token', () => ({ isTokenExpired: () => false }));

import { getCollabSurfaceToken, refreshCollabSurfaceToken } from './token';

beforeEach(() => vi.clearAllMocks());

it('mints for every reconnect instead of reusing the cached token', async () => {
  mocks.createToken.mockResolvedValueOnce(ok({ token: 'first' }));
  expect(await getCollabSurfaceToken('cached')).toBe('first');
  mocks.createToken.mockResolvedValueOnce(ok({ token: 'second' }));
  expect(await refreshCollabSurfaceToken('cached')).toBe('second');
});

it.each(['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'GONE'])(
  'stops a reconnect on %s',
  async (code) => {
    mocks.createToken.mockResolvedValue(err([{ code, message: code }]));
    await expect(refreshCollabSurfaceToken('refused')).rejects.toBeInstanceOf(
      UrlRefusedError
    );
  }
);

it.each(['NETWORK_ERROR', 'SERVER_ERROR', 'CONFLICT'])(
  'retries a reconnect after %s',
  async (code) => {
    mocks.createToken.mockResolvedValue(err([{ code, message: code }]));
    expect(await refreshCollabSurfaceToken('failing')).toBeUndefined();
  }
);
