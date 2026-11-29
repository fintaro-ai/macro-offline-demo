/**
 * The demo shell's own small state: whether the visitor has chosen how to
 * start, which guide chapters they have seen, and whether the shell shows at
 * all. Kept in localStorage under the demo's prefix, so restarts and locale
 * switches keep it; the shell's own reset clears it, so the start dialog
 * greets the next visitor again.
 */
import { z } from 'zod';
import { DEMO_STORAGE_PREFIX } from '../store/meta';

export const DEMO_SHELL_STORAGE_KEY = `${DEMO_STORAGE_PREFIX}shell`;

const shellStateSchema = z.object({
  /** The visitor chose how to start (or came through a start link). */
  started: z.boolean().catch(false),
  /** Guide chapter ids shown at least once. */
  guideSeen: z.array(z.string()).catch([]),
});

export type DemoShellState = z.infer<typeof shellStateSchema>;

const EMPTY_STATE: DemoShellState = { started: false, guideSeen: [] };

export function readShellState(): DemoShellState {
  try {
    const raw = localStorage.getItem(DEMO_SHELL_STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATE };
    const parsed = shellStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { ...EMPTY_STATE };
  } catch {
    return { ...EMPTY_STATE };
  }
}

export function writeShellState(patch: Partial<DemoShellState>): void {
  try {
    localStorage.setItem(
      DEMO_SHELL_STORAGE_KEY,
      JSON.stringify({ ...readShellState(), ...patch })
    );
  } catch {
    // Without storage the start dialog simply shows again next time.
  }
}

export function clearShellState(): void {
  try {
    localStorage.removeItem(DEMO_SHELL_STORAGE_KEY);
  } catch {
    // Nothing stored, nothing to clear.
  }
}

/** URL parameters the shell reads (they stay in the URL, before the hash). */
export const DEMO_CLEAN_PARAM = 'demo-clean';
export const DEMO_SHELL_PARAM = 'demo-shell';

/**
 * Whether the shell (start dialog, demo controls, guide) shows in this page:
 * `?demo-clean` hides it for screenshots; under automation it stays hidden
 * unless `?demo-shell` asks for it, so other suites see the plain app.
 */
export function demoShellVisible(): boolean {
  const params = new URLSearchParams(location.search);
  if (params.has(DEMO_CLEAN_PARAM)) return false;
  if (params.has(DEMO_SHELL_PARAM)) return true;
  return !navigator.webdriver;
}

/** The boot parameters that decide how the demo starts (`lifecycle.ts`). */
const START_PARAMS = ['demo-start', 'demo-reset', 'demo-locale'];

/**
 * Whether this page was opened with a start already chosen
 * (`?demo-start=…`, `?demo-reset`, `?demo-locale=…`): a shared link or a
 * test, which the start dialog must not second-guess. The installer removes
 * those parameters before the app runs, so read the document's navigation
 * entry, which keeps the URL it was requested with.
 */
export function openedWithStartChoice(): boolean {
  const [entry] = performance.getEntriesByType('navigation');
  if (!entry) return false;
  try {
    const params = new URL(entry.name).searchParams;
    return START_PARAMS.some((param) => params.has(param));
  } catch {
    return false;
  }
}

/** What another part of the app can ask the shell to open. */
export type DemoShellSurface = 'panel' | 'guide' | 'about' | 'start';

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
