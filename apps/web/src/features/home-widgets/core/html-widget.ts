/**
 * An HTML page as a dashboard tile: the stored page is shown in a sandboxed
 * frame under a strict Content-Security-Policy, so a tile can run the page's
 * own script and style but load nothing from anywhere and send nothing out.
 */

import { PROGRAM_DOCUMENT_CSP } from '@app/features/block-code/code-mode/frame-helper';

/** File types of the stored pages a tile shows live in a frame. */
const HTML_FILE_TYPES = new Set(['html', 'htm']);

/** Whether a document of this file type is an HTML page. */
export function isHtmlFileType(fileType: string | null | undefined): boolean {
  return fileType !== undefined && fileType !== null
    ? HTML_FILE_TYPES.has(fileType.toLowerCase())
    : false;
}

/** The tile's `srcdoc`: the page with the policy first in its head. */
export function htmlWidgetDocument(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const policy = parsed.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = PROGRAM_DOCUMENT_CSP;
  parsed.head.prepend(policy);
  return `<!doctype html>${parsed.documentElement.outerHTML}`;
}
