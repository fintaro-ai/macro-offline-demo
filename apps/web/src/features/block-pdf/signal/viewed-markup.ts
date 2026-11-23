import { unwrap } from 'solid-js/store';
import { usePdfDocument } from '../context/pdf-document-context';
import { useCommentPlaceables } from '../store/comments/freeComments';
import type { PdfMarkup, PinnedThread } from '../util/viewed-markup';

/**
 * A snapshot of what the viewer draws over the PDF, unsaved edits included,
 * for export and print.
 */
export function useViewedMarkup(): () => PdfMarkup {
  const pdf = usePdfDocument();
  const commentPlaceables = useCommentPlaceables();

  return () => {
    const highlights = Object.entries(
      unwrap(pdf.annotations.highlightsByPage)
    ).flatMap(([pageIndex, byUuid]) =>
      Object.values(byUuid ?? {}).flatMap((highlight) =>
        highlight ? [{ ...highlight, pageNum: Number(pageIndex) }] : []
      )
    );
    const placeables = unwrap(pdf.model.modificationData.placeables).filter(
      (placeable) => !placeable.wasDeleted && placeable.payloadType !== 'thread'
    );
    const threads = commentPlaceables().flatMap<PinnedThread>((placeable) =>
      placeable.payload && !placeable.wasDeleted
        ? [
            {
              payload: placeable.payload,
              position: placeable.position,
              pageIndex: placeable.originalPage,
            },
          ]
        : []
    );
    return { highlights, placeables, threads };
  };
}
