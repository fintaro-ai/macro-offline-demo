// One Branding Studio state for the whole demo: the studio and the demo
// shell (start dialog, demo panel) both switch kits through it. Mounted in
// `routes/Root.tsx` in demo builds only.
import { createEffect, type JSX, on } from 'solid-js';
import { followDemoKit } from '../settings/state';
import { BrandStudioProvider, useBrandStudio } from './engine/store';
import { defaultPresetKit, loadPresets } from './presets';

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
  return (
    <BrandStudioProvider presets={loadPresets} defaultKit={defaultPresetKit()}>
      <FollowKitDemoChoice />
      {props.children}
    </BrandStudioProvider>
  );
}
