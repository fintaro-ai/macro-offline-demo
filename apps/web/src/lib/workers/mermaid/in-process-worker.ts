/**
 * @file A stand-in for the render worker that draws in the calling thread, for
 * tests that mock the renderer. It answers like the real worker does, without
 * the DOM shim and the network lock.
 */
import { drawMermaid } from './draw';
import type { MermaidWorkerPort, MermaidWorkerRequest } from './protocol';

export class InProcessMermaidWorker implements MermaidWorkerPort {
  onmessage: MermaidWorkerPort['onmessage'] = null;
  onerror: MermaidWorkerPort['onerror'] = null;
  onmessageerror: MermaidWorkerPort['onmessageerror'] = null;
  terminated = false;

  postMessage({ id, source }: MermaidWorkerRequest): void {
    queueMicrotask(async () => {
      try {
        const result = await drawMermaid(source);
        if (this.terminated) return;
        this.onmessage?.({ data: { id, result, workerMs: 0 } });
      } catch (error) {
        this.onerror?.(error);
      }
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}
