import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  job: vi.fn(),
  socket: { readyState: 1 },
  cached: vi.fn(),
}));
vi.mock('@service-storage/websocket', () => ({
  createWebSocketJob: mocks.job,
  storageWS: mocks.socket,
}));
vi.mock('@service-storage/client', () => ({
  storageServiceClient: {
    getDocumentProcessingResult: mocks.cached,
    getJobProcessingResult: vi.fn(),
  },
}));

import { preprocess } from './preprocess';

const run = () => preprocess({ documentId: 'doc', documentVersionId: 3 });
const outcomeOf = (promise: Promise<unknown>) =>
  promise.then((value) => ({ value }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  mocks.socket.readyState = WebSocket.OPEN;
  mocks.cached.mockResolvedValue({ isOk: () => false });
  mocks.job.mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
  vi.useRealTimers();
});

it('uses the stored result without a job', async () => {
  const stored = { overlays: [] };
  mocks.cached.mockResolvedValue({
    isOk: () => true,
    value: { preprocess: stored },
  });

  await expect(run()).resolves.toBe(stored);
  expect(mocks.job).not.toHaveBeenCalled();
});

it.each([
  ['connecting', WebSocket.CONNECTING],
  ['closed', WebSocket.CLOSED],
])(
  'opens the PDF without preprocessing while the socket is %s',
  async (_, state) => {
    mocks.socket.readyState = state;

    const outcome = outcomeOf(run());
    await vi.advanceTimersByTimeAsync(0);

    await expect(Promise.race([outcome, 'pending'])).resolves.toEqual({
      value: undefined,
    });
    expect(mocks.job).not.toHaveBeenCalled();
  }
);

it('opens the PDF without preprocessing when the job never answers', async () => {
  const outcome = outcomeOf(run());
  await vi.advanceTimersByTimeAsync(60_000);

  await expect(Promise.race([outcome, 'pending'])).resolves.toEqual({
    value: undefined,
  });
});

it('passes a finished job through', async () => {
  const fresh = { overlays: [{ id: 'o' }] };
  mocks.job.mockResolvedValue(fresh);

  await expect(run()).resolves.toBe(fresh);
});
