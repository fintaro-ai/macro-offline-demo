/**
 * Edit and Remove buttons on a sidebar tab's row in Customize sidebar (and
 * Settings → Dock): the tab's icon and name change here, next to where its
 * place is ordered.
 */
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import PencilIcon from '@icon/system/regular/pencil-simple.svg';
import TrashIcon from '@icon/system/regular/trash-simple.svg';
import { Button } from '@ui';
import { getOwner, Show } from 'solid-js';
import { useSidebarTabs } from '../store';
import { tabDocumentId } from '../tabs';
import { openSidebarTabDialog } from './connected-dialog';

export function SidebarTabRowActions(props: { navId: string; name: string }) {
  const store = useSidebarTabs();
  const owner = getOwner();
  return (
    <Show when={tabDocumentId(props.navId)}>
      {(documentId) => (
        <div class="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            class="size-7"
            aria-label={t('sidebarTabs.editNamed', { name: props.name })}
            tooltip={t('sidebarTabs.edit')}
            data-testid="sidebar-tab-edit"
            onClick={() =>
              openSidebarTabDialog(
                { documentId: documentId(), documentName: props.name },
                owner
              )
            }
          >
            <PencilIcon class="size-4 text-ink-muted" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            class="size-7"
            aria-label={t('sidebarTabs.removeNamed', { name: props.name })}
            tooltip={t('sidebarTabs.remove')}
            data-testid="sidebar-tab-remove"
            onClick={() => {
              store.remove(documentId());
              toast.success(t('sidebarTabs.removed'));
            }}
          >
            <TrashIcon class="size-4 text-ink-muted" />
          </Button>
        </div>
      )}
    </Show>
  );
}
