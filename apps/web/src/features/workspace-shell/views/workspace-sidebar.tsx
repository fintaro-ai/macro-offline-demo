import { ViewSidebar } from '@app/components/view-shell';
import { unreadLabel } from '@app/features/notifications-inbox/core/inbox-unread';
import { t } from '@app/lib/i18n';
import { SidebarOpenInSplitMenu } from '@components/app/app-sidebar/sidebar';
import { FooterActions } from '@components/app/sidebar-next/footer-actions';
import { useListNavAction } from '@components/app/sidebar-next/list-nav';
import { NavGlyph } from '@components/app/sidebar-next/nav-glyph';
import {
  isNavItemAvailable,
  SIDEBAR_NEXT_NAV_ITEMS,
  type SidebarNextNavItem,
} from '@components/app/sidebar-next/nav-items';
import { ReturnToCallButton } from '@components/app/sidebar-next/return-to-call-button';
import { useNavItemGates } from '@components/app/sidebar-next/use-nav-item-gates';
import { unreadDescription } from '@components/app/unread-description';
import { useNavigationUnread } from '@components/app/use-navigation-unread';
import { UserIcon } from '@core/component/UserIcon';
import { useUserId } from '@core/context/user';
import { hotkeyScopeNeutralAttribute } from '@core/dom-selectors';
import { UnreadCount } from '@entity/components/UnreadCount';
import { UnreadIndicator } from '@entity/components/UnreadIndicator';
import BrainIcon from '@icon/system/regular/brain.svg';
import ChatsCircleIcon from '@icon/system/regular/chats-circle.svg';
import SquaresFourIcon from '@icon/system/regular/squares-four.svg';
import WrenchIcon from '@icon/system/regular/wrench.svg';
import { isRealNamePart, useOwnUserName } from '@queries/auth/user-name-self';
import { For, Match, Show, Switch } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { match } from 'ts-pattern';
import { WorkspaceMark } from '../components/workspace-mark';
import {
  WORKSPACE_MORE_VIEWS,
  WORKSPACE_SCREENS,
  type WorkspaceScreen,
  type WorkspaceScreenId,
} from '../core/screens';

function screenLabel(id: WorkspaceScreenId) {
  return match(id)
    .with('dashboard', () => t('workspaceShell.screenDashboard'))
    .with('chat', () => t('workspaceShell.screenChat'))
    .with('brain', () => t('workspaceShell.screenBrain'))
    .with('workshop', () => t('workspaceShell.screenWorkshop'))
    .exhaustive();
}

function screenHint(id: WorkspaceScreenId) {
  return match(id)
    .with('dashboard', () => t('workspaceShell.screenDashboardHint'))
    .with('chat', () => t('workspaceShell.screenChatHint'))
    .with('brain', () => t('workspaceShell.screenBrainHint'))
    .with('workshop', () => t('workspaceShell.screenWorkshopHint'))
    .exhaustive();
}

function screenIcon(id: WorkspaceScreenId) {
  return match(id)
    .with('dashboard', () => SquaresFourIcon)
    .with('chat', () => ChatsCircleIcon)
    .with('brain', () => BrainIcon)
    .with('workshop', () => WrenchIcon)
    .exhaustive();
}

/** A screen of the workplace: a card that opens its view. */
function ScreenCard(props: {
  screen: WorkspaceScreen;
  item: SidebarNextNavItem;
  unread: boolean;
}) {
  const nav = useListNavAction(() => props.item);
  return (
    <SidebarOpenInSplitMenu content={nav.content} triggerClass="h-auto">
      {/* A navigation row like ViewSidebar.Item's, drawn as the shell's card. */}
      <button
        type="button"
        class="workspace-screen flex w-full items-center gap-3 p-2.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-accent"
        aria-description={props.unread ? t('nav.unreadItems') : undefined}
        data-active={nav.isActive() ? '' : undefined}
        data-workspace-screen={props.screen.id}
        aria-current={nav.isActive() ? 'page' : undefined}
        draggable={false}
        onMouseEnter={nav.preload}
        onFocus={nav.preload}
        onMouseDown={nav.onMouseDown}
        onClick={nav.onClick}
      >
        <span class="workspace-screen-icon flex size-9 shrink-0 items-center justify-center rounded-xl">
          <Dynamic
            component={screenIcon(props.screen.id)}
            class="size-[18px]"
            aria-hidden="true"
          />
        </span>
        <span class="flex min-w-0 flex-1 flex-col">
          <span class="flex items-center gap-1.5 truncate text-sm font-semibold text-ink">
            {screenLabel(props.screen.id)}
            <Show when={props.unread}>
              <UnreadIndicator active class="size-1.5" />
            </Show>
          </span>
          <span class="workspace-muted truncate text-xs">
            {screenHint(props.screen.id)}
          </span>
        </span>
      </button>
    </SidebarOpenInSplitMenu>
  );
}

