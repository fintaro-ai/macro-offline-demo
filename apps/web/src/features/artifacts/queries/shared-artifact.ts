import { throwOnErr } from '@core/util/result';
import { storageServiceClient } from '@service-storage/client';
import { queryOptions, useQuery } from '@tanstack/solid-query';
import type { Accessor } from 'solid-js';
import type { SharedArtifactView } from '../components/shared-artifact-page';
import { isPublicPageDocument } from '../core/share-link';
import { sharedArtifactKeys } from './keys';

/** The page a public link shows: its name and stored HTML. */
type SharedArtifact = { name: string; html: string };

/**
 * The stored HTML document behind a public link, or `null` when the id names
 * something else (a document that is not an HTML page is never shown here).
 */
async function loadSharedArtifact(
  documentId: string
): Promise<SharedArtifact | null> {
  const document = await throwOnErr(() =>
    storageServiceClient.getTextDocument({ documentId })
  );
  const { documentMetadata, text } = document;
  if (!isPublicPageDocument(documentMetadata.fileType)) return null;
  return { name: documentMetadata.documentName, html: text };
}

export function sharedArtifactQueryOptions(documentId: string) {
  return queryOptions({
    queryKey: sharedArtifactKeys.page(documentId).queryKey,
    queryFn: () => loadSharedArtifact(documentId),
    enabled: documentId !== '',
    // A wrong link is not worth retrying.
    retry: false,
    staleTime: 60 * 1000,
  });
}

/** What the public page of `documentId` shows, from the stored document. */
export function useSharedArtifactView(
  documentId: Accessor<string>
): Accessor<SharedArtifactView> {
  const query = useQuery(() => sharedArtifactQueryOptions(documentId()));
  return () => {
    // A pending read of `query.data` would suspend the page.
    if (query.isPending) {
      return documentId() === '' ? { t: 'unavailable' } : { t: 'loading' };
    }
    if (query.isError || !query.data) return { t: 'unavailable' };
    return { t: 'ready', name: query.data.name, html: query.data.html };
  };
}
