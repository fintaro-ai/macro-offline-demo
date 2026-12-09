/**
 * The stored source of an HTML page a dashboard tile shows. Read like the
 * Code block reads it, so the tile and the page open on the same text.
 */

import { throwOnErr } from '@core/util/result';
import { storageServiceClient } from '@service-storage/client';
import { queryOptions } from '@tanstack/solid-query';
import { homeWidgetKeys } from './keys';

async function fetchHtmlSource(documentId: string): Promise<string> {
  const document = await throwOnErr(() =>
    storageServiceClient.getTextDocument({ documentId })
  );
  return document.text;
}

export function htmlWidgetSourceQueryOptions(documentId: string) {
  return queryOptions({
    queryKey: homeWidgetKeys.htmlSource(documentId).queryKey,
    queryFn: () => fetchHtmlSource(documentId),
    staleTime: 60_000,
  });
}
