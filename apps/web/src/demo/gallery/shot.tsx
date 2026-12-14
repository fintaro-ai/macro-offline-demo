/**
 * A card's screenshot, shared by the gallery page (`gallery-page.tsx`) and
 * the demo overview (`ui/overview.tsx`): the shot from
 * `public/demo-gallery/manifest.json` (`scripts/gallery-shots.ts`), or a
 * neutral placeholder for a card without one, a file that fails to load, or
 * a page opened from disk, which cannot fetch the manifest.
 */
import { t } from '@app/lib/i18n';
import ImageIcon from '@icon/system/regular/image.svg';
import { cn } from '@ui';
import { createSignal, Show } from 'solid-js';
import {
  EMPTY_MANIFEST,
  GALLERY_SHOTS_DIR,
  type GalleryManifest,
  type GalleryShot,
  type GalleryShotDevice,
  parseGalleryManifest,
} from './manifest';

export function manifestUrl(): URL {
  return new URL(
    `${import.meta.env.BASE_URL}${GALLERY_SHOTS_DIR}/manifest.json`,
    location.href
  );
}

/** The manifest, or an empty one where it cannot be read (a page from disk). */
export async function loadManifest(): Promise<GalleryManifest> {
  try {
    const response = await fetch(manifestUrl(), { cache: 'no-cache' });
    if (!response.ok) return EMPTY_MANIFEST;
    return parseGalleryManifest(await response.json());
  } catch {
    return EMPTY_MANIFEST;
  }
}

function Placeholder(props: {
  device: GalleryShotDevice;
  thumbnail?: boolean;
}) {
  return (
    <div
      data-gallery-placeholder={props.device}
      class="flex size-full flex-col items-center justify-center gap-1.5 px-2 text-center text-xs text-ink-subtle"
    >
      <ImageIcon class={props.thumbnail ? 'size-4' : 'size-5'} />
      <span class={cn(props.thumbnail && 'sr-only')}>
        {t('demoGallery.noShot')}
      </span>
    </div>
  );
}

export function Shot(props: {
  shot: GalleryShot | undefined;
  device: GalleryShotDevice;
  alt: string;
  class?: string;
  /** A list row's small thumbnail: the placeholder keeps only its icon. */
  thumbnail?: boolean;
}) {
  // Keyed to the URL: another shot (DE/EN) gets its own try.
  const [failedUrl, setFailedUrl] = createSignal<string>();
  const src = () =>
    props.shot ? new URL(props.shot.file, manifestUrl()).href : undefined;
  const shown = () => {
    const url = src();
    return url && url !== failedUrl() ? url : undefined;
  };
  return (
    <div
      data-gallery-shot={props.device}
      class={cn(
        'relative overflow-hidden rounded-lg border border-edge-muted bg-hover',
        props.device === 'desktop' ? 'aspect-[16/10]' : 'aspect-[390/844]',
        props.class
      )}
    >
      <Show
        when={shown()}
        fallback={
          <Placeholder device={props.device} thumbnail={props.thumbnail} />
        }
      >
        {(url) => (
          <img
            src={url()}
            alt={props.alt}
            loading="lazy"
            decoding="async"
            class="size-full object-cover object-top"
            onError={() => setFailedUrl(url())}
          />
        )}
      </Show>
    </div>
  );
}
