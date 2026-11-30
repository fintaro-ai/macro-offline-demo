import { fireAndForget } from '@core/util/fireAndForget';
import { fetchBinary } from '@service-storage/util/fetchBinary';
import {
  type Accessor,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from 'solid-js';

type ImageBlobUrlOptions = {
  /** Called when the image could not be fetched. */
  onError?: () => void;
  /**
   * Forces the MIME type of the blob. Storage may serve an older upload with
   * the wrong `Content-Type`, which makes an `<img>` show a broken image. It
   * replaces the response's type and goes through the same check: it can make
   * a raster blob or an SVG data URL, never an HTML or unknown type an image.
   */
  mimeType?: string;
};

const RASTER_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);
const SVG_TYPE = 'image/svg+xml';

/** The type without parameters (`; charset=`), in lower case. */
export function normalizeImageType(type: string | undefined): string {
  return (type ?? '').split(';')[0]!.trim().toLowerCase();
}

export type ImageTypeClass = 'raster' | 'svg' | 'unsupported';

/**
 * How an image of this MIME type may be shown: a raster format as a `blob:`
 * URL, an SVG only as a `data:` URL, anything else (HTML, empty, unknown) not
 * at all.
 */
export function classifyImageType(type: string | undefined): ImageTypeClass {
  const normalized = normalizeImageType(type);
  if (normalized === SVG_TYPE) return 'svg';
  return RASTER_TYPES.has(normalized) ? 'raster' : 'unsupported';
}

function readAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

const startsWith = (b: Uint8Array, at: number, sig: readonly number[]) =>
  sig.every((byte, i) => b[at + i] === byte);
const ascii = (text: string) => Array.from(text, (c) => c.charCodeAt(0));
const BMP_DIB_SIZES = new Set([12, 40, 52, 56, 64, 108, 124]);

/**
 * The raster MIME type the leading bytes of a file declare, or `undefined`.
 * Only raster signatures are known, so SVG, HTML, text and random bytes never
 * match.
 */
export function sniffRasterType(b: Uint8Array): string | undefined {
  if (startsWith(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png';
  }
  if (startsWith(b, 0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(b, 0, ascii('GIF87a')) || startsWith(b, 0, ascii('GIF89a'))) {
    return 'image/gif';
  }
  if (startsWith(b, 0, ascii('RIFF')) && startsWith(b, 8, ascii('WEBP'))) {
    return 'image/webp';
  }
  if (
    startsWith(b, 4, ascii('ftyp')) &&
    (startsWith(b, 8, ascii('avif')) || startsWith(b, 8, ascii('avis')))
  ) {
    return 'image/avif';
  }
  // BMP: "BM", reserved fields of zero, then the size of the DIB header.
  if (
    startsWith(b, 0, ascii('BM')) &&
    b.length >= 18 &&
    startsWith(b, 6, [0, 0, 0, 0]) &&
    BMP_DIB_SIZES.has(b[14]! | (b[15]! << 8)) &&
    b[16] === 0 &&
    b[17] === 0
  ) {
    return 'image/bmp';
  }
  // ICO: reserved 0, type 1, at least one image.
  if (startsWith(b, 0, [0, 0, 1, 0]) && b.length >= 6 && (b[4]! | b[5]!) > 0) {
    return 'image/x-icon';
  }
  return undefined;
}

/**
 * The type of a file with no declared type (Tauri's HTTP client returns blobs
 * without a content type): a raster type from its leading bytes, else empty.
 */
async function sniffBlobType(blob: Blob): Promise<string> {
  const head = new Uint8Array(await readAsArrayBuffer(blob.slice(0, 32)));
  return sniffRasterType(head) ?? '';
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * A URL an `<img>` can show for `blob`, or `undefined` when its type is no
 * safe image. `mimeType` replaces the blob's own type and goes through the
 * same check. A file with no type is typed by its leading bytes, so only a
 * real raster image passes. Never a `blob:` URL for anything but a raster
 * format.
 */
export async function createSafeImageUrl(
  blob: Blob,
  mimeType?: string
): Promise<string | undefined> {
  let type = normalizeImageType(mimeType ?? blob.type);
  // No declared type: take it from the bytes, which only ever name a raster
  // format. An empty type is never allowed on its own.
  if (!type) type = await sniffBlobType(blob);
  switch (classifyImageType(type)) {
    case 'svg':
      return readAsDataUrl(new Blob([blob], { type }));
    case 'raster':
      return URL.createObjectURL(
        blob.type === type ? blob : new Blob([blob], { type })
      );
    default:
      return undefined;
  }
}

/** Releases a URL from `createSafeImageUrl`; only `blob:` URLs need it. */
export function revokeSafeImageUrl(url: string | undefined) {
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
}

/**
 * A `blob:` URL for the image at `src`, which is `undefined` until the image
 * has been fetched and whenever `src` is.
 *
 * Storage serves documents from presigned URLs on a host that the image CSP
 * (`img-src`) does not list: the host differs per deployment and the URL is
 * signed per request. So an `<img>` cannot take that URL. It is fetched here
 * and shown from a blob URL, which the policy allows. The blob URL is revoked
 * when `src` changes or the owner is disposed.
 *
 * A blob URL lives on the app's own origin, so only raster formats become one:
 * an SVG or HTML blob opened in its own tab would run script there. An SVG is
 * shown from a `data:` URL instead, which an `<img>` renders without running
 * script and which cannot be opened as a page. Any other type (HTML, empty,
 * unknown) is no image and counts as a failed fetch.
 */
export function createImageBlobUrl(
  src: Accessor<string | undefined>,
  options: ImageBlobUrlOptions = {}
): Accessor<string | undefined> {
  const [blobUrl, setBlobUrl] = createSignal<string>();

  createEffect(
    on(src, (url) => {
      setBlobUrl(undefined);
      if (!url) return;

      const controller = new AbortController();
      let created: string | undefined;
      onCleanup(() => {
        controller.abort();
        revokeSafeImageUrl(created);
      });

      fireAndForget(
        fetchBinary(url, 'blob', { signal: controller.signal }).then(
          async (result) => {
            if (controller.signal.aborted) return;
            if (result.isErr()) {
              options.onError?.();
              return;
            }
            const safeUrl = await createSafeImageUrl(
              result.value,
              options.mimeType
            ).catch(() => undefined);
            if (controller.signal.aborted) {
              revokeSafeImageUrl(safeUrl);
              return;
            }
            if (!safeUrl) {
              options.onError?.();
              return;
            }
            created = safeUrl;
            setBlobUrl(safeUrl);
          }
        ),
        'image-blob-url'
      );
    })
  );

  return blobUrl;
}
