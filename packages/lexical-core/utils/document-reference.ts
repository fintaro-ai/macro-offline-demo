/** How a document reference without a saved name reads outside the app. */
export const LINKED_ITEM_LABEL = 'Linked item';

/**
 * A document reference's label where the live name cannot be shown. The saved
 * name only caches it and stays empty until a viewer who can open the item
 * has loaded it.
 */
export function documentReferenceLabel(
  documentName: string | null | undefined,
  fallback = LINKED_ITEM_LABEL
): string {
  return documentName?.trim() ? documentName : fallback;
}
