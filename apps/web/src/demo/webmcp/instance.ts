/**
 * The page's WebMCP runtime, once `installWebMcp` created it. Reactive, so
 * the demo controls draw their section when it arrives.
 */
import { createSignal } from 'solid-js';
import type { WebMcp } from './runtime';

const [instance, setInstance] = createSignal<WebMcp | undefined>();

/** The runtime, or undefined before the demo has loaded. */
export const webMcp = instance;

export function setWebMcp(next: WebMcp | undefined): void {
  setInstance(next);
}
