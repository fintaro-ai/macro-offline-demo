import { staticFileIdEndpoint } from '@core/constant/servers';
import { createImageBlobUrl } from '@core/util/imageBlobUrl';
import type { MediaSource } from '@macro-inc/graphics';
import { useBinaryDocumentQuery } from '@queries/storage/binary-document';
import { type Accessor, createSignal } from 'solid-js';

/**
 * The URL to show a canvas image or video from. A stored image is fetched and
 * shown from a blob URL: its storage host is not in the image CSP (`img-src`).
 * Video is not covered by `img-src` and loads from the storage URL.
 */
export function useCanvasMediaSource(
  source: Accessor<MediaSource | undefined>,
  type: Accessor<'image' | 'video'>
) {
  const query = useBinaryDocumentQuery(() => {
    const value = source();
    return value?.type === 'document' ? value.id : '';
  });
  const [fetchFailed, setFetchFailed] = createSignal(false);
  const imageBlobUrl = createImageBlobUrl(
    () =>
      type() === 'image' && query.isSuccess && source()?.type === 'document'
        ? query.data
        : undefined,
    { onError: () => setFetchFailed(true) }
  );
  return {
    url: () => {
      const value = source();
      if (!value) return undefined;
      if (value.type === 'url') return value.url;
      if (value.type === 'static') return staticFileIdEndpoint(value.id);
      if (type() === 'image') return imageBlobUrl();
      return query.isSuccess ? query.data : undefined;
    },
    unavailable: () =>
      source()?.type === 'document' &&
      (query.isError || (type() === 'image' && fetchFailed())),
  };
}
