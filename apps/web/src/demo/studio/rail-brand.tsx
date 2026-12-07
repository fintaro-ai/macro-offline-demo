// The collapsed rail's expand button (`components/app/sidebar-next/sidebar-rail.tsx`)
// in a Branding Studio kit with the `workspace` logo variant
// (`engine/logo-request.ts`): at rest it shows the kit's mark, so the
// collapsed sidebar still carries the brand; on hover or keyboard focus the
// sidebar icon (`children`) comes back. Touch screens, which cannot hover,
// always show the icon, so the button reads as a control. Same size as the
// icon's slot, so the rail's fit count does not change. Under Original Macro, and with the
// `classic` variant, it renders only the icon.
import { type JSX, Show } from 'solid-js';
import BrandMark from './engine/brand-mark';
import { appliedIdentity } from './engine/identity';
import { demoLogoVariant } from './engine/logo-variant';

export default function RailBrandGlyph(props: { children: JSX.Element }) {
  return (
    <Show
      when={appliedIdentity() && demoLogoVariant() === 'workspace'}
      fallback={props.children}
    >
      <BrandMark
        aria-hidden="true"
        data-ui="rail-brand-mark"
        class="size-[calc(var(--rail-button-size)-0.75rem)] text-ink touch:hidden [button:focus-visible_&]:hidden [button:hover_&]:hidden"
      />
      <span class="hidden touch:contents [button:focus-visible_&]:contents [button:hover_&]:contents">
        {props.children}
      </span>
    </Show>
  );
}
