import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import type { Accessor } from 'solid-js';
import { documentUrl, publicPageUrl } from '../core/share-link';

/** Writes `url` to the clipboard; the toast says how it went. */
async function copyToClipboard(
  url: string | undefined,
  silent: boolean
): Promise<boolean> {
  if (url === undefined) {
    toast.failure(t('artifacts.linkCopyFailed'));
    return false;
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    toast.failure(t('artifacts.linkCopyFailed'));
    return false;
  }
  if (!silent) toast.success(t('artifacts.linkCopied'));
  return true;
}

/**
 * What the share controls of one artifact do with its links: copy the link to
 * the document (the Share dialog's and the header's Copy link), and copy or
 * open the public page. Both links are built from the page's own address
 * (`share-link.ts`), so they open wherever the demo page loads.
 */
export function createArtifactLinkActions(documentId: Accessor<string>) {
  const here = () => location.href;
  const publicUrl = () => publicPageUrl(here(), documentId());

  return {
    /** The link to the public page, `undefined` for an id a link can't hold. */
    publicUrl,
    /** Copy link: the document inside the app. */
    copyDocumentLink(): void {
      fireAndForget(
        copyToClipboard(documentUrl(here(), documentId()), false),
        'artifact-share'
      );
    },
    /** The public page's Copy link; the button confirms it itself. */
    copyPublicLink(): Promise<boolean> {
      return copyToClipboard(publicUrl(), true);
    },
    /** Opens the public page in a new tab, as a visitor would. */
    openPublicPage(): void {
      const url = publicUrl();
      if (url === undefined) return;
      window.open(url, '_blank', 'noopener,noreferrer');
    },
  };
}
