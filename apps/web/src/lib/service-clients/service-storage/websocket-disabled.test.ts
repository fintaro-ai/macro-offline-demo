import { expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubEnv('VITE_ENABLE_STORAGE_WEBSOCKET', 'false'));
vi.mock('@app/lib/analytics', () => ({ analytics: {} }));
vi.mock('@core/constant/servers', () => ({
  SERVER_HOSTS: { 'websocket-service': 'wss://example.invalid/websocket' },
}));

import { createWebSocketJob, storageWS } from './websocket';

it('rejects jobs immediately and never sends on the socket', async () => {
  using send = vi.spyOn(storageWS, 'send');
  const job = createWebSocketJob({
    data: {},
    action: 'pdf_preprocess',
    processResult: async () => undefined,
    handleSuccess: async () => undefined,
  });
  expect(send).not.toHaveBeenCalled();
  await expect(job).rejects.toThrow('pdf_preprocess is not available');
});

it('does not reconnect when the browser comes online or the tab becomes visible', () => {
  using reconnect = vi
    .spyOn(storageWS, 'reconnectIfDisconnected')
    .mockImplementation(() => {});
  using _visibility = vi
    .spyOn(document, 'visibilityState', 'get')
    .mockReturnValue('visible');

  window.dispatchEvent(new Event('online'));
  document.dispatchEvent(new Event('visibilitychange'));

  expect(reconnect).not.toHaveBeenCalled();
});
