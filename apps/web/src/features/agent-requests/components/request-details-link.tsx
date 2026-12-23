import { t } from '@app/lib/i18n';
import { Button } from '@ui';
import { Show } from 'solid-js';
import type { RequestDetails } from '../context/agent-requests-context';

/**
 * The request in full, on its own page, with the code that page shows too;
 * nothing when the host has none.
 */
export function RequestDetailsLink(props: {
  details: RequestDetails | undefined;
}) {
  return (
    <Show when={props.details}>
      {(details) => (
        <span class="ml-auto flex min-w-0 shrink-0 items-center gap-1">
          <Show when={details().code}>
            {(code) => (
              <span class="font-mono text-ink-muted" data-request-code>
                {t('agentRequests.code', { code: code() })}
              </span>
            )}
          </Show>
          <Button
            as="a"
            href={details().href}
            size="sm"
            variant="link"
            class="px-1"
            data-request-details
          >
            {t('agentRequests.details')}
          </Button>
        </span>
      )}
    </Show>
  );
}
