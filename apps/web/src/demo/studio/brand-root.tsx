// One Branding Studio state for the whole demo: the studio and the demo
// shell (start dialog, demo panel) both switch kits through it. Mounted in
// `routes/Root.tsx` in demo builds only.
import type { JSX } from 'solid-js';
import { BrandStudioProvider } from './engine/store';
import { defaultPresetKit, loadPresets } from './presets';

export function DemoBrandRoot(props: { children: JSX.Element }) {
  return (
    <BrandStudioProvider presets={loadPresets} defaultKit={defaultPresetKit()}>
      {props.children}
    </BrandStudioProvider>
  );
}
