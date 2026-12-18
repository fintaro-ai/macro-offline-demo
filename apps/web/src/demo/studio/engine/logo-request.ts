/**
 * Where an applied Branding Studio kit puts its logo in the desktop sidebar,
 * chosen by a link (`?demo-logo=workspace|classic`) and by the gallery:
 *
 * - `workspace` (the default): a workspace header, the wordmark at the nav
 *   icon column and on the pane titles' line, the collapse button shown on
 *   hover or focus, and the kit's mark on the collapsed rail
 *   (`../sidebar-brand.tsx`, `../rail-brand.tsx`)
 * - `classic`: the wordmark beside the collapse button, and no mark on the
 *   rail, as the demo first placed it
 *
 * Only a kit's sidebar changes: under Original Macro both render Macro's
 * own header. Kept for this viewer in localStorage and named in the address
 * (`../../url-state/`); a `?demo-reset` brings the default back (`../../lifecycle.ts`). Import-free, so the installer
 * reads it at boot.
 */

export const DEMO_LOGO_PARAM = 'demo-logo';
export const DEMO_LOGO_STORAGE_KEY = 'macro-demo:logo-variant';

export const DEMO_LOGO_VARIANTS = ['workspace', 'classic'] as const;

export type DemoLogoVariant = (typeof DEMO_LOGO_VARIANTS)[number];

export const DEFAULT_LOGO_VARIANT: DemoLogoVariant = 'workspace';

/** Words a link may carry, in the languages the user writes. */
const NAMED: Record<string, DemoLogoVariant> = {
  workspace: 'workspace',
  header: 'workspace',
  kopf: 'workspace',
  kopfzeile: 'workspace',
  classic: 'classic',
  klassisch: 'classic',
  original: 'classic',
};

export function isDemoLogoVariant(value: unknown): value is DemoLogoVariant {
  return (
    typeof value === 'string' &&
    (DEMO_LOGO_VARIANTS as readonly string[]).includes(value)
  );
}

/** The variant a link's value names, or undefined for an unusable value. */
export function logoVariantRequest(
  value: string | null | undefined
): DemoLogoVariant | undefined {
  const text = value?.trim().toLowerCase();
  return text ? NAMED[text] : undefined;
}

/** The stored variant; the default without storage or for an unknown value. */
export function readLogoVariant(): DemoLogoVariant {
  try {
    const stored = localStorage.getItem(DEMO_LOGO_STORAGE_KEY);
    return isDemoLogoVariant(stored) ? stored : DEFAULT_LOGO_VARIANT;
  } catch {
    return DEFAULT_LOGO_VARIANT;
  }
}

/** Stores the variant; the default leaves nothing behind. */
export function writeLogoVariant(variant: DemoLogoVariant): void {
  try {
    if (variant === DEFAULT_LOGO_VARIANT) {
      localStorage.removeItem(DEMO_LOGO_STORAGE_KEY);
    } else {
      localStorage.setItem(DEMO_LOGO_STORAGE_KEY, variant);
    }
  } catch {
    // Without storage the variant lasts for this page.
  }
}

/** This load's link, for a page without storage. */
let linkedThisLoad: DemoLogoVariant | undefined;

/** The link's variant on this load, else the stored one. */
export function bootLogoVariant(): DemoLogoVariant {
  const stored = readLogoVariant();
  return stored === DEFAULT_LOGO_VARIANT && linkedThisLoad
    ? linkedThisLoad
    : stored;
}

/**
 * Stores a link's variant when it differs from the stored one. Runs after
 * the boot wipe, so a reset link can carry it. The parameter stays: the
 * address names the variant (`../../url-state/`). An unknown value changes
 * nothing.
 */
export function applyLogoBootParam(): void {
  const params = new URLSearchParams(location.search);
  if (!params.has(DEMO_LOGO_PARAM)) return;
  const variant = logoVariantRequest(params.get(DEMO_LOGO_PARAM));
  if (!variant) return;
  linkedThisLoad = variant;
  if (readLogoVariant() !== variant) writeLogoVariant(variant);
}
