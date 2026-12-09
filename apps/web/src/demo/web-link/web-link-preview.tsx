/**
 * The body of a web link file in the Drive (`fileType: 'url'`, demo builds
 * only; `seed/storage-drive-projects/web-links.ts`): the link's name, its
 * address and an Open website button that opens the page in a new tab. The
 * page is never fetched or embedded here, so the card works offline.
 */
import { t } from '@app/lib/i18n';
import { ContentLoading } from '@components/app/ContentLoading';
import ArrowSquareOut from '@icon/system/regular/arrow-square-out.svg';
import GlobeIcon from '@icon/system/regular/globe.svg';
import { getFileDocumentBlob } from '@queries/storage/file-document';
import { Button } from '@ui';
import { ResultAsync } from 'neverthrow';
import { createResource, Show, Suspense } from 'solid-js';
import { openExternalSite } from '../runtime/network';
import { parseInternetShortcut } from '../seed/storage-drive-projects/web-links';

export type WebLinkFile = {
  documentId: string;
  documentVersionId: number;
};

/** The address the web link file holds, or undefined when it cannot be read. */
async function readTarget(file: WebLinkFile): Promise<URL | undefined> {
  const blob = await ResultAsync.fromPromise(
    getFileDocumentBlob(file),
    (error) => error
  );
  if (blob.isErr()) return undefined;
  return parseInternetShortcut(await blob.value.text());
}

function WebLinkCard(props: { name: string; target: URL | undefined }) {
  return (
    <div
      class="flex h-full flex-col items-center justify-center px-4"
      data-testid="web-link-preview"
    >
      <div class="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border border-edge-muted bg-panel p-6 text-center">
        <div class="flex size-12 items-center justify-center rounded-full bg-blue/20 text-blue">
          <GlobeIcon class="size-6" />
        </div>
        <div class="flex min-w-0 max-w-full flex-col gap-1">
          <div class="wrap-anywhere text-lg font-medium text-ink">
            {props.name}
          </div>
          <Show
            when={props.target}
            fallback={
              <div class="text-sm text-ink-muted">
                {t('demo.webLinkBroken')}
              </div>
            }
          >
            {(target) => (
              <div
                class="wrap-anywhere text-sm text-ink-muted"
                data-testid="web-link-address"
              >
                {target().href}
              </div>
            )}
          </Show>
        </div>
        <Show when={props.target}>
          {(target) => (
            <>
              <Button
                variant="primary"
                data-testid="web-link-open"
                onClick={() => openExternalSite(target().href)}
              >
                <ArrowSquareOut class="size-4" /> {t('demo.webLinkOpen')}
              </Button>
              <div class="text-xs text-ink-muted">{t('demo.webLinkHint')}</div>
            </>
          )}
        </Show>
      </div>
    </div>
  );
}

export function WebLinkPreview(props: { file: WebLinkFile; name: string }) {
  const [target] = createResource(() => props.file, readTarget);
  return (
    <Suspense fallback={<ContentLoading />}>
      <WebLinkCard name={props.name} target={target()} />
    </Suspense>
  );
}
