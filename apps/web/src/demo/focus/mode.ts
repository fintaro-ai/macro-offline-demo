/**
 * How the demo presents itself while it is shown (`../README.md`, "Focus modes"): the
 * focus mode, chosen by a link (`?demo-focus=<mode>`) or in "Tailor the
 * demo". `classic` is the original app and the default; the others are a
 * layer over the real app (`layer.ts`, `focus.css`) that changes nothing
 * but what is dimmed, hidden or faded.
 *
 * Kept for this viewer in localStorage and named in the address
 * (`../url-state/`); a `?demo-reset` brings `classic` back (`../lifecycle.ts`). Import-free, so the installer reads it at boot.
 */

export const DEMO_FOCUS_PARAM = 'demo-focus';
export const DEMO_FOCUS_STORAGE_KEY = 'macro-demo:focus-mode';

/**
 * - `classic`: the original app, unchanged
 * - `reveal`: the app's chrome appears part by part, as the tour reaches it
 * - `focus`: what is not in focus is softly blurred and dimmed
 * - `stage`: the pane in focus stays, the others step back on a calm stage
 * - `quiet`: idle chrome fades out and comes back on the next movement
 */
export const DEMO_FOCUS_MODES = [
  'classic',
  'reveal',
  'focus',
  'stage',
  'quiet',
] as const;

export type DemoFocusMode = (typeof DEMO_FOCUS_MODES)[number];

export const DEFAULT_FOCUS_MODE: DemoFocusMode = 'classic';

/** Words a link may carry, in the languages the user writes. */
const NAMED: Record<string, DemoFocusMode> = {
  classic: 'classic',
  original: 'classic',
  off: 'classic',
  klassisch: 'classic',
  reveal: 'reveal',
  build: 'reveal',
  aufbauen: 'reveal',
  focus: 'focus',
  fokus: 'focus',
  stage: 'stage',
  buehne: 'stage',
  bühne: 'stage',
  quiet: 'quiet',
  ruhig: 'quiet',
};

export function isDemoFocusMode(value: unknown): value is DemoFocusMode {
  return (
    typeof value === 'string' &&
    (DEMO_FOCUS_MODES as readonly string[]).includes(value)
  );
}

/** The mode a link's value names, or undefined for an unusable value. */
export function focusModeRequest(
  value: string | null | undefined
): DemoFocusMode | undefined {
  const text = value?.trim().toLowerCase();
  return text ? NAMED[text] : undefined;
}

/** The stored mode; `classic` without storage or for an unknown value. */
export function readFocusMode(): DemoFocusMode {
  try {
    const stored = localStorage.getItem(DEMO_FOCUS_STORAGE_KEY);
    return isDemoFocusMode(stored) ? stored : DEFAULT_FOCUS_MODE;
  } catch {
    return DEFAULT_FOCUS_MODE;
  }
}

/** Stores the mode; `classic` leaves nothing behind. */
export function writeFocusMode(mode: DemoFocusMode): void {
  try {
    if (mode === DEFAULT_FOCUS_MODE) {
      localStorage.removeItem(DEMO_FOCUS_STORAGE_KEY);
    } else {
      localStorage.setItem(DEMO_FOCUS_STORAGE_KEY, mode);
    }
  } catch {
    // Without storage the mode lasts for this page.
  }
}

/**
 * Stores a link's mode when it differs from the stored one. Runs after the
 * boot wipe, so a reset link can carry it. The parameter stays: the address
 * names the mode (`../url-state/`). An unknown value changes nothing.
 */
export function applyFocusBootParam(): void {
  const params = new URLSearchParams(location.search);
  if (!params.has(DEMO_FOCUS_PARAM)) return;
  const mode = focusModeRequest(params.get(DEMO_FOCUS_PARAM));
  if (mode && readFocusMode() !== mode) writeFocusMode(mode);
}
