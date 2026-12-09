/**
 * The Add to sidebar button of an HTML artifact, demo builds only: an icon on
 * an Artifacts row, an icon in the header of the page opened in Drive, and a
 * `BlockTool` for the Code block's header and title menu. All open the icon
 * selector; a page that already is a tab says so and edits it instead.
 */
import { DEMO_MODE } from '@app/demo/mode';
import { t } from '@app/lib/i18n';
import type { BlockTool } from '@components/app/block-tool';
import { HeaderActionButton } from '@components/app/HeaderActionButton';
import SidebarIcon from '@icon/system/regular/sidebar-simple.svg';
import { Button, cn } from '@ui';
import { getOwner, Show } from 'solid-js';
import { useSidebarTabs } from '../store';
import { openSidebarTabDialog } from './connected-dialog';

/** What the button of one artifact says and does. */
function useSidebarTabAction(
  documentId: () => string,
  documentName: () => string
) {
  const store = useSidebarTabs();
  const owner = getOwner();
  const added = () => store.has(documentId());
  const name = () => store.find(documentId())?.name ?? documentName();
  return {
    added,
    label: () =>
      added()
        ? t('sidebarTabs.editNamed', { name: name() })
        : t('sidebarTabs.addNamed', { name: name() }),
    tooltip: () => (added() ? t('sidebarTabs.edit') : t('sidebarTabs.add')),
    open: () =>
      openSidebarTabDialog(
        { documentId: documentId(), documentName: documentName() },
        owner
      ),
  };
}

/** The icon button of an Artifacts row. */
export function SidebarTabRowButton(props: {
  documentId: string;
  name: string;
}) {
  const action = useSidebarTabAction(
    () => props.documentId,
    () => props.name
  );
  return (
    <Show when={DEMO_MODE}>
      <Button
        variant="ghost"
        size="icon-sm"
        class={cn(
          'shrink-0 touch:size-11',
          action.added() ? 'text-accent-ink' : 'text-ink-muted'
        )}
        aria-label={action.label()}
        aria-pressed={action.added()}
        data-testid="artifact-sidebar-tab"
        data-sidebar-tab={action.added() ? 'on' : 'off'}
        tooltip={action.tooltip()}
        onClick={(event: MouseEvent) => {
          // The row opens its page on a click; this only opens the selector.
          event.stopPropagation();
          action.open();
        }}
        onKeyDown={(event: KeyboardEvent) => event.stopPropagation()}
      >
        <SidebarIcon class="size-4" />
      </Button>
    </Show>
  );
}

/** The icon button of an HTML page's header in Drive. */
export function SidebarTabHeaderButton(props: {
  documentId: string;
  name: string;
}) {
  const action = useSidebarTabAction(
    () => props.documentId,
    () => props.name
  );
  return (
    <Show when={DEMO_MODE}>
      <Button
        variant="ghost"
        size="icon-sm"
        class={action.added() ? 'text-accent-ink' : 'text-ink-muted'}
        aria-label={action.label()}
        aria-pressed={action.added()}
        data-testid="artifact-sidebar-tab"
        data-sidebar-tab={action.added() ? 'on' : 'off'}
        tooltip={action.tooltip()}
        onClick={() => action.open()}
      >
        <SidebarIcon class="size-4" />
      </Button>
    </Show>
  );
}

/**
 * The page header's action, as a `BlockTool`: its own button in the header, a
 * row in the title menu. Create it where the header sets up.
 */
export function useSidebarTabBlockTool(
  documentId: () => string,
  documentName: () => string
): BlockTool {
  const action = useSidebarTabAction(documentId, documentName);
  return {
    group: 'most-used',
    label: action.tooltip,
    icon: SidebarIcon,
    action: action.open,
    condition: () => DEMO_MODE,
    isActive: action.added,
    buttonComponent: (control) => (
      <HeaderActionButton
        grouped={control.grouped}
        label={action.tooltip()}
        tooltip={action.tooltip()}
        icon={<SidebarIcon class="size-4 shrink-0" />}
        class={cn(action.added() && 'text-accent-ink')}
        onClick={action.open}
      />
    ),
  };
}
