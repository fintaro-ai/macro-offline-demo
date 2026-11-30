/**
 * @file Entry of the render worker: draws one diagram per message with a DOM
 * stand-in (`shim.ts`), after the renderer is loaded and the network is closed.
 * The main thread owns the time limit and ends this worker when it is hit.
 */
import { drawMermaid, LOAD_FAILED_MESSAGE, loadMermaid } from './draw';
import { lockNetwork } from './lockdown';
import type { MermaidWorkerRequest, MermaidWorkerResponse } from './protocol';
import { installDomShim } from './shim';

installDomShim(self);

// Started at once, so the first job does not wait for the first message.
async function prepare(): Promise<boolean> {
  try {
    await loadMermaid();
  } catch {
    return false;
  }
  lockNetwork(self);
  return true;
}
const ready = prepare();

self.onmessage = async (event: MessageEvent<MermaidWorkerRequest>) => {
  const { id, source } = event.data;
  const start = performance.now();
  const result = (await ready)
    ? await drawMermaid(source)
    : ({
        ok: false,
        message: LOAD_FAILED_MESSAGE,
        reason: 'load_failed',
      } as const);
  const response: MermaidWorkerResponse = {
    id,
    result,
    workerMs: Math.round(performance.now() - start),
  };
  self.postMessage(response);
};
