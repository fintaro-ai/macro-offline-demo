import { parseInternalAppLink } from '@core/util/macroAppUrl';

/** A reference to an agent computer's screen, by its harness. */
export type ScreenReference = { harnessId: string };

// Harness ids are UUIDs; anything else in that segment is not a screen.
const HARNESS_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The path under `/app`, for a pathname that stays there. */
function appPath(pathname: string): string | undefined {
  return pathname.startsWith('/app/')
    ? pathname.slice('/app'.length)
    : undefined;
}

/**
 * The screen a link points at: an app link the app opens here (this origin,
 * as `parseInternalAppLink` decides; never another site) to
 * `/app/screen/<harnessId>`. Its query, such
 * as `mode=drive`, is dropped: a reference only ever opens to watch.
 * Undefined for any other link.
 */
export function parseScreenReference(url: string): ScreenReference | undefined {
  // The app path alone is this app's own, also where the origin is opaque
  // (`null` for a page opened from a file), which no absolute URL matches.
  const path = url.startsWith('/app/')
    ? appPath(new URL(url, 'https://app.invalid').pathname)
    : parseInternalAppLink(url)?.path;
  if (!path) return undefined;
  const segment = /^\/screen\/([^/]+)\/?$/.exec(path)?.[1];
  if (!segment) return undefined;
  let harnessId: string;
  try {
    harnessId = decodeURIComponent(segment);
  } catch {
    return undefined;
  }
  if (!HARNESS_ID.test(harnessId)) return undefined;
  return { harnessId: harnessId.toLowerCase() };
}

/** The app's own path to a screen, on whatever origin the app runs. */
export function screenPath(reference: ScreenReference): string {
  return `/app/screen/${reference.harnessId}`;
}
