/**
 * Opens the sidebar tab dialog from anywhere (a row's button, a header, a
 * menu item) without the caller owning a dialog: the dialog mounts on the
 * page's body under the caller's owner, so the user context and store reach
 * it, and tears itself down once it has closed.
 */
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { createSignal, type Owner, runWithOwner } from 'solid-js';
import { render } from 'solid-js/web';
import { useSidebarTabs } from '../store';
import { SidebarTabDialog } from './tab-dialog';

export type SidebarTabRequest = {
  documentId: string;
  /** The artifact's own name, where the tab has no name of its own yet. */
  documentName: string;
};

/** Long enough for the dialog's closing motion before it is torn down. */
const TEAR_DOWN_MS = 400;

/** The dialog over the person's store: Add, Save and Remove take effect. */
export function ConnectedSidebarTabDialog(props: {
  request: SidebarTabRequest;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const store = useSidebarTabs();
  return (
    <SidebarTabDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      documentId={props.request.documentId}
      documentName={props.request.documentName}
      existing={store.find(props.request.documentId)}
      onSubmit={(tab) => {
        const existed = store.has(tab.documentId);
        store.upsert(tab, props.request.documentName);
        toast.success(
          existed ? t('sidebarTabs.saved') : t('sidebarTabs.added')
        );
      }}
      onRemove={() => {
        store.remove(props.request.documentId);
        toast.success(t('sidebarTabs.removed'));
      }}
    />
  );
}

/**
 * Opens the dialog for an artifact: Add when it is not a tab yet, Edit when
 * it is. `owner` is the caller's `getOwner()`, taken while it was set up.
 */
export function openSidebarTabDialog(
  request: SidebarTabRequest,
  owner: Owner | null
): void {
  const host = document.createElement('div');
  host.dataset.sidebarTabDialogHost = '';
  document.body.appendChild(host);
  runWithOwner(owner, () => {
    const [open, setOpen] = createSignal(true);
    const dispose = render(
      () => (
        <ConnectedSidebarTabDialog
          request={request}
          open={open()}
          onOpenChange={(next) => {
            if (next) return;
            setOpen(false);
            setTimeout(() => {
              dispose();
              host.remove();
            }, TEAR_DOWN_MS);
          }}
        />
      ),
      host
    );
  });
}
