// Where the sidebars (`sidebar-rail.tsx`, `single-sidebar.tsx`) put the live
// mark after the call button. It loads the button only once a session is
// wanted (`request.ts`), so a page that never asks loads nothing of it.
import { lazyNamed } from '@core/util/lazyNamed';
import { Show, Suspense } from 'solid-js';
import { liveTogetherWanted } from './request';

const LiveTogetherRailButton = lazyNamed(
  () => import('./rail-button'),
  'LiveTogetherRailButton'
);

export function LiveTogetherRailSlot() {
  return (
    <Show when={liveTogetherWanted()}>
      <Suspense>
        <LiveTogetherRailButton />
      </Suspense>
    </Show>
  );
}
