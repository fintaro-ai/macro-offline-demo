/**
 * The links an HTML artifact is shared with. The demo has no web server of its
 * own (a page opened from disk, a static site in any folder), so both links
 * are hash routes in the page itself, which resolve wherever the page loads:
 * `<page>#/code/<id>` opens the document in the app, `<page>#/shared/<id>`
 * the public page (a header-less, read-only page with the dashboard alone).
 *
 * A link carries the document's opaque id and nothing else: no name, no
 * person, no query of the sharing page (`?demo-tools`, `?demo-locale=…`).
 */

/** The public page's route path, without its id: `#/shared/<id>`. */
export const SHARED_ARTIFACT_PATH = 'shared';

/** An id a link can carry: what the store issues, never a path or a query. */
const LINK_ID = /^[A-Za-z0-9_-]{1,128}$/;

/** Whether `id` can be written into a link as it is. */
export function isLinkableId(id: string | undefined): id is string {
  return id !== undefined && LINK_ID.test(id);
}

/** The page's address without its query and fragment: what a link builds on. */
export function pageBase(pageHref: string): string {
  const end = pageHref.search(/[?#]/);
  return end === -1 ? pageHref : pageHref.slice(0, end);
}

/** The route of the public page of a document: `/shared/<id>`. */
export function publicPageRoute(documentId: string): string {
  return `/${SHARED_ARTIFACT_PATH}/${encodeURIComponent(documentId)}`;
}

/** The link to the public page of a document, or `undefined` for a bad id. */
export function publicPageUrl(
  pageHref: string,
  documentId: string
): string | undefined {
  if (!isLinkableId(documentId)) return undefined;
  return `${pageBase(pageHref)}#${publicPageRoute(documentId)}`;
}

/** The link to a document inside the app (its HTML opens in the code block). */
export function documentUrl(
  pageHref: string,
  documentId: string
): string | undefined {
  if (!isLinkableId(documentId)) return undefined;
  return `${pageBase(pageHref)}#/code/${encodeURIComponent(documentId)}`;
}

/** File types a public page can show: the artifacts, as the list names them. */
const PUBLIC_PAGE_FILE_TYPES = new Set(['html', 'htm']);

/** Whether a stored document is an HTML page the public page can show. */
export function isPublicPageDocument(fileType: string | null | undefined) {
  return (
    typeof fileType === 'string' &&
    PUBLIC_PAGE_FILE_TYPES.has(fileType.toLowerCase())
  );
}

/** The access levels the app's Share dialog knows, as the server names them. */
export type ShareAccessLevel = 'owner' | 'edit' | 'comment' | 'view';

/**
 * Who can turn a page public: those who can edit it, as in the app, where
 * sharing a document with anyone is an owner's or an editor's decision.
 */
export function canMakePublicPage(level: ShareAccessLevel | undefined) {
  return level === 'owner' || level === 'edit';
}
