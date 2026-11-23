import { t } from '@app/lib/i18n';
import { APP_NAME } from '@core/constant/appName';
import { BUILD_SOURCE_URL } from '@core/constant/workspaceSource';
import { openExternalUrl } from '@core/util/url';
import {
  Button,
  Dialog,
  type ManagedDialogProps,
  Panel,
  useImperativeDialog,
} from '@ui';
import { For } from 'solid-js';

export function AboutWorkspaceDialog(props: ManagedDialogProps) {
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
      <Panel class="w-full max-w-lg">
        <Panel.Header>
          <Dialog.Title class="text-sm font-semibold">
            {t('about.title', { name: APP_NAME })}
          </Dialog.Title>
        </Panel.Header>
        <Panel.Body class="p-5 flex flex-col gap-4 text-sm" scroll>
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
          <Dialog.Description>{t('about.attribution')}</Dialog.Description>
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
                    openExternalUrl(link.href);
                  }}
                >
                  {link.label}
                </a>
              )}
            </For>
          </nav>
        </Panel.Body>
        <Panel.Footer class="p-3 flex justify-end">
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
