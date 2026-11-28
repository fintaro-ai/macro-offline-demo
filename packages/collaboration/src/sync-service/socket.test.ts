import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { UrlRefusedError, type Websocket } from '../websocket';
import { createSyncSocket } from './socket';

describe('sync socket retries', () => {
  let socket: Websocket<any, any> | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    socket?.close();
    socket = undefined;
    vi.useRealTimers();
  });

  test('retries a long outage at the capped delay', async () => {
    const resolve = vi.fn(async (): Promise<string> => {
      throw new Error('Offline');
    });
    socket = createSyncSocket(resolve);
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    const afterOutage = resolve.mock.calls.length;
    expect(afterOutage).toBeGreaterThan(200);
    await vi.advanceTimersByTimeAsync(8_000);
    expect(resolve.mock.calls.length).toBe(afterOutage + 1);
  });

  test('stops when authorization is refused', async () => {
    const resolve = vi.fn(async (): Promise<string> => {
      throw new UrlRefusedError();
    });
    socket = createSyncSocket(resolve);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(resolve).toHaveBeenCalledOnce();

    socket.reconnectIfDisconnected();
    await vi.advanceTimersByTimeAsync(0);
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  test('keeps the limit of a caller with a fixed credential', async () => {
    const resolve = vi.fn(async (): Promise<string> => {
      throw new Error('Offline');
    });
    socket = createSyncSocket(resolve, 3);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(resolve).toHaveBeenCalledTimes(4);
  });
});
