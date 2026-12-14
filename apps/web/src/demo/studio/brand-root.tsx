// One Branding Studio state for the whole demo: the studio and the demo
// shell (start dialog, demo panel) both switch kits through it. Mounted in
// `routes/Root.tsx` in demo builds only.
import { dismissBootShell } from '@components/app/boot-shell';
import { lazy } from '@core/util/lazy';
import { createEffect, ErrorBoundary, type JSX, on, onMount, Suspense } from 'solid-js';
import { followDemoKit } from '../settings/state';
import { BrandStudioProvider, useBrandStudio } from './engine/store';
import { loadPresets } from './presets';

const MeetingLive = /* @__PURE__ */ lazy(() => import('../meeting-live/meeting-live'));

/** A dedicated demo page. Never mount the router, call providers or tour behind it. */
function MeetingPage() {
  onMount(dismissBootShell);
  return (
    <ErrorBoundary
      fallback={(_, retry) => (
        <main class="fixed inset-0 grid place-items-center bg-panel text-ink">
          <button type="button" class="underline" onClick={retry}>
            Meeting Live · Erneut versuchen / Retry
          </button>
        </main>
      )}
    >
      <Suspense fallback={<div class="p-6 text-ink" role="status">Meeting Live …</div>}>
        <MeetingLive />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Hands the applied kit to the demo's settings, which apply its `demo`
 * choice unless the presenter switched parts by hand.
 */
function FollowKitDemoChoice() {
  const studio = useBrandStudio();
  createEffect(
    on(studio.activeKit, (kit) => followDemoKit({ id: kit.id, demo: kit.demo }))
  );
  return null;
}

export function DemoBrandRoot(props: { children: JSX.Element }) {
  if (new URLSearchParams(location.search).has('meeting-live')) {
    return <MeetingPage />;
  }

  return (
    <BrandStudioProvider presets={loadPresets}>
      <FollowKitDemoChoice />
      {props.children}
    </BrandStudioProvider>
  );
}
