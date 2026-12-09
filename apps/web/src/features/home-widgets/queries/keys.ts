import { createQueryKeys } from '@lukemorales/query-key-factory';

export const homeWidgetKeys = createQueryKeys('home-widgets', {
  /** The caller's Home widgets, in order. */
  list: null,
  /** The stored source of an HTML page shown as a dashboard tile. */
  htmlSource: (documentId: string) => [documentId],
});
