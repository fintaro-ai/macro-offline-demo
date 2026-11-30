/** The ways a worker could reach the network, by global name. */
const NETWORK_GLOBALS = [
  'fetch',
  'XMLHttpRequest',
  'importScripts',
  'WebSocket',
  'EventSource',
] as const;

/**
 * Makes the worker's network entry points throw. Called once the renderer is
 * loaded: from then on, nothing a diagram makes the renderer do can fetch,
 * so an image or stylesheet URL in a diagram has no way out.
 */
export function lockNetwork(scope: object): void {
  const refuse = () => {
    throw new Error('The network is not available while drawing a diagram.');
  };
  for (const name of NETWORK_GLOBALS) {
    try {
      Object.defineProperty(scope, name, {
        value: refuse,
        writable: false,
        configurable: false,
      });
    } catch {
      // Already locked, or the engine does not let this one be replaced.
    }
  }
}
