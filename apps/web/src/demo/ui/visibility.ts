/**
 * Whether the demo shell shows, and how other parts of the app reach it.
 * Kept free of app imports (`../tools` imports nothing): the app's root and
 * the phone's More menu import it in demo builds, and it must stay cheap for
 * them.
 */
import { DEMO_TOOLS } from '../tools';

/** URL parameters the shell reads (they stay in the URL, before the hash). */
export const DEMO_CLEAN_PARAM = 'demo-clean';
export const DEMO_SHELL_PARAM = 'demo-shell';

/**
 * Whether the shell (start dialog, demo controls, guide, live events, „Über
 * diese Demo“) shows in this page. It is one of the demo's tools: without
 * `?demo-tools` the page is macro main and nothing else, whatever else the
 * URL says. `?demo-clean` hides it for screenshots. Under automation it stays
 * hidden unless `?demo-shell` asks for it, so other suites see the plain app.
 */
export function demoShellVisible(): boolean {
  if (!DEMO_TOOLS) return false;
  const params = new URLSearchParams(location.search);
  if (params.has(DEMO_CLEAN_PARAM)) return false;
  return !navigator.webdriver || params.has(DEMO_SHELL_PARAM);
}

/** What another part of the app can ask the shell to open. */
export type DemoShellSurface =
  | 'panel'
  | 'guide'
  | 'about'
  | 'start'
  /** The Live-Agent panel (`agent/ui`). */
  | 'agent';

const OPEN_EVENT = 'macro-demo:shell-open';

/**
 * Asks the mounted shell to open a surface, e.g. from the phone's More
 * menu, which lives outside the shell's component tree.
 */
export function requestDemoShell(surface: DemoShellSurface): void {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: surface }));
}

const SURFACES: readonly DemoShellSurface[] = [
  'panel',
  'guide',
  'about',
  'start',
  'agent',
];

function isSurface(value: unknown): value is DemoShellSurface {
  return SURFACES.some((surface) => surface === value);
}

/** Listens for `requestDemoShell`; returns the unsubscribe function. */
export function onDemoShellRequest(
  listener: (surface: DemoShellSurface) => void
): () => void {
  const handle = (event: Event) => {
    const surface = event instanceof CustomEvent ? event.detail : undefined;
    if (isSurface(surface)) listener(surface);
  };
  window.addEventListener(OPEN_EVENT, handle);
  return () => window.removeEventListener(OPEN_EVENT, handle);
}
