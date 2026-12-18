// The demo shell's mount point: `routes/Root.tsx` renders it beside the
// router's root frame in demo builds only. The shell itself loads lazily and
// can never take the app down with it.
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import { lazy } from '@core/util/lazy';
import { ErrorBoundary, onCleanup, onMount, Show, Suspense } from 'solid-js';
import { registerLiveTogetherHotkey } from '../live-together/hotkey';
import { liveTogetherWanted } from '../live-together/request';
import { DEMO_PAGES } from '../mode';
import { type HotCornerMode, hotCornerMode } from './hot-corner';
import {
  DEMO_CLEAN_PARAM,
  DEMO_SHELL_PARAM,
  demoShellVisible,
} from './visibility';

const DemoShell = /* @__PURE__ */ lazy(() => import('./shell'));
// The house AI answers calls in every demo build, with or without `?demo-tools`.
const HouseAiCallsMount = /* @__PURE__ */ lazy(
  () => import('./house-ai-calls-mount')
);
const DemoHotCorner = /* @__PURE__ */ lazy(() => import('./hot-corner-button'));
// "Zusammen live" (`live-together/`): loads only once a link or entry point wants it.
const LiveTogetherMount = /* @__PURE__ */ lazy(
  () => import('../live-together/mount')
);

/**
 * The plain page's hot corner (`hot-corner.ts`): the Demo button when a mouse
 * enters the bottom right corner, or at rest in the GitHub Pages build
 * (`DEMO_PAGES`). Not on touch, not with the shell (it owns the button), not
 * with `?demo-clean`, not under automation unless `?demo-shell` asks.
 */
function hotCornerWanted(): HotCornerMode {
  const params = new URLSearchParams(location.search);
  return hotCornerMode(
    {
      touch: isTouchDevice(),
      automated: navigator.webdriver === true,
      clean: params.has(DEMO_CLEAN_PARAM),
      shellRequested: params.has(DEMO_SHELL_PARAM),
      shellVisible: demoShellVisible(),
    },
    DEMO_PAGES
  );
}

/**
 * Without the shell (the plain demo, `?demo-clean`, automation) Alt+Shift+D
 * (and the hot corner) still reaches the demo controls: it turns the demo's
 * tools on and opens the page again with them open. With the shell,
 * `shell.tsx` owns the key.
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
  onMount(() => onCleanup(registerLiveTogetherHotkey()));
  onMount(() => {
    if (demoShellVisible()) return;
    onCleanup(registerPlainLauncherHotkey());
  });
  return (
    <>
      <ErrorBoundary
        fallback={(error) => {
          console.error('[demo] the house AI calls failed', error);
          return null;
        }}
      >
        <Suspense>
          <HouseAiCallsMount />
        </Suspense>
      </ErrorBoundary>
      <Show when={liveTogetherWanted()}>
        <ErrorBoundary
          fallback={(error) => {
            console.error('[demo] live together failed', error);
            return null;
          }}
        >
          <Suspense>
            <LiveTogetherMount />
          </Suspense>
        </ErrorBoundary>
      </Show>
      <Show when={hotCornerWanted() !== 'off'}>
        <ErrorBoundary
          fallback={(error) => {
            console.error('[demo] the hot corner failed', error);
            return null;
          }}
        >
          <Suspense>
            <DemoHotCorner pinned={hotCornerWanted() === 'pinned'} />
          </Suspense>
        </ErrorBoundary>
      </Show>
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
    </>
  );
}
