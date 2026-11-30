import { t } from '@app/lib/i18n';
import { APP_NAME } from '@core/constant/appName';
import { IMPRINT_URL, PRIVACY_URL, TERMS_URL } from '@core/constant/legalLinks';
import { BUILD_SOURCE_URL } from '@core/constant/workspaceSource';
import { catchToResult } from '@core/util/result';
import { openExternalUrl } from '@core/util/url';
import {
  Button,
  Dialog,
  type ManagedDialogProps,
  Panel,
  useImperativeDialog,
} from '@ui';
import { createResource, createSignal, For, Show, Suspense } from 'solid-js';

function LicenseText(props: { href: string }) {
  const [license] = createResource(
    () => props.href,
    (href) =>
      catchToResult(async () => {
        const response = await fetch(href);
        if (!response.ok)
          throw new Error(`License request: ${response.status}`);
        return response.text();
      })
  );

  return (
    <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
      <Show when={license()}>
        {(result) =>
          result().match(
            (text) => (
              <pre class="whitespace-pre-wrap break-words text-xs">{text}</pre>
            ),
            () => <p role="alert">{t('about.loadError')}</p>
          )
        }
      </Show>
    </Suspense>
  );
}

export function AboutWorkspaceDialog(props: ManagedDialogProps) {
  const [licenseHref, setLicenseHref] = createSignal<string>();
  const legalLinks = () => [
    { label: t('workspaceTerms.termsLink'), href: TERMS_URL },
    { label: t('workspaceTerms.privacyLink'), href: PRIVACY_URL },
    ...(IMPRINT_URL
      ? [{ label: t('workspaceTerms.imprintLink'), href: IMPRINT_URL }]
      : []),
  ];
  const links = () => [
    { label: t('about.source'), href: BUILD_SOURCE_URL },
    {
      label: t('about.license'),
      href: `${import.meta.env.BASE_URL}LICENSE.txt`,
    },
    {
      label: t('about.thirdParty'),
      href: `${import.meta.env.BASE_URL}THIRD-PARTY-LICENSES.md`,
    },
  ];
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <Panel class="w-full max-w-lg max-h-[70dvh]">
        <Panel.Header>
          <Dialog.Title class="text-sm font-semibold">
            {t('about.title', { name: APP_NAME })}
          </Dialog.Title>
        </Panel.Header>
        <Panel.Body class="p-5 flex flex-col gap-4 text-sm" scroll>
          <Show
            when={licenseHref()}
            keyed
            fallback={
              <>
                <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
                  <dt>{t('about.version')}</dt>
                  <dd class="break-all">{import.meta.env.__APP_VERSION__}</dd>
                  <dt>{t('about.commit')}</dt>
                  <dd class="break-all font-mono">
                    {import.meta.env.__APP_COMMIT__}
                  </dd>
                  <dt>{t('about.operator')}</dt>
                  <dd>Fishtech e.U.</dd>
                </dl>
                <Dialog.Description>
                  {t('about.attribution')}
                </Dialog.Description>
                <p>{t('about.warranty')}</p>
                <nav class="flex flex-col items-start gap-2">
                  <For each={links()}>
                    {(link) => (
                      <a
                        class="underline underline-offset-4 touch:min-h-11 inline-flex items-center"
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => {
                          event.preventDefault();
                          if (link.href === BUILD_SOURCE_URL) {
                            openExternalUrl(link.href);
                          } else {
                            setLicenseHref(link.href);
                          }
                        }}
                      >
                        {link.label}
                      </a>
                    )}
                  </For>
                </nav>
                <nav class="flex flex-wrap gap-x-4 gap-y-2">
                  <For each={legalLinks()}>
                    {(link) => (
                      <a
                        class="underline underline-offset-4 touch:min-h-11 inline-flex items-center"
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => {
                          event.preventDefault();
                          openExternalUrl(link.href);
                        }}
                      >
                        {link.label}
                      </a>
                    )}
                  </For>
                </nav>
              </>
            }
          >
            {(href) => <LicenseText href={href} />}
          </Show>
        </Panel.Body>
        <Panel.Footer class="p-3 flex justify-end">
          <Show when={licenseHref()}>
            <Button
              variant="secondary"
              onClick={() => setLicenseHref(undefined)}
            >
              {t('common.back')}
            </Button>
          </Show>
          <Button variant="secondary" onClick={() => props.onOpenChange(false)}>
            {t('about.close')}
          </Button>
        </Panel.Footer>
      </Panel>
    </Dialog>
  );
}

export function AboutWorkspaceButton() {
  const dialog = useImperativeDialog(AboutWorkspaceDialog);
  return (
    <Button variant="ghost" onClick={() => dialog.open({})}>
      {t('about.title', { name: APP_NAME })}
    </Button>
  );
}
