import { DEMO_MODE } from '@app/demo/mode';
import { t } from '@app/lib/i18n';
import { usePreference } from '@app/preferences/use-preference';
import { hotkeyScopeNeutralAttribute } from '@core/dom-selectors';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import SidebarSimpleIcon from '@icon/system/regular/sidebar-simple.svg';
import SignOutIcon from '@icon/system/regular/sign-out.svg';
import { createSignal, Show } from 'solid-js';
import { Avatar } from '../../components/avatar';
import { Marke } from '../../components/kugel';
import { SCREENS } from '../../core/nav';
import { createWorkplace } from './arbeitsplatz';
import { navTitle } from './labels';
import { MoreAreasMenu } from './more-areas';
import { NavLinks } from './nav-links';
import { PersonSwitchDialog } from './person-switch';
import { StageLeiste } from './stage-leiste';
import { ThemeToggle } from './theme-toggle';
import { useShell } from './use-shell';

/**
 * The frame's sidebar on desktops: the wordmark, the level's title, the
 * screens as mini desktops (level 1) or the list (IT and HR), and the person
 * with "Switch person", the app's other areas and light/dark.
 */
export function WorkspaceSidebar() {
  const shell = useShell();
  // Collapsed, the sidebar is a thin rail with the logo and the way back.
  const [collapsed, setCollapsed] = usePreference<boolean>(
    'macro:pref:workspace-sidebar:collapsed:v1',
    { default: false }
  );
  const [switching, setSwitching] = createSignal(false);
  // The frame's layout, to know which screens show in a window (their mini desktop is then left out)
  const workplace = createWorkplace({
    screens: shell.screens,
    active: shell.activeScreen,
    personaId: () => shell.persona()?.id,
    arbeitsweise: () => shell.data()?.einstellungen?.arbeitsweise,
    enabled: () => shell.workplace() && !isTouchDevice(),
  });
  const modules = () =>
    shell.nav()?.items.filter((i) => !SCREENS.some((s) => s.page === i.page)) ??
    [];
  const home = () => {
    const start = shell.data()?.startPage;
    if (start) shell.openPage(start);
  };
  return (
    <Show
      when={!collapsed()}
      fallback={
        <aside
          {...hotkeyScopeNeutralAttribute}
          data-seitenleiste
          data-seitenleiste-collapsed
          data-workspace-root
          aria-label={t('workspaceShell.navigation')}
          class="ws-glass relative z-30 m-3 mr-0 flex h-[calc(100%-1.5rem)] w-14 shrink-0 flex-col items-center gap-3 py-4 text-ws-ink"
        >
          <button
            type="button"
            class="block rounded-full outline-none focus-visible:outline-2 focus-visible:outline-ws-accent"
            aria-label={t('workspaceShell.goHome')}
            onClick={home}
          >
            <Marke size={26} text={false} />
          </button>
          <SidebarToggle
            label={t('workspaceShell.expandSidebar')}
            onClick={() => setCollapsed(false)}
          />
        </aside>
      }
    >
      <aside
        {...hotkeyScopeNeutralAttribute}
        data-seitenleiste
        data-workspace-root
        aria-label={t('workspaceShell.navigation')}
        class="ws-glass relative z-30 m-3 mr-0 flex h-[calc(100%-1.5rem)] w-60 shrink-0 flex-col text-ws-ink"
      >
        <div class="relative px-4 py-4">
          {/* The wordmark on the left, the app's areas and the fold on the right. */}
          <div class="absolute top-4 right-3 flex items-center gap-1">
            <MoreAreasMenu />
            <SidebarToggle
              label={t('workspaceShell.collapseSidebar')}
              onClick={() => setCollapsed(true)}
            />
          </div>
          {/* Leaves room for the buttons on the right; a long name is cut. */}
          <button
            type="button"
            class="block max-w-[calc(100%-4.25rem)] rounded-full outline-none focus-visible:outline-2 focus-visible:outline-ws-accent"
            aria-label={t('workspaceShell.goHome')}
            onClick={home}
          >
            <Marke size={22} />
          </button>
          <Show when={shell.nav()}>
            {(nav) => (
              <div class="ws-eyebrow mt-3">{navTitle(nav().title)}</div>
            )}
          </Show>
        </div>
        <Show
          when={shell.stage()}
          fallback={
            <NavLinks
              items={shell.nav()?.items ?? []}
              page={shell.page()}
              onOpen={shell.openPage}
            />
          }
        >
          <StageLeiste
            screens={shell.screens()}
            active={shell.activeScreen()}
            windowed={workplace.windowed()}
            page={shell.page()}
            modules={modules()}
            onOpen={shell.openPage}
          />
        </Show>
        <Show when={shell.persona()}>
          {(p) => (
            <Show
              when={shell.stage()}
              fallback={
                <div class="mt-auto border-t border-ws-line p-3">
                  <div class="flex items-center gap-2.5">
                    <Avatar name={p().name} farbe={p().farbe} size={34} />
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm font-medium">{p().name}</div>
                      <div class="truncate text-xs text-ws-muted">
                        {p().titel}
                      </div>
                    </div>
                  </div>
                  <div class="mt-2 flex items-center justify-between">
                    {/* Switching person is the demo's sign-in */}
                    <Show when={DEMO_MODE} fallback={<span />}>
                      <button
                        type="button"
                        class="ws-btn ws-btn-ghost !px-2 text-xs"
                        onClick={() => setSwitching(true)}
                      >
                        <SignOutIcon class="size-[15px]" aria-hidden="true" />{' '}
                        {t('workspaceShell.switchPerson')}
                      </button>
                    </Show>
                    <ThemeToggle />
                  </div>
                </div>
              }
            >
              {/* One compact row: more room for the mini desktops */}
              <div class="mt-auto flex items-center gap-2 border-t border-ws-line px-3 py-2.5">
                <Avatar name={p().name} farbe={p().farbe} size={32} />
                <div class="min-w-0 flex-1">
                  <div class="truncate text-sm leading-tight font-medium">
                    {p().name}
                  </div>
                  <div class="truncate text-[11px] text-ws-muted">
                    {p().titel}
                  </div>
                </div>
                <Show when={DEMO_MODE}>
                  <button
                    type="button"
                    onClick={() => setSwitching(true)}
                    class="grid h-8 w-8 place-items-center rounded-full text-ws-muted hover:bg-ws-glass-hi hover:text-ws-ink"
                    title={t('workspaceShell.switchPerson')}
                    aria-label={t('workspaceShell.switchPerson')}
                  >
                    <SignOutIcon class="size-[15px]" aria-hidden="true" />
                  </button>
                </Show>
                <ThemeToggle />
              </div>
            </Show>
          )}
        </Show>
        <Show when={DEMO_MODE}>
          <PersonSwitchDialog open={switching()} onOpenChange={setSwitching} />
        </Show>
      </aside>
    </Show>
  );
}

function SidebarToggle(props: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      data-seitenleiste-toggle
      class="grid size-8 place-items-center rounded-full text-ws-muted outline-none hover:bg-ws-glass-hi hover:text-ws-ink focus-visible:outline-2 focus-visible:outline-ws-accent"
      title={props.label}
      aria-label={props.label}
      onClick={props.onClick}
    >
      <SidebarSimpleIcon class="size-[18px]" aria-hidden="true" />
    </button>
  );
}
