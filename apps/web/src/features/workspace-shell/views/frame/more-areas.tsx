import { t } from '@app/lib/i18n';
import { navigateToSidebarView } from '@components/app/app-sidebar/sidebar';
import { NavGlyph } from '@components/app/sidebar-next/nav-glyph';
import {
  isNavItemAvailable,
  SIDEBAR_NEXT_NAV_ITEMS,
  type SidebarNextNavItem,
} from '@components/app/sidebar-next/nav-items';
import { useNavItemGates } from '@components/app/sidebar-next/use-nav-item-gates';
import { useSplitLayout } from '@components/app/split-layout/layout';
import SquaresFourIcon from '@icon/system/regular/squares-four.svg';
import { Dropdown } from '@ui';
import { For } from 'solid-js';

/** The app's own views reachable from the frame, in this order, when available. */
const MORE_VIEWS = [
  'home',
  'notifications',
  'mail',
  'calendar',
  'tasks',
  'documents',
  'channels',
  'agents',
  'companies',
  'calls',
  'contracts',
  'passwords',
] as const;

/** The app's other areas (mail, calendar, tasks …) and how to open one. */
export function useMoreAreas() {
  const gates = useNavItemGates();
  const layout = useSplitLayout();
  const items = () =>
    MORE_VIEWS.map((id) =>
      SIDEBAR_NEXT_NAV_ITEMS.find(
        (item) => item.id === id && isNavItemAvailable(item, gates())
      )
    ).filter((item): item is SidebarNextNavItem => item !== undefined);
  const open = (item: SidebarNextNavItem) => {
    navigateToSidebarView({
      viewId: item.id,
      params: item.params,
      shiftKey: false,
      openWithSplit: layout.openWithSplit,
      referredFrom: 'sidebar',
    });
  };
  return { items, open };
}

/**
 * A quiet round button in the sidebar's footer whose menu opens the app's
 * other areas, so the sidebar itself stays the workplace's.
 */
export function MoreAreasMenu() {
  const areas = useMoreAreas();
  return (
    <Dropdown placement="top-start" gutter={8}>
      <Dropdown.Trigger
        appearance="bare"
        class="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ws-muted hover:bg-ws-glass-hi hover:text-ws-ink"
        aria-label={t('workspaceShell.moreAreas')}
        title={t('workspaceShell.moreAreas')}
      >
        <SquaresFourIcon class="size-[15px]" aria-hidden="true" />
      </Dropdown.Trigger>
      <Dropdown.Content class="min-w-[13rem]">
        <Dropdown.Group>
          <Dropdown.GroupLabel>
            {t('workspaceShell.moreAreas')}
          </Dropdown.GroupLabel>
          <For each={areas.items()}>
            {(item) => (
              <Dropdown.Item onSelect={() => areas.open(item)}>
                <NavGlyph icon={item.icon} class="size-4" />
                <span class="truncate">{item.label}</span>
              </Dropdown.Item>
            )}
          </For>
        </Dropdown.Group>
      </Dropdown.Content>
    </Dropdown>
  );
}
