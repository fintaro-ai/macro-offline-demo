/**
 * The host application's web origin, supplied during editor initialization.
 * Standalone editors use their page origin; native asset pages and transforms
 * without a page fall back to the hosted product origin.
 */
export const DEFAULT_APP_ORIGIN = 'https://workspace.fintaro.ai';

/** Previously published app origins remain valid for pasted links. */
export const LEGACY_APP_ORIGINS: readonly string[] = [
  'https://macro.fintaro.ai',
  'https://macro.servas.ai',
];

let configuredAppOrigin: string | undefined;

/** Supply the host application's web origin once when initializing its editors. */
export function setAppOrigin(origin: string | undefined): void {
  configuredAppOrigin = origin;
}

/** The configured web origin or a valid page origin, excluding native assets. */
export function browserAppOrigin(): string | null {
  if (configuredAppOrigin) return configuredAppOrigin;
  const origin = globalThis.location?.origin;
  if (!origin || !/^https?:\/\//.test(origin)) return null;
  return new URL(origin).hostname === 'tauri.localhost' ? null : origin;
}

/** The origin to build app links with. */
export function appOrigin(): string {
  return browserAppOrigin() ?? DEFAULT_APP_ORIGIN;
}
