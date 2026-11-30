import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MERMAID_RENDER_TIMEOUT_MS,
  runMermaidWorker,
  setMermaidWorkerFactory,
} from './client';
import type { MermaidWorkerPort } from './protocol';

function fakeWorker() {
  const worker = {
    terminate: vi.fn(),
    postMessage: vi.fn(),
    onmessage: null as MermaidWorkerPort['onmessage'],
    onerror: null as MermaidWorkerPort['onerror'],
    onmessageerror: null as MermaidWorkerPort['onmessageerror'],
  };
  return worker;
}

const answer = (worker: ReturnType<typeof fakeWorker>, data: unknown) =>
  worker.onmessage?.({ data });
const sentId = (worker: ReturnType<typeof fakeWorker>) => {
  const request = worker.postMessage.mock.calls.at(-1)?.[0] as
    | { id: number }
    | undefined;
  return request?.id ?? -1;
};

describe('runMermaidWorker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    setMermaidWorkerFactory(undefined);
  });

  it('has a fixed limit of five seconds', () => {
    expect(MERMAID_RENDER_TIMEOUT_MS).toBe(5000);
  });

  it('ends a worker that never answers at the limit, not before', async () => {
    const worker = fakeWorker();
    setMermaidWorkerFactory(() => worker);
    const run = runMermaidWorker('graph TD');
    await vi.advanceTimersByTimeAsync(MERMAID_RENDER_TIMEOUT_MS - 1);
    expect(worker.terminate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(await run).toEqual({ kind: 'timeout' });
  });

  it('returns the result and keeps the worker for the next job', async () => {
    const worker = fakeWorker();
    const factory = vi.fn(() => worker);
    setMermaidWorkerFactory(factory);
    const first = runMermaidWorker('graph TD');
    answer(worker, {
      id: sentId(worker),
      workerMs: 7,
      result: { ok: true, svg: '<svg/>' },
    });
    expect(await first).toEqual({
      kind: 'done',
      workerMs: 7,
      result: { ok: true, svg: '<svg/>' },
    });
    const second = runMermaidWorker('graph TD');
    expect(factory).toHaveBeenCalledTimes(1);
    answer(worker, {
      id: sentId(worker),
      workerMs: 1,
      result: { ok: true, svg: '' },
    });
    await second;
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it('ends the worker and starts a fresh one after a time-out', async () => {
    const [stuck, fresh] = [fakeWorker(), fakeWorker()];
    const queue = [stuck, fresh];
    setMermaidWorkerFactory(() => queue.shift() as MermaidWorkerPort);
    const first = runMermaidWorker('graph TD');
    await vi.advanceTimersByTimeAsync(MERMAID_RENDER_TIMEOUT_MS);
    await first;
    const second = runMermaidWorker('graph TD');
    expect(fresh.postMessage).toHaveBeenCalledTimes(1);
    expect(stuck.postMessage).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MERMAID_RENDER_TIMEOUT_MS);
    expect(await second).toEqual({ kind: 'timeout' });
  });

  it('ignores a late answer from an ended worker', async () => {
    const worker = fakeWorker();
    setMermaidWorkerFactory(() => worker);
    const run = runMermaidWorker('graph TD');
    const id = sentId(worker);
    const handler = worker.onmessage;
    await vi.advanceTimersByTimeAsync(MERMAID_RENDER_TIMEOUT_MS);
    expect(await run).toEqual({ kind: 'timeout' });
    handler?.({ data: { id, workerMs: 1, result: { ok: true, svg: '' } } });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an error event', (w: ReturnType<typeof fakeWorker>) => w.onerror?.({})],
    [
      'an undecodable message',
      (w: ReturnType<typeof fakeWorker>) => w.onmessageerror?.({}),
    ],
    [
      'an answer of the wrong shape',
      (w: ReturnType<typeof fakeWorker>) =>
        answer(w, { id: sentId(w), result: { ok: true, svg: 42 } }),
    ],
  ])('reports a crash on %s and ends the worker', async (_name, fail) => {
    const worker = fakeWorker();
    setMermaidWorkerFactory(() => worker);
    const run = runMermaidWorker('graph TD');
    fail(worker);
    expect(await run).toEqual({ kind: 'crashed' });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('reports a crash when the job cannot be posted', async () => {
    const worker = fakeWorker();
    worker.postMessage.mockImplementation(() => {
      throw new Error('not cloneable');
    });
    setMermaidWorkerFactory(() => worker);
    expect(await runMermaidWorker('graph TD')).toEqual({ kind: 'crashed' });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('does not reuse a worker that could not load the renderer', async () => {
    const worker = fakeWorker();
    setMermaidWorkerFactory(() => worker);
    const run = runMermaidWorker('graph TD');
    answer(worker, {
      id: sentId(worker),
      workerMs: 1,
      result: { ok: false, message: 'x', reason: 'load_failed' },
    });
    await run;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('ends the worker when the signal aborts, and not for an aborted signal', async () => {
    const worker = fakeWorker();
    const factory = vi.fn(() => worker);
    setMermaidWorkerFactory(factory);
    const controller = new AbortController();
    const run = runMermaidWorker('graph TD', controller.signal);
    controller.abort();
    expect(await run).toEqual({ kind: 'aborted' });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(await runMermaidWorker('graph TD', controller.signal)).toEqual({
      kind: 'aborted',
    });
    expect(factory).toHaveBeenCalledTimes(1);
  });
});
