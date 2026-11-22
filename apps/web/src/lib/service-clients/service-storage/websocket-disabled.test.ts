import { expect, it, vi } from 'vitest';

// With VITE_ENABLE_STORAGE_WEBSOCKET=false a job must fail at once so callers
// take their fallback instead of waiting for a reply that can never come.
vi.mock('@core/constant/featureFlags', () => ({
  ENABLE_STORAGE_WEBSOCKET: false,
}));
vi.mock('@core/constant/servers', () => ({
  SERVER_HOSTS: { 'websocket-service': 'wss://example.invalid/websocket' },
}));

import { createWebSocketJob, storageWS } from './websocket';

it('rejects jobs immediately and never sends on the socket', async () => {
  const send = vi.spyOn(storageWS, 'send');
  await expect(
    createWebSocketJob({
      data: {},
      action: 'pdf_export',
      processResult: async () => undefined,
      handleSuccess: async () => undefined,
    })
  ).rejects.toThrow('pdf_export is not available');
  expect(send).not.toHaveBeenCalled();
});
