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

/**
 * Whether the phone's More menu offers its "Demo" row: with the demo shell,
 * and in the GitHub Pages build (`DEMO_PAGES`) also without `?demo-tools`,
 * where it opens the page again with the tools, as the desktop's Demo button
 * does. There, as for that button, `?demo-clean` hides it and under
 * automation only `?demo-shell` shows it.
 */
export function demoMoreRowShown(env: {
  shellVisible: boolean;
  pages: boolean;
  search: string;
  automated: boolean;
}): boolean {
  if (env.shellVisible) return true;
  if (!env.pages) return false;
  const params = new URLSearchParams(env.search);
  if (params.has(DEMO_CLEAN_PARAM)) return false;
  return !env.automated || params.has(DEMO_SHELL_PARAM);
}

/** What another part of the app can ask the shell to open. */
export type DemoShellSurface =
  | 'panel'
  /** The demo controls, closed when open (Alt+Shift+D from a kit's frame). */
  | 'panel-toggle'
  | 'guide'
  | 'about'
  | 'start'
  /** The Live-Agent panel (`agent/ui`). */
  | 'agent'
  /** The live agent's tutorial, at its overview. */
  | 'lesson';

const OPEN_EVENT = 'macro-demo:shell-open';

/**
 * How long a request waits for the shell to mount. The shell loads lazily (a
 * dev server takes many seconds), and a key pressed in a UI kit's frame can
 * reach the page before it: the request is kept and answered at mount,
 * instead of being dropped.
 */
export const SHELL_REQUEST_HOLD_MS = 60_000;

let held: { surface: DemoShellSurface; at: number } | undefined;
let shellListening = 0;

/**
 * Asks the mounted shell to open a surface, e.g. from the phone's More
 * menu, which lives outside the shell's component tree. While the shell has
 * not mounted yet the latest request is held for `SHELL_REQUEST_HOLD_MS`.
 */
export function requestDemoShell(
  surface: DemoShellSurface,
  now: number = Date.now()
): void {
  if (shellListening === 0) held = { surface, at: now };
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: surface }));
}

const SURFACES: readonly DemoShellSurface[] = [
  'panel',
  'panel-toggle',
  'guide',
  'about',
  'start',
  'agent',
  'lesson',
];

function isSurface(value: unknown): value is DemoShellSurface {
  return SURFACES.some((surface) => surface === value);
}

/**
 * Listens for `requestDemoShell`; returns the unsubscribe function. The shell
 * passes `holdsRequests` and gets the request made before it mounted.
 */
export function onDemoShellRequest(
  listener: (surface: DemoShellSurface) => void,
  options: { holdsRequests?: boolean; now?: number } = {}
): () => void {
  const handle = (event: Event) => {
    const surface = event instanceof CustomEvent ? event.detail : undefined;
    if (isSurface(surface)) listener(surface);
  };
  window.addEventListener(OPEN_EVENT, handle);
  if (options.holdsRequests) {
    shellListening += 1;
    const request = held;
    held = undefined;
    const now = options.now ?? Date.now();
    if (request && now - request.at <= SHELL_REQUEST_HOLD_MS) {
      listener(request.surface);
    }
  }
  return () => {
    window.removeEventListener(OPEN_EVENT, handle);
    if (options.holdsRequests) shellListening -= 1;
  };
}
