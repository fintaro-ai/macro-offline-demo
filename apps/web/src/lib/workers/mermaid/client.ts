/**
 * @file Runs one diagram at a time in a dedicated worker and ends the worker
 * when a job takes longer than `MERMAID_RENDER_TIMEOUT_MS` or is replaced. A
 * worker that is ended is dropped, and the next job gets a fresh one, so no
 * diagram, however slow to lay out, can hold the main thread or the next job.
 */
import type {
  MermaidDrawResult,
  MermaidWorkerPort,
  MermaidWorkerRequest,
  MermaidWorkerResponse,
} from './protocol';

/** Time a job may take, from its start (worker start and renderer load included). */
export const MERMAID_RENDER_TIMEOUT_MS = 5000;

export type MermaidRunOutcome =
  | { kind: 'done'; result: MermaidDrawResult; workerMs: number }
  | { kind: 'timeout' }
  | { kind: 'crashed' }
  | { kind: 'aborted' };

/** Call from a render only; importing this module starts no worker. */
function createMermaidWorker(): MermaidWorkerPort {
  return new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as MermaidWorkerPort;
}

let makeWorker: () => MermaidWorkerPort = createMermaidWorker;

/** A test replaces the worker; no argument restores the real one. */
export function setMermaidWorkerFactory(
  factory: (() => MermaidWorkerPort) | undefined
): void {
  discardIdleWorker();
  makeWorker = factory ?? createMermaidWorker;
}

/** The worker that finished its last job and may take the next. */
let idle: MermaidWorkerPort | undefined;
let nextJobId = 0;

function discardIdleWorker(): void {
  idle?.terminate();
  idle = undefined;
}

function isResponse(data: unknown, id: number): data is MermaidWorkerResponse {
  if (typeof data !== 'object' || data === null) return false;
  const response = data as Partial<MermaidWorkerResponse>;
  const result = response.result;
  return (
    response.id === id &&
    typeof result === 'object' &&
    result !== null &&
    typeof result.ok === 'boolean' &&
    typeof (result.ok ? result.svg : result.message) === 'string'
  );
}

/**
 * Draws `source` in the worker. Resolves with what happened and never
 * rejects: a result, the time limit, a crashed worker, or the abort of
 * `signal`. In every case but a result the worker is ended.
 */
export function runMermaidWorker(
  source: string,
  signal?: AbortSignal,
  timeoutMs = MERMAID_RENDER_TIMEOUT_MS
): Promise<MermaidRunOutcome> {
  if (signal?.aborted) return Promise.resolve({ kind: 'aborted' });
  let worker: MermaidWorkerPort;
  try {
    worker = idle ?? makeWorker();
  } catch {
    return Promise.resolve({ kind: 'crashed' });
  }
  idle = undefined;
  const id = ++nextJobId;
  return new Promise<MermaidRunOutcome>((resolve) => {
    let settled = false;
    const finish = (outcome: MermaidRunOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      const reusable =
        outcome.kind === 'done' &&
        !(
          outcome.result.ok === false && outcome.result.reason === 'load_failed'
        );
      if (reusable) {
        idle = worker;
        // A worker that dies while idle is not handed the next job.
        worker.onerror = () => {
          if (idle === worker) idle = undefined;
          worker.terminate();
        };
      } else {
        worker.terminate();
      }
      resolve(outcome);
    };
    const onAbort = () => finish({ kind: 'aborted' });
    const timer = setTimeout(() => finish({ kind: 'timeout' }), timeoutMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    worker.onmessage = (event) => {
      if (!isResponse(event.data, id)) {
        // An answer for another job, or one that is not an answer at all.
        if (
          typeof event.data === 'object' &&
          event.data !== null &&
          (event.data as { id?: unknown }).id === id
        ) {
          finish({ kind: 'crashed' });
        }
        return;
      }
      finish({
        kind: 'done',
        result: event.data.result,
        workerMs: Number(event.data.workerMs) || 0,
      });
    };
    worker.onerror = () => finish({ kind: 'crashed' });
    worker.onmessageerror = () => finish({ kind: 'crashed' });
    try {
      const request: MermaidWorkerRequest = { id, source };
      worker.postMessage(request);
    } catch {
      finish({ kind: 'crashed' });
    }
  });
}
