/**
 * What the preview beside the docked controls shows, read from the live app
 * (`readLookState`), and the in-place switch of a look's brand and colour
 * mode (`applyLookLive`). The rules over those values are `dock.ts`'s.
 */
import { liveThemeMode, setThemeMode } from '@theme/signals/themeSignals';
import { applyTheme, resolveActiveThemeId } from '@theme/utils/themeUtils';
import { readFocusMode } from '../focus/mode';
import {
  GALLERY_BRAND_IDS,
  type GalleryBrand,
  type GalleryCard,
  MACRO_UI,
} from '../gallery/cards';
import { worldPackForKit } from '../seed/world';
import { activeWorldPackId } from '../store/world-pack';
import { type BrandStudio, ORIGINAL_KIT_ID } from '../studio/engine';
import { readLogoVariant } from '../studio/engine/logo-request';
import { requestedUiKit } from '../variants/ui-request';
import { demoWorkspaceThemeRequested } from '../workspace-theme/state';
import type { LookState } from './dock';

/** The kit id a gallery brand stands for in the Branding Studio. */
export function brandKitId(brand: GalleryBrand): string {
  return brand === 'macro' ? ORIGINAL_KIT_ID : GALLERY_BRAND_IDS[brand];
}

/** The world pack a brand opens (the Kira kits open the Kira team). */
export function worldOfBrand(brand: GalleryBrand): string {
  return worldPackForKit(brandKitId(brand)).id;
}

/** The gallery brand a studio kit id is, or undefined for any other kit. */
export function galleryBrandOf(
  kitId: string | undefined
): GalleryBrand | undefined {
  if (kitId === undefined) return undefined;
  if (kitId === ORIGINAL_KIT_ID) return 'macro';
  const brands: readonly GalleryBrand[] = ['kira', 'fintaro'];
  return brands.find((brand) => GALLERY_BRAND_IDS[brand] === kitId);
}

/**
 * The look on screen. The active kit and the colour mode are reactive (read
 * it inside a memo); the interface, logo header and focus mode are what this
 * page booted with.
 */
export function readLookState(activeKitId: string | undefined): LookState {
  return {
    ui: requestedUiKit() ?? MACRO_UI,
    brand: galleryBrandOf(activeKitId),
    theme: liveThemeMode(),
    logo: readLogoVariant(),
    focus: readFocusMode(),
    world: activeWorldPackId(),
    shell: demoWorkspaceThemeRequested(),
  };
}

/** Switches the brand and the colour mode of the page, with no reload. */
export function applyLookLive(card: GalleryCard, studio: BrandStudio): void {
  const kitId = brandKitId(card.brand);
  if (studio.activeKit().id !== kitId) studio.activate(kitId);
  // A branded kit sets its own mode when it is picked; the card's wins.
  if (liveThemeMode() !== card.theme) {
    setThemeMode(card.theme);
    applyTheme(resolveActiveThemeId());
  }
}