/** A compact row for an app area that is not one of the screens. */
function AreaRow(props: {
  item: SidebarNextNavItem;
  unread: boolean;
  unreadCount?: number;
}) {
  const nav = useListNavAction(() => props.item);
  const count = () =>
    props.unread ? unreadLabel(props.unreadCount) : undefined;
  return (
    <SidebarOpenInSplitMenu content={nav.content} triggerClass="h-auto">
      <ViewSidebar.Item
        active={nav.isActive()}
        class="cursor-default"
        aria-description={
          props.unread
            ? (unreadDescription(props.unreadCount) ?? t('nav.unreadItems'))
            : undefined
        }
        draggable={false}
        data-sidebar-next-item={props.item.id}
        onMouseEnter={nav.preload}
        onFocus={nav.preload}
        onMouseDown={nav.onMouseDown}
        onClick={nav.onClick}
      >
        <ViewSidebar.Icon>
          <NavGlyph
            icon={props.item.icon}
            iconActive={props.item.iconActive}
            filled={nav.isActive()}
            class="size-4"
          />
        </ViewSidebar.Icon>
        <span class="min-w-0 flex-1 truncate">{props.item.label}</span>
        <Switch>
          <Match when={count()}>
            {(label) => <UnreadCount label={label()} class="ring-0" />}
          </Match>
          <Match when={props.unread}>
            <span aria-hidden="true" class="flex size-3.5 items-center">
              <UnreadIndicator active class="size-1.5" />
            </span>
          </Match>
        </Switch>
      </ViewSidebar.Item>
    </SidebarOpenInSplitMenu>
  );
}

/** The signed-in person: picture, name and the app's settings actions. */
function PersonFooter() {
  const userId = useUserId();
  const userName = useOwnUserName();
  const fullName = () => {
    const name = userName();
    return [name?.first_name, name?.last_name]
      .filter((part) => isRealNamePart(part))
      .join(' ');
  };
  return (
    <div class="flex shrink-0 items-center gap-2 border-t border-edge px-3 pt-2.5 pb-3">
      <Show when={userId()}>
        {(id) => (
          <UserIcon id={id()} size="md" name={fullName() || undefined} />
        )}
      </Show>
      <div class="min-w-0 flex-1">
        <div class="truncate text-sm leading-tight font-medium text-ink">
          {fullName()}
        </div>
      </div>
      <ReturnToCallButton />
      <FooterActions horizontal />
    </div>
  );
}

/**
 * The shell's sidebar in place of the app's: the wordmark, the workplace's
 * screens as cards, the other app areas below them, and the person at the
 * bottom. Desktop only; touch keeps the app's own navigation.
 */
export function WorkspaceSidebar() {
  const gates = useNavItemGates();
  const unread = useNavigationUnread();
  const available = () =>
    SIDEBAR_NEXT_NAV_ITEMS.filter((item) => isNavItemAvailable(item, gates()));
  const itemFor = (id: string) => available().find((item) => item.id === id);
  const moreItems = () =>
    WORKSPACE_MORE_VIEWS.map((id) => itemFor(id)).filter(
      (item): item is SidebarNextNavItem => item !== undefined
    );
  const homeItem = () => itemFor('home');

  return (
    <aside
      {...hotkeyScopeNeutralAttribute}
      aria-label={t('workspaceShell.navigation')}
      data-ui="workspace-sidebar"
      class="workspace-glass relative z-10 m-3 mr-0 flex h-[calc(100%-1.5rem)] w-60 shrink-0 flex-col"
    >
      <div class="px-4 pt-4 pb-3">
        <Show when={homeItem()} fallback={<WorkspaceMark size={26} />}>
          {(item) => <HomeMark item={item()} />}
        </Show>
        <div class="workspace-eyebrow mt-3">{t('workspaceShell.level')}</div>
      </div>

      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto pb-2">
        <nav
          aria-label={t('workspaceShell.screens')}
          class="flex flex-col gap-2 px-3"
        >
          <For each={WORKSPACE_SCREENS}>
            {(screen) => (
              <Show when={itemFor(screen.view)}>
                {(item) => (
                  <ScreenCard
                    screen={screen}
                    item={item()}
                    unread={unread.has(screen.view)}
                  />
                )}
              </Show>
            )}
          </For>
        </nav>

        <Show when={moreItems().length > 0}>
          <div class="workspace-eyebrow mt-5 mb-1 px-4">
            {t('workspaceShell.moreAreas')}
          </div>
          <ViewSidebar.Nav
            aria-label={t('workspaceShell.moreAreas')}
            class="px-(--sidebar-gutter)"
          >
            <For each={moreItems()}>
              {(item) => (
                <AreaRow
                  item={item}
                  unread={unread.has(item.id)}
                  unreadCount={unread.count(item.id)}
                />
              )}
            </For>
          </ViewSidebar.Nav>
        </Show>
      </div>

      <PersonFooter />
    </aside>
  );
}

/** The wordmark at the top, which opens the start page. */
function HomeMark(props: { item: SidebarNextNavItem }) {
  const nav = useListNavAction(() => props.item);
  return (
    <button
      type="button"
      class="block rounded-full outline-none focus-visible:outline-2 focus-visible:outline-accent"
      aria-label={t('workspaceShell.goHome')}
      onMouseDown={nav.onMouseDown}
      onClick={nav.onClick}
    >
      <WorkspaceMark size={26} />
    </button>
  );
}
