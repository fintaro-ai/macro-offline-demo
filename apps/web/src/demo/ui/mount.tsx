// The demo shell's mount point: `routes/Root.tsx` renders it beside the
// router's root frame in demo builds only. The shell itself loads lazily and
// can never take the app down with it.
import { fireAndForget } from '@core/util/fireAndForget';
import { lazy } from '@core/util/lazy';
import { ErrorBoundary, onCleanup, onMount, Show, Suspense } from 'solid-js';
import { demoShellVisible } from './visibility';

const DemoShell = /* @__PURE__ */ lazy(() => import('./shell'));

/**
 * Without the shell (the plain demo, `?demo-clean`, automation) Alt+Shift+D
 * still reaches the demo controls: it turns the demo's tools on and opens
 * the page again with them open. With the shell, `shell.tsx` owns the key.
 */
function registerPlainLauncherHotkey(): () => void {
  let dispose: (() => void) | undefined;
  let disposed = false;
  const load = async () => {
    const launcher = await import('./launcher-hotkey');
    if (disposed) return;
    dispose = launcher.registerDemoLauncherHotkey(
      launcher.openDemoToolsPage
    ).dispose;
  };
  fireAndForget(load(), 'demo-launcher-hotkey');
  return () => {
    disposed = true;
    dispose?.();
  };
}

export function DemoShellMount() {
  onMount(() => {
    if (demoShellVisible()) return;
    onCleanup(registerPlainLauncherHotkey());
  });
  return (
    <Show when={demoShellVisible()}>
      <ErrorBoundary
        fallback={(error) => {
          console.error('[demo] the demo shell failed', error);
          return null;
        }}
      >
        <Suspense>
          <DemoShell />
        </Suspense>
      </ErrorBoundary>
    </Show>
  );
}
