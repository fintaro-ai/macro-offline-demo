/** Why a diagram was not drawn, so the main thread can label its span. */
export type MermaidDrawReason =
  | 'unsupported_type'
  | 'forbidden_node'
  | 'too_complex'
  | 'load_failed'
  | 'error';

/** What the worker found out about one diagram. Strings only: no DOM crosses. */
export type MermaidDrawResult =
  | { ok: true; svg: string }
  | { ok: false; message: string; reason: MermaidDrawReason };

export type MermaidWorkerRequest = { id: number; source: string };

export type MermaidWorkerResponse = {
  id: number;
  result: MermaidDrawResult;
  /** Time the worker spent on the job, from receipt to answer. */
  workerMs: number;
};

/** The part of `Worker` the client uses, so a test can stand in for it. */
export type MermaidWorkerPort = {
  postMessage(message: MermaidWorkerRequest): void;
  terminate(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onmessageerror: ((event: unknown) => void) | null;
};
