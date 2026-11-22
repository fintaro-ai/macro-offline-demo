import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  job: vi.fn(),
  socket: { readyState: 1 },
}));
vi.mock('@service-storage/websocket', () => ({
  createWebSocketJob: mocks.job,
  storageWS: mocks.socket,
}));
vi.mock('@service-storage/util/fetchBinary', () => ({ fetchBinary: vi.fn() }));
vi.mock('@core/constant/allBlocks', () => ({
  blockAcceptedFileExtensionToMimeType: { pdf: 'application/pdf' },
}));
vi.mock('@filesystem/file', () => ({ makeFile: vi.fn() }));

import { exportPdf } from './export';

const run = () => exportPdf({ documentId: 'doc', fileName: 'contract' });

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  mocks.socket.readyState = WebSocket.OPEN;
  mocks.job.mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
  vi.useRealTimers();
});

it.each([
  ['connecting', WebSocket.CONNECTING],
  ['closed', WebSocket.CLOSED],
])('fails at once while the socket is %s', async (_, state) => {
  mocks.socket.readyState = state;

  const outcome = run().then(
    () => 'resolved',
    () => 'rejected'
  );
  await vi.advanceTimersByTimeAsync(0);

  await expect(Promise.race([outcome, 'pending'])).resolves.toBe('rejected');
  expect(mocks.job).not.toHaveBeenCalled();
});

it('gives up when the server never answers', async () => {
  const outcome = run().then(
    () => 'resolved',
    () => 'rejected'
  );
  await vi.advanceTimersByTimeAsync(60_000);

  await expect(Promise.race([outcome, 'pending'])).resolves.toBe('rejected');
});

it('passes a finished export through', async () => {
  mocks.job.mockResolvedValue('file');

  await expect(run()).resolves.toBe('file');
  expect(vi.getTimerCount()).toBe(0);
});
