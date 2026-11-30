// The demo shell's mount point: `routes/Root.tsx` renders it beside the
// router's root frame in demo builds only. The shell itself loads lazily and
// can never take the app down with it.
import { lazy } from '@core/util/lazy';
import { ErrorBoundary, Show, Suspense } from 'solid-js';
import { demoShellVisible } from './visibility';

const DemoShell = /* @__PURE__ */ lazy(() => import('./shell'));

export function DemoShellMount() {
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
