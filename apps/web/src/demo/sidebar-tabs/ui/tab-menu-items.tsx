/**
 * The right-click actions of a sidebar tab, in the menus the rail and the
 * sidebar already have: Edit tab (icon and name) and Remove from sidebar.
 * They stand in for Hide / Unpin, which are about catalog entries.
 */
import { DEMO_MODE } from '@app/demo/mode';
import { t } from '@app/lib/i18n';
import { MenuItem, MenuSeparator } from '@core/component/ContextMenu';
import { toast } from '@core/component/Toast/Toast';
import PencilSimpleIcon from '@icon/system/regular/pencil-simple.svg?component-solid';
import XIcon from '@icon/system/regular/x.svg?component-solid';
import { getOwner, Show } from 'solid-js';
import { useSidebarTabs } from '../store';
import { isTabNavId, tabDocumentId } from '../tabs';
import { openSidebarTabDialog } from './connected-dialog';

/** Whether a nav id is a sidebar tab in a build that has them. */
export const isSidebarTabItem = (navId: string): boolean =>
  DEMO_MODE && isTabNavId(navId);

export function SidebarTabMenuItems(props: { navId: string; name: string }) {
  const store = useSidebarTabs();
  const owner = getOwner();
  return (
    <Show when={tabDocumentId(props.navId)}>
      {(documentId) => (
        <>
          <MenuSeparator />
          <MenuItem
            text={t('sidebarTabs.edit')}
            icon={PencilSimpleIcon}
            onClick={() =>
              openSidebarTabDialog(
                { documentId: documentId(), documentName: props.name },
                owner
              )
            }
          />
          <MenuItem
            text={t('sidebarTabs.remove')}
            icon={XIcon}
            onClick={() => {
              store.remove(documentId());
              toast.success(t('sidebarTabs.removed'));
            }}
          />
        </>
      )}
    </Show>
  );
}
