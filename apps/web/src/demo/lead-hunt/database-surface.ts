/**
 * Where the lead-hunt scene's "Leads" database is on screen: the routes that
 * open it and the selectors that find its grid. Everything here only reads.
 *
 * Spike S5 (route outside Drive, link target of the closing message), result
 * from the app's code, 2026-12-09, not yet from a browser:
 * - Desktop: `/drive/shared/database/<id>` is what `agent/scripts/database-steps.ts`
 *   opens (`driveTabDocumentRoute`, `:tab/:documentType/:documentId` with
 *   `documentType` `database`). The database lives in the viewer's own
 *   `tpd_databases` and is listed by Drive without a project, so it opens there.
 * - Phone and links: `/database/<id>` is a link the app understands anywhere
 *   (`legacy-route.test.ts` "keeps the table and view of a database link"); it
 *   opens the database in a split on desktop and in place on a phone. So the
 *   closing message links to `/database/<id>` (`databaseLinkPath`), and the scene
 *   shows `databaseRoute({ touch })`.
 * - TO VERIFY IN THE BROWSER GATE: that both addresses mount the database block
 *   while the router has no earlier entry for it, and that `[role="grid"]` is
 *   the records grid of the table tab.
 */

/** The address of the Leads database inside the app, as a link target (no origin, no `#`). */
export function databaseLinkPath(databaseId: string): string {
  return `/database/${encodeURIComponent(databaseId)}`;
}

/** The route the scene shows for the database; `touch` is a phone or tablet in touch mode. */
export function databaseRoute(options: {
  touch: boolean;
  databaseId: string;
}): string {
  const id = encodeURIComponent(options.databaseId);
  return options.touch
    ? databaseLinkPath(options.databaseId)
    : `/drive/shared/database/${id}`;
}

/** The records grid of the open table (the database steps find it the same way). */
export const DATABASE_GRID_SELECTOR = '[role="grid"]';

/** The grid on screen, or undefined while the database is not mounted. */
export function findDatabaseGrid(
  root: ParentNode = document
): HTMLElement | undefined {
  return root.querySelector<HTMLElement>(DATABASE_GRID_SELECTOR) ?? undefined;
}
