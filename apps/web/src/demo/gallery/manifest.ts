/**
 * The gallery's screenshot manifest (`public/demo-gallery/manifest.json`),
 * written by `scripts/gallery-shots.ts` and read by the page. Import-free,
 * so the script shares the format and the file names.
 *
 * A card without a shot for a device shows a neutral placeholder; a shot in
 * another language stands in for the viewer's.
 */

export const GALLERY_MANIFEST_VERSION = 1;

/** Where the shots live, relative to the demo's own folder. */
export const GALLERY_SHOTS_DIR = 'demo-gallery';

export type GalleryShotDevice = 'desktop' | 'phone';

export type GalleryShot = {
  card: string;
  device: GalleryShotDevice;
  /** The interface language the shot was taken in (`de`, `en`). */
  locale: string;
  /** The file, relative to the manifest. */
  file: string;
  width: number;
  height: number;
};

export type GalleryManifest = {
  version: number;
  generatedAt?: string;
  shots: GalleryShot[];
};

export const EMPTY_MANIFEST: GalleryManifest = {
  version: GALLERY_MANIFEST_VERSION,
  shots: [],
};

/** A shot's file name: card, device and language, so runs per language add up. */
export function shotFileName(
  card: string,
  device: GalleryShotDevice,
  locale: string,
  extension: 'webp' | 'png'
): string {
  return `${card}.${device}.${locale}.${extension}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A file name the page may load: no folders, no scheme, a picture type. */
function isSafeFile(value: unknown): value is string {
  return typeof value === 'string' && /^[\w.-]+\.(webp|png)$/.test(value);
}

function asShot(value: unknown): GalleryShot | undefined {
  if (!isRecord(value)) return undefined;
  const { card, device, locale, file, width, height } = value;
  if (typeof card !== 'string' || !card) return undefined;
  if (device !== 'desktop' && device !== 'phone') return undefined;
  if (typeof locale !== 'string' || !locale) return undefined;
  if (!isSafeFile(file)) return undefined;
  if (typeof width !== 'number' || typeof height !== 'number') return undefined;
  if (width <= 0 || height <= 0) return undefined;
  return { card, device, locale, file, width, height };
}

/** The manifest in `value`; unusable entries are dropped, never thrown on. */
export function parseGalleryManifest(value: unknown): GalleryManifest {
  if (!isRecord(value) || value.version !== GALLERY_MANIFEST_VERSION) {
    return EMPTY_MANIFEST;
  }
  const shots = Array.isArray(value.shots)
    ? value.shots.flatMap((entry) => {
        const shot = asShot(entry);
        return shot ? [shot] : [];
      })
    : [];
  return {
    version: GALLERY_MANIFEST_VERSION,
    generatedAt:
      typeof value.generatedAt === 'string' ? value.generatedAt : undefined,
    shots,
  };
}

/** The card's shot for a device, in `locale` if there is one, else any language. */
export function shotFor(
  manifest: GalleryManifest,
  card: string,
  device: GalleryShotDevice,
  locale: string
): GalleryShot | undefined {
  let other: GalleryShot | undefined;
  for (const shot of manifest.shots) {
    if (shot.card !== card || shot.device !== device) continue;
    if (shot.locale === locale) return shot;
    other ??= shot;
  }
  return other;
}

/**
 * The shots of `next` replace those of `previous` for the same card, device
 * and language; shots of cards that no longer exist are dropped.
 */
export function mergeGalleryManifests(
  previous: GalleryManifest,
  next: readonly GalleryShot[],
  cards: ReadonlySet<string>,
  generatedAt: string
): GalleryManifest {
  const key = (shot: GalleryShot) =>
    `${shot.card}|${shot.device}|${shot.locale}`;
  const merged = new Map<string, GalleryShot>();
  for (const shot of [...previous.shots, ...next]) {
    if (cards.has(shot.card)) merged.set(key(shot), shot);
  }
  return {
    version: GALLERY_MANIFEST_VERSION,
    generatedAt,
    shots: [...merged.values()].sort((a, b) => key(a).localeCompare(key(b))),
  };
}
