/**
 * The page's logo variant (`logo-request.ts`), reactive: the sidebar header
 * and the collapsed rail read it, the gallery sets it. Follows other tabs and
 * the page's frames (Warmthunder's live frame, Branding Studio devices)
 * through storage events. The signal is made on first use.
 */
import { type Accessor, createSignal, type Setter } from 'solid-js';
import {
  bootLogoVariant,
  DEMO_LOGO_STORAGE_KEY,
  type DemoLogoVariant,
  readLogoVariant,
  writeLogoVariant,
} from './logo-request';

type Signals = {
  variant: Accessor<DemoLogoVariant>;
  setVariant: Setter<DemoLogoVariant>;
};

let signals: Signals | undefined;

function state(): Signals {
  if (signals) return signals;
  const [variant, setVariant] = createSignal<DemoLogoVariant>(
    bootLogoVariant()
  );
  signals = { variant, setVariant };
  window.addEventListener('storage', (event) => {
    if (event.key !== DEMO_LOGO_STORAGE_KEY && event.key !== null) return;
    setVariant(readLogoVariant());
  });
  return signals;
}

/** Where an applied kit puts its logo (reactive). */
export function demoLogoVariant(): DemoLogoVariant {
  return state().variant();
}

/** Chooses the variant for this viewer: stored, and applied at once. */
export function setDemoLogoVariant(variant: DemoLogoVariant): void {
  writeLogoVariant(variant);
  state().setVariant(variant);
}
