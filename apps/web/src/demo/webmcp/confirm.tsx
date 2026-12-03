// The question a sending or removing tool asks the visitor before it runs:
// the app's own confirmation dialog, with what the agent asked for.
import { t } from '@app/lib/i18n';
import { confirmDialog } from '@ui';
import { For } from 'solid-js';
import type { ConfirmAction } from './command-tools';

export const confirmInPage: ConfirmAction = async (request, signal) => {
  const allowed = await confirmDialog({
    title: t('demo.webmcpConfirmTitle'),
    body: (
      <div data-demo-webmcp-confirm class="flex flex-col gap-2">
        <p>{t('demo.webmcpConfirmBody', { action: request.action })}</p>
        <ul class="flex flex-col gap-0.5 text-ink">
          <For each={request.details}>{(detail) => <li>{detail}</li>}</For>
        </ul>
        <p class="text-xs text-ink-muted">{t('demo.webmcpConfirmDemoNote')}</p>
      </div>
    ),
    confirmLabel: t('demo.webmcpConfirmAllow'),
    cancelLabel: t('demo.webmcpConfirmDecline'),
  });
  // The agent may have cancelled the call while the question was open.
  return allowed && !signal.aborted;
};
