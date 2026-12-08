import '../../look.css';
import { t } from '@app/lib/i18n';
import { useNavigate } from '@app/lib/split-router';
import { workspacePageRoute } from '@app/routes/routes';
import { FloatRegion } from '@components/app/mobile/float-regions/FloatRegion';
import { fireAndForget } from '@core/util/fireAndForget';
import { createEffect, type JSX, on, onCleanup, onMount, Show } from 'solid-js';
import { Marke } from '../../components/kugel';
import { createWorkplace, LayoutButtons, WorkplaceArea } from './arbeitsplatz';
import { Insel } from './insel';
import { Intro } from './intro';
import { navTitle } from './labels';
import { MobilLeiste, MobilMenue } from './mobil-nav';
import { ScreenWechsler } from './screen-wechsler';
import { TeamLeiste } from './team-leiste';
import { useShell } from './use-shell';

export { WorkspaceSidebar } from './sidebar';

/**
 * Turns the shell's look on for the whole document while mounted: the
 * stylesheet comes with this module, and `data-workspace-shell` on <html>
 * scopes its rules, so they never apply while the shell is off.
 */
export function WorkspaceShellLook() {
  onMount(() => {
    document.documentElement.dataset.workspaceShell = '';
    onCleanup(() => {
      delete document.documentElement.dataset.workspaceShell;
    });
  });
  return null;
}

/**
 * The frame around the page content: on phones the slim header with the
 * wordmark and the person menu; on level-1 pages and the app's own views the
 * team bar with the island, the screen switcher and the layout buttons; the
 * content in the workplace's layout; the intro once per session.
 */
export function WorkspaceMain(props: {
  touch: boolean;
  children: JSX.Element;
}) {
  const shell = useShell();
  const workplace = createWorkplace({
    screens: shell.screens,
    active: shell.activeScreen,
    arbeitsweise: () => shell.data()?.einstellungen?.arbeitsweise,
    enabled: () => shell.workplace() && !props.touch,
  });
  const home = () => {
    const start = shell.data()?.startPage;
    if (start) shell.openPage(start);
  };
  return (
    <div
      data-workspace-root
      class="flex size-full min-w-0 flex-col text-ws-ink"
      style={{ '--ws-team-unten': '0px' }}
    >
      <Show when={props.touch}>
        <header
          class="ws-glass z-30 mx-2 flex shrink-0 items-center gap-3 py-1.5 pr-1.5 pl-4"
          style={{ 'margin-top': 'calc(var(--safe-top, 0px) + 0.5rem)' }}
        >
          <button
            type="button"
            class="block"
            onClick={home}
            aria-label={t('workspaceShell.goHome')}
          >
            <Marke size={22} />
          </button>
          <div class="ws-eyebrow min-w-0 flex-1 truncate text-right !text-[10.5px]">
            <Show when={shell.nav()}>{(nav) => navTitle(nav().title)}</Show>
          </div>
          <Show when={shell.persona()}>
            {(p) => (
              <MobilMenue name={p().name} titel={p().titel} farbe={p().farbe} />
            )}
          </Show>
        </header>
      </Show>
      <Show when={shell.workplace() && shell.persona()}>
        <TeamLeiste
          touch={props.touch}
          onOpen={shell.openPage}
          insel={
            <Insel
              canSandbox={shell.screens().includes('sandbox')}
              onOpen={shell.openPage}
            />
          }
          switcher={
            <ScreenWechsler
              screens={shell.screens()}
              active={shell.activeScreen()}
              touch={props.touch}
              onOpen={shell.openPage}
            />
          }
          right={
            props.touch ? undefined : <LayoutButtons workplace={workplace} />
          }
        />
      </Show>
      <WorkplaceArea workplace={workplace} active={shell.activeScreen()}>
        {props.children}
      </WorkplaceArea>
      <Show when={shell.persona()}>
        {(p) => <Intro name={p().vorname ?? p().name} />}
      </Show>
      {/* Workspace pages have no app "New" pill on phones, like the original */}
      <Show when={props.touch}>
        <FloatRegion
          region="accessory"
          priority={50}
          active={() => shell.page() !== undefined}
        />
      </Show>
    </div>
  );
}

/** The phone's tab bar, in place of the app's dock while the shell is on. */
export function WorkspaceMobileTabs() {
  const shell = useShell();
  return (
    <Show when={(shell.nav()?.items.length ?? 0) > 1}>
      <MobilLeiste
        items={shell.nav()?.items ?? []}
        page={shell.page()}
        onOpen={shell.openPage}
      />
    </Show>
  );
}

let landedThisLoad = false;

/**
 * Opening the app lands on the person's start page, once per page load: Home
 * mounts this while nothing is open in it, and shows itself again when it
 * calls `onDone` (at once on later visits, or when the backend has no answer).
 */
export function WorkspaceStartRedirect(props: { onDone: () => void }) {
  const shell = useShell();
  const navigate = useNavigate();
  onMount(() => {
    if (landedThisLoad) props.onDone();
  });
  createEffect(
    on(
      () => [shell.data()?.startPage, shell.me.isError] as const,
      ([start, failed]) => {
        if (landedThisLoad) return;
        if (failed) {
          landedThisLoad = true;
          props.onDone();
          return;
        }
        if (!start) return;
        landedThisLoad = true;
        fireAndForget(
          navigate(
            { route: workspacePageRoute, params: { page: start } },
            { replace: true }
          ),
          'workspace-shell.start-page'
        );
      }
    )
  );
  return null;
}
