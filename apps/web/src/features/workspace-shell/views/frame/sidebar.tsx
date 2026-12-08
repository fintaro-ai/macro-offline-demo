import { t } from '@app/lib/i18n';
import { hotkeyScopeNeutralAttribute } from '@core/dom-selectors';
import SignOutIcon from '@icon/system/regular/sign-out.svg';
import { createSignal, Show } from 'solid-js';
import { Avatar } from '../../components/avatar';
import { Marke } from '../../components/kugel';
import { SCREENS } from '../../core/nav';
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
  const [switching, setSwitching] = createSignal(false);
  const modules = () =>
    shell.nav()?.items.filter((i) => !SCREENS.some((s) => s.page === i.page)) ??
    [];
  const home = () => {
    const start = shell.data()?.startPage;
    if (start) shell.openPage(start);
  };
  return (
    <aside
      {...hotkeyScopeNeutralAttribute}
      data-seitenleiste
      data-workspace-root
      aria-label={t('workspaceShell.navigation')}
      class="ws-glass relative z-30 m-3 mr-0 flex h-[calc(100%-1.5rem)] w-60 shrink-0 flex-col text-ws-ink"
    >
      <div class="relative px-4 py-4">
        <div class="absolute top-4 right-3">
          <MoreAreasMenu />
        </div>
        <button
          type="button"
          class="block rounded-full outline-none focus-visible:outline-2 focus-visible:outline-ws-accent"
          aria-label={t('workspaceShell.goHome')}
          onClick={home}
        >
          <Marke size={26} />
        </button>
        <Show when={shell.nav()}>
          {(nav) => <div class="ws-eyebrow mt-3">{navTitle(nav().title)}</div>}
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
                  <button
                    type="button"
                    class="ws-btn ws-btn-ghost !px-2 text-xs"
                    onClick={() => setSwitching(true)}
                  >
                    <SignOutIcon class="size-[15px]" aria-hidden="true" />{' '}
                    {t('workspaceShell.switchPerson')}
                  </button>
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
              <button
                type="button"
                onClick={() => setSwitching(true)}
                class="grid h-8 w-8 place-items-center rounded-full text-ws-muted hover:bg-ws-glass-hi hover:text-ws-ink"
                title={t('workspaceShell.switchPerson')}
                aria-label={t('workspaceShell.switchPerson')}
              >
                <SignOutIcon class="size-[15px]" aria-hidden="true" />
              </button>
              <ThemeToggle />
            </div>
          </Show>
        )}
      </Show>
      <PersonSwitchDialog open={switching()} onOpenChange={setSwitching} />
    </aside>
  );
}
