import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import EmptyStateNoAccessGraphic from '@design/empty-state-no-access.svg';
import { EmptyStatePanel, PillButton } from '@ui';
import { createSignal, Show } from 'solid-js';

/*
 * Kein Zugriff (SyncLogin demo). The no-access state for a shared resource,
 * on the same EmptyStatePanel layout as CrmAccessDenied (centered, top spacer
 * collapsed so the content sits at the top): the no-access graphic, a title,
 * the resource's name and one primary action to ask its owner for access.
 * Requesting only flips page state and shows a toast;
 * nothing is sent anywhere. The resource name is a fictional sample string
 * from the demo locale, not a real document. Demo tools only.
 */

function NoAccessContent() {
  const [requested, setRequested] = createSignal(false);

  const requestAccess = () => {
    if (requested()) return;
    setRequested(true);
    toast.success(t('demoSynclogin.noAccessRequestSent'));
  };

  return (
    <EmptyStatePanel
      centered
      topSpacerClass="grow-[0.5] basis-0 mobile:basis-0"
      graphic={EmptyStateNoAccessGraphic}
      graphicClass="mb-6"
      title={t('demoSynclogin.noAccessTitle')}
      description={t('demoSynclogin.noAccessResource')}
      descriptionClass="wrap-anywhere"
      primaryActionContent={
        <PillButton tone="cta" disabled={requested()} onClick={requestAccess}>
          {requested()
            ? t('demoSynclogin.noAccessRequested')
            : t('demoSynclogin.noAccessRequest')}
        </PillButton>
      }
    />
  );
}

/**
 * The access-denied state of a shared resource, with a request for access.
 * Renders nothing outside demo tools.
 */
export function NoAccessScreen() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <NoAccessContent />
    </Show>
  );
}
