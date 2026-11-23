import type { IHighlight } from '../model/Highlight';
import type { ThreadPayload } from '../type/comments';
import type { IPlaceable, IPlaceablePosition } from '../type/placeables';

/** A free comment thread pinned to a spot on a page. */
export type PinnedThread = {
  payload: ThreadPayload;
  position: IPlaceablePosition;
  pageIndex: number;
};

/** What the viewer draws over a PDF, as plain data for export and print. */
export type PdfMarkup = {
  /** Highlights, underlines and strikeouts; `pageNum` is the page index. */
  highlights: IHighlight[];
  /**
   * Text boxes, signatures, images and shapes. Deleted ones only when they
   * were read from the PDF's own annotations, which the export then removes.
   */
  placeables: IPlaceable[];
  /** Free comments; highlight comments come with their highlight. */
  threads: PinnedThread[];
};

export function hasMarkup(markup: PdfMarkup) {
  return (
    markup.highlights.length > 0 ||
    markup.placeables.length > 0 ||
    markup.threads.length > 0
  );
}
