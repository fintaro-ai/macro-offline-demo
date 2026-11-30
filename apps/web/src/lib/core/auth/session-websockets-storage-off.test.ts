import { createRoot, createSignal } from 'solid-js';
import { afterEach, expect, it, vi } from 'vitest';

// A self-host built with VITE_ENABLE_STORAGE_WEBSOCKET=false has no storage
// job backend: the session must never open (or retry) that socket.
const [authenticated, setAuthenticated] = createSignal<boolean | undefined>();
const [userId, setUserId] = createSignal<string | undefined>();
const sockets = vi.hoisted(() => ({
  gateway: { reconnect: vi.fn(), close: vi.fn(), buffer: { read: vi.fn() } },
  storage: { reconnect: vi.fn(), close: vi.fn() },
  activateGateway: vi.fn(() => vi.fn()),
  activateStorage: vi.fn(() => vi.fn()),
}));
vi.mock('@core/constant/featureFlags', () => ({
  ENABLE_STORAGE_WEBSOCKET: false,
}));
vi.mock('@core/util/hash', () => ({
  contentHash: vi.fn(async () => 'opaque-user-hash'),
}));
vi.mock('@macro-inc/observability', () => ({
  Telemetry: { anonymousSpan: () => ({ setAttr: vi.fn(), end: vi.fn() }) },
}));
vi.mock('@core/context/user', () => ({
  useIsAuthenticated: () => authenticated,
  useUserId: () => userId,
}));
vi.mock('@service-connection/websocket', () => ({
  ws: sockets.gateway,
  connectionGatewaySessionTelemetry: { activate: sockets.activateGateway },
}));
vi.mock('@service-storage/websocket', () => ({
  storageWS: sockets.storage,
  storageSessionTelemetry: { activate: sockets.activateStorage },
}));

import { useSessionWebsockets } from './session-websockets';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  setAuthenticated(undefined);
  setUserId(undefined);
  vi.clearAllMocks();
});

it('keeps the storage socket closed while the gateway still connects', () => {
  createRoot((cleanup) => {
    dispose = cleanup;
    useSessionWebsockets();
  });
  setUserId('alice');
  setAuthenticated(true);
  expect(sockets.gateway.reconnect).toHaveBeenCalledOnce();
  expect(sockets.storage.reconnect).not.toHaveBeenCalled();
  expect(sockets.activateStorage).not.toHaveBeenCalled();

  setUserId('bob');
  expect(sockets.gateway.close).toHaveBeenCalledOnce();
  expect(sockets.storage.close).not.toHaveBeenCalled();
});
