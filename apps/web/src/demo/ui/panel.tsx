// The demo controls: a faint launcher button at the bottom right (above the
// phone dock on touch) opens a large overview dialog on desktop and a
// full-height sheet on touch: the demo's looks, features and files as cards
// (`overview.tsx`), with every earlier option on its Options tab.
import {
  interfaceLanguage,
  LANGUAGES,
  type Language,
  setInterfaceLanguage,
  t,
} from '@app/lib/i18n';
import { MobileDrawer } from '@components/app/mobile/MobileDrawer';
import { isMobile } from '@core/mobile/isMobile';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import BookOpenIcon from '@icon/system/regular/book-open.svg';
import ChatCircleIcon from '@icon/system/regular/chat-circle.svg';
import CheckSquareIcon from '@icon/system/regular/check-square.svg';
import CornersOutIcon from '@icon/system/regular/corners-out.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import EnvelopeIcon from '@icon/system/regular/envelope.svg';
import InfoIcon from '@icon/system/regular/info.svg';
import PaletteIcon from '@icon/system/regular/palette.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import PresentationIcon from '@icon/system/regular/presentation.svg';
import SidebarSimpleIcon from '@icon/system/regular/sidebar-simple.svg';
import SignOutIcon from '@icon/system/regular/sign-out.svg';
import UserPlusIcon from '@icon/system/regular/user-plus.svg';
import XIcon from '@icon/system/regular/x.svg';
import { useSetUserLanguageMutation } from '@queries/auth/user-language';
import { useNavigate } from '@solidjs/router';
import { Button, cn, Dialog, NavRow, Select, Tabs, Tooltip } from '@ui';
import {
  type Component,
  createEffect,
  createSignal,
  For,
  type JSX,
  on,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { useOfferedLiveAgent } from '../agent/ui/context';
import { financeEnabled } from '../finance/enabled';
import { demoNavShown, demoShows } from '../settings/access';
import { DemoSettingsSection } from '../settings/section';
import {
  demoSettingsReopenTab,
  takeDemoSettingsReopen,
} from '../settings/state';
import { getDemoStore } from '../store/current';
import { leaveDemoWorkspaceThemeFor } from '../workspace-theme/state';
import {
  demoSignedIn,
  restartOnboarding,
  showSignIn,
  switchLanguageSignedOut,
} from './actions';
import { BrandSelect } from './brand-select';
import { useDemoShell } from './context';
import {
  clearDockRestore,
  type DockRestore,
  dockPlacement,
  readDockRestore,
  setDockHandoff,
  takeDockHandoff,
} from './dock';
import { DockedFrame } from './docked-panel';
import { type DemoLiveEvent, demoPanelSections } from './extensions';
import {
  createLauncherGuard,
  DEMO_LAUNCHER_HOTKEY,
  LAUNCHER_WAKE_MS,
  launcherPressOf,
} from './launcher';
import {
  liveEventAvailable,
  playLiveEvent,
  playLiveSequence,
  slotEvents,
} from './live-events';
import { DemoOverview } from './overview';
import {
  createTriggerPlacement,
  type TriggerPlacement,
  triggerStyle,
} from './trigger-placement';

const BRANDING_STUDIO_ROUTE = '/branding-studio';

const LIVE_EVENT_ICONS: Record<string, Component<{ class?: string }>> = {
  message: ChatCircleIcon,
  email: EnvelopeIcon,
  task: CheckSquareIcon,
};

function SectionLabel(props: { children: JSX.Element }) {
  return (
    <div class="px-2 pt-1 text-[11px] font-medium uppercase tracking-wide text-ink-extra-muted">
      {props.children}
    </div>
  );
}

function PanelRow(props: {
  icon: Component<{ class?: string }>;
  label: string;
  description?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <NavRow
      class={cn(
        'min-h-8 items-start py-1.5 text-ink touch:min-h-11',
        props.danger && 'text-failure'
      )}
      disabled={props.disabled}
      onClick={() => props.onClick()}
    >
      <props.icon class="mt-0.5 size-4 shrink-0" />
      <span class="flex min-w-0 flex-1 flex-col items-start text-left">
        <span class="whitespace-normal">{props.label}</span>
        <Show when={props.description}>
          {(description) => (
            <span class="whitespace-normal text-xs font-normal text-ink-muted">
              {description()}
            </span>
          )}
        </Show>
      </span>
    </NavRow>
  );
}

type LanguageOption = { code: Language; nativeName: string };

/**
 * The interface languages of Macro's own picker, each by its own name. The
 * group is what the live agent finds the control by (`panelLanguageTarget`).
 */
function LanguageSelect(props: {
  value: Language;
  onChange: (language: Language) => void;
  disabled: boolean;
}) {
  const options = [...LANGUAGES];
  return (
    <div role="group" aria-label={t('demo.panelLanguage')} class="min-w-0">
      <Select<LanguageOption>
        class="min-w-36 max-w-48"
        options={options}
        optionValue="code"
        optionTextValue="nativeName"
        value={options.find((option) => option.code === props.value) ?? null}
        onChange={(option) => option && props.onChange(option.code)}
        disabled={props.disabled}
        disallowEmptySelection
      >
        <Select.Trigger
          aria-label={t('demo.panelLanguage')}
          class="settings-input w-full"
        >
          <Select.Value<LanguageOption>>
            {(state) => state.selectedOption().nativeName}
          </Select.Value>
          <Select.Icon />
        </Select.Trigger>
        <Select.Content class="max-w-[calc(100vw-1rem)]" portalScope="local">
          <Select.Listbox />
        </Select.Content>
      </Select>
    </div>
  );
}

function Divider() {
  return <div class="my-1 h-px shrink-0 bg-edge-muted" />;
}

/**
 * The language and the brand, always in view at the top of the controls:
 * the live agent's chapters open the controls and pick the language there.
 */
function QuickBar(props: { onClose: () => void }) {
  const shell = useDemoShell();
  const navigate = useNavigate();
  const setUserLanguage = useSetUserLanguageMutation();

  // Every interface language; the content follows as German or English
  // (`demoLocaleFor`), reloading only when that world changes.
  const changeLanguage = (language: Language) => {
    if (language === interfaceLanguage()) return;
    if (!demoSignedIn()) {
      shell.run(async () => {
        await switchLanguageSignedOut(language);
        return true;
      });
      return;
    }
    // The app's own language setting: the demo backend follows it with the
    // content of that language and reloads into it.
    shell.run(async () => {
      setInterfaceLanguage(language);
      await setUserLanguage.mutateAsync(language);
      return true;
    });
  };

  return (
    <div data-demo-quick-bar class="flex flex-wrap items-end gap-x-4 gap-y-2">
      <div class="flex min-w-0 flex-col gap-1">
        <span class="text-[13px] font-medium text-ink">
          {t('demo.panelLanguage')}
        </span>
        <LanguageSelect
          value={interfaceLanguage()}
          onChange={changeLanguage}
          disabled={shell.busy()}
        />
      </div>
      <div class="flex min-w-0 flex-1 basis-56 flex-col gap-1">
        <span class="text-[13px] font-medium text-ink">
          {t('demo.panelBrand')}
        </span>
        <BrandSelect
          label={t('demo.panelBrand')}
          onPicked={(kit) => leaveDemoWorkspaceThemeFor(kit.id, true)}
        />
      </div>
      <Show when={financeEnabled && demoNavShown('finance')}>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            props.onClose();
            navigate('/finance');
          }}
        >
          {interfaceLanguage() === 'de' ? 'Finanzen' : 'Finance'}
        </Button>
      </Show>
      <Show when={demoShows('demo-studio')}>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            props.onClose();
            navigate(BRANDING_STUDIO_ROUTE);
          }}
        >
          <PaletteIcon class="size-3.5 shrink-0" />
          {t('demo.panelOpenStudio')}
        </Button>
      </Show>
    </div>
  );
}

/** Every option the controls had before the overview; the Options tab. */
function OptionsBody(props: { onClose: () => void }) {
  const shell = useDemoShell();
  // Undefined without `?demo-tools`: the controls then offer no agent.
  const agent = useOfferedLiveAgent();
  const navigate = useNavigate();

  const then = (action: () => void) => () => {
    props.onClose();
    action();
  };

  const open = (route: string) => navigate(route);
  const playEvent = (event: DemoLiveEvent) => {
    props.onClose();
    shell.run(() => playLiveEvent(event, open));
  };

  return (
    <div data-demo-options class="mx-auto flex w-full max-w-xl flex-col gap-1">
      <DemoSettingsSection />
      <Divider />
      <PanelRow
        icon={BookOpenIcon}
        label={t('demo.panelGuide')}
        description={t('demo.panelGuideDescription')}
        onClick={then(() => shell.openGuide())}
      />
      <Show when={agent}>
        {(offered) => (
          <PanelRow
            icon={CursorIcon}
            label={t('demo.agentMenuItem')}
            description={t('demo.agentMenuItemDescription')}
            onClick={then(() => offered().openPanel())}
          />
        )}
      </Show>
      <Divider />
      <SectionLabel>{t('demo.panelLiveEvents')}</SectionLabel>
      <For each={slotEvents()}>
        {(event) => (
          <PanelRow
            icon={LIVE_EVENT_ICONS[event.kind] ?? PlayIcon}
            label={event.label()}
            description={
              liveEventAvailable(event) ? undefined : t('demo.liveUnavailable')
            }
            disabled={!liveEventAvailable(event) || shell.busy()}
            onClick={() => playEvent(event)}
          />
        )}
      </For>
      <PanelRow
        icon={PlayIcon}
        label={t('demo.liveAll')}
        disabled={
          shell.busy() ||
          !slotEvents().some((event) => liveEventAvailable(event))
        }
        onClick={then(() => {
          playLiveSequence(open);
        })}
      />
      <Divider />
      <SectionLabel>{t('demo.panelSession')}</SectionLabel>
      <PanelRow
        icon={ArrowCounterClockwiseIcon}
        label={t('demo.panelRestart')}
        disabled={shell.busy()}
        onClick={then(() => shell.openStart())}
      />
      <PanelRow
        icon={UserPlusIcon}
        label={t('demo.panelOnboarding')}
        disabled={shell.busy()}
        onClick={() =>
          shell.run(async () => {
            await restartOnboarding();
            return true;
          })
        }
      />
      <PanelRow
        icon={SignOutIcon}
        label={t('demo.panelSignOut')}
        disabled={shell.busy()}
        onClick={() =>
          shell.run(async () => {
            await showSignIn();
            return true;
          })
        }
      />
      <PanelRow
        icon={ArrowCounterClockwiseIcon}
        label={t('demo.panelReset')}
        danger
        disabled={shell.busy()}
        onClick={then(() => shell.confirmReset())}
      />
      <For each={demoPanelSections()}>
        {(section) => (
          <>
            <Divider />
            {section.render()}
          </>
        )}
      </For>
      <Divider />
      <PanelRow
        icon={InfoIcon}
        label={t('demo.panelAbout')}
        onClick={then(() => shell.openAbout())}
      />
    </div>
  );
}

type PanelTab = 'overview' | 'options';

/**
 * Everything the Demo button opens, the same on desktop and in the phone
 * sheet: the title, the language and brand, then the overview of every
 * look, feature and file (`overview.tsx`) or, on the Options tab, the
 * controls' options.
 */
function ControlsSurface(props: {
  compact: boolean;
  /** The panel is the column on the right: short header, expand and close. */
  docked?: boolean;
  initialTab: PanelTab;
  title: (children: string) => JSX.Element;
  description: (children: string) => JSX.Element;
}) {
  const shell = useDemoShell();
  // A dock, an undock or a soft reload remounts the controls: the surface
  // before left its tab and scroll position for this one to take.
  const carried = takeDockHandoff();
  const [tab, setTab] = createSignal<PanelTab>(
    carried?.tab ?? props.initialTab
  );
  let body: HTMLDivElement | undefined;
  /** The tab and scroll position, for the surface the dock moves them to. */
  const snapshot = (): DockRestore => ({
    at: Date.now(),
    tab: tab(),
    scroll: body?.scrollTop ?? 0,
  });
  const dockHere = () => {
    setDockHandoff(snapshot());
    shell.dockPanel();
  };
  // Each opening starts on the tab the shell asks for, also when the dialog
  // kept this content mounted while closed.
  createEffect(
    on(
      shell.panelOpen,
      (open) => {
        if (open) setTab(props.initialTab);
      },
      { defer: true }
    )
  );
  const close = () => shell.closePanel();
  const tabs = () => [
    { value: 'overview' as const, label: t('demoOverview.tabOverview') },
    { value: 'options' as const, label: t('demoOverview.tabOptions') },
  ];
  return (
    <div class="flex min-h-0 flex-1 flex-col">
      <div
        class={cn(
          'flex shrink-0 flex-col border-b border-edge-divider px-5 pt-5 touch:pt-1',
          props.compact ? 'gap-3 pb-3' : 'gap-4 pb-4'
        )}
      >
        <div class="flex items-start gap-3">
          <PresentationIcon class="mt-1 size-5 shrink-0 text-accent" />
          <div class="flex min-w-0 flex-1 flex-col">
            {props.title(t('demo.panelTitle'))}
            {props.description(t('demo.panelSubtitle'))}
          </div>
          <Show when={!props.docked}>
            <Button
              variant="ghost"
              size={isTouchDevice() ? 'sheet' : 'icon-sm'}
              data-demo-dock-button
              aria-label={t(
                dockPlacement({
                  touch: isTouchDevice(),
                  viewportWidth: window.innerWidth,
                }) === 'bottom'
                  ? 'demo.dockSheet'
                  : 'demo.dock'
              )}
              onClick={dockHere}
            >
              <SidebarSimpleIcon class="size-4" />
            </Button>
          </Show>
          <Show when={props.docked}>
            <Button
              variant="ghost"
              size="icon-sm"
              data-demo-undock
              aria-label={t('demo.undock')}
              onClick={() => {
                setDockHandoff(snapshot());
                shell.undockPanel();
              }}
            >
              <CornersOutIcon class="size-4" />
            </Button>
          </Show>
          <Show when={!props.compact || props.docked}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('demo.close')}
              onClick={close}
            >
              <XIcon class="size-4" />
            </Button>
          </Show>
        </div>
        {/* The phone sheet keeps its header short: the quick bar moves to Options. */}
        <Show when={!props.compact}>
          <QuickBar onClose={close} />
        </Show>
        <Tabs
          aria-label={t('demoOverview.tabsLabel')}
          options={tabs()}
          value={tab()}
          onChange={setTab}
          size="sm"
        />
      </div>
      <div
        data-demo-panel-body
        ref={(element) => {
          body = element;
        }}
        class="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-[calc(var(--safe-bottom,0px)+1.5rem)]"
      >
        <Show
          when={tab() === 'overview'}
          fallback={
            <>
              <Show when={props.compact}>
                <div class="pb-4">
                  <QuickBar onClose={close} />
                </div>
              </Show>
              <OptionsBody onClose={close} />
            </>
          }
        >
          <DemoOverview
            compact={props.compact}
            restore={carried}
            onClose={close}
            onOptions={() => setTab('options')}
          />
        </Show>
      </div>
    </div>
  );
}

/**
 * The launcher's dwell guard (`launcher.ts`) and the awake state a quick
 * first press shows until the second.
 */
function createLauncher() {
  const guard = createLauncherGuard();
  const [awake, setAwake] = createSignal(false);
  let sleep: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(sleep));
  /** Whether this press opens the controls; a quick one only wakes. */
  const opens = (event: MouseEvent): boolean => {
    clearTimeout(sleep);
    if (guard.press(launcherPressOf(event)) === 'open') {
      setAwake(false);
      return true;
    }
    setAwake(true);
    sleep = setTimeout(() => setAwake(false), LAUNCHER_WAKE_MS);
    return false;
  };
  /** Whether a finger lifted now ends a long press, which opens at once. */
  const released = (): boolean => {
    if (!guard.release()) return false;
    clearTimeout(sleep);
    setAwake(false);
    return true;
  };
  return {
    awake,
    opens,
    released,
    onPointerEnter: () => guard.enter(),
    onPointerLeave: () => guard.leave(),
    onPointerDown: () => guard.hold(),
  };
}

/**
 * The launcher's corner: faint at rest, full while hovered (it fades in over
 * the dwell time, so it is ready when it is solid), focused, awake or open.
 * The attribute is what the specs and scripts find it by.
 */
function LauncherCorner(props: {
  placement: TriggerPlacement;
  awake: boolean;
  children: JSX.Element;
}) {
  return (
    <div
      data-demo-shell-trigger
      data-awake={props.awake ? '' : undefined}
      class="fixed z-float opacity-30 transition-opacity duration-300 ease-out focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100 data-awake:opacity-100 motion-reduce:transition-none not-touch:hover:opacity-100"
      style={triggerStyle(props.placement)}
    >
      {props.children}
    </div>
  );
}

/**
 * The panel docked beside the live app (`docked-panel.tsx`): a column on the
 * right, or a bottom sheet on a phone and a narrow window. The look picked in
 * it shows live in the app beside or above it (`dock.css` makes the room).
 */
function DockedPanel(props: { initialTab: PanelTab }) {
  return (
    <DockedFrame>
      <ControlsSurface
        compact
        docked
        initialTab={props.initialTab}
        title={(text) => (
          <h2 class="text-base leading-6 font-semibold text-ink">{text}</h2>
        )}
        description={(text) => <p class="text-xs text-ink-muted">{text}</p>}
      />
    </DockedFrame>
  );
}

/** The launcher and the large overview dialog on desktop. */
function DesktopPanel(props: {
  placement: TriggerPlacement;
  launcherShown: boolean;
  initialTab: PanelTab;
}) {
  const shell = useDemoShell();
  const launcher = createLauncher();
  return (
    <>
      <Show when={props.launcherShown && !shell.panelDocked()}>
        <LauncherCorner placement={props.placement} awake={launcher.awake()}>
          <Tooltip
            label={t('demo.shellMenuItem')}
            shortcut={DEMO_LAUNCHER_HOTKEY}
            placement="left"
            as="span"
          >
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label={t('demo.shellTriggerLabel')}
              aria-haspopup="dialog"
              aria-expanded={shell.panelOpen()}
              onPointerEnter={launcher.onPointerEnter}
              onPointerLeave={launcher.onPointerLeave}
              onClick={(event: MouseEvent) => {
                if (shell.panelOpen()) shell.closePanel();
                else if (launcher.opens(event)) shell.openPanel();
              }}
            >
              <PresentationIcon class="size-4 shrink-0" />
            </Button>
          </Tooltip>
        </LauncherCorner>
      </Show>
      <Show when={shell.panelDocked()}>
        <DockedPanel initialTab={props.initialTab} />
      </Show>
      <Dialog
        open={shell.panelOpen() && !shell.panelDocked()}
        onOpenChange={(open) => (open ? shell.openPanel() : shell.closePanel())}
        position="center"
        layout="flex"
        class="h-[min(60rem,calc(100dvh-48px))] w-[min(88rem,calc(100vw-48px))]"
      >
        <div data-demo-panel class="flex min-h-0 flex-1 flex-col">
          <ControlsSurface
            compact={false}
            initialTab={props.initialTab}
            title={(text) => (
              <Dialog.Title class="text-lg leading-6 font-semibold text-ink">
                {text}
              </Dialog.Title>
            )}
            description={(text) => (
              <Dialog.Description class="text-sm text-ink-muted">
                {text}
              </Dialog.Description>
            )}
          />
        </div>
      </Dialog>
    </>
  );
}

/**
 * The phone and tablet sheet, full height, opened from the More menu or the
 * launcher; one card per row on a phone.
 */
function TouchPanel(props: { initialTab: PanelTab }) {
  const shell = useDemoShell();
  return (
    <>
      <Show when={shell.panelDocked()}>
        <DockedPanel initialTab={props.initialTab} />
      </Show>
      <MobileDrawer
        side="bottom"
        open={shell.panelOpen() && !shell.panelDocked()}
        onOpenChange={(open) => (open ? shell.openPanel() : shell.closePanel())}
        restoreFocus
      >
        <MobileDrawer.Portal>
          <MobileDrawer.Overlay />
          <MobileDrawer.Content
            data-demo-panel
            targetHeight={100}
            maxHeight={100}
          >
            <MobileDrawer.Handle />
            <ControlsSurface
              compact={isMobile()}
              initialTab={props.initialTab}
              title={(text) => (
                <MobileDrawer.Title class="text-base font-semibold text-ink">
                  {text}
                </MobileDrawer.Title>
              )}
              description={(text) => (
                <MobileDrawer.Description class="text-xs text-ink-muted">
                  {text}
                </MobileDrawer.Description>
              )}
            />
          </MobileDrawer.Content>
        </MobileDrawer.Portal>
      </MobileDrawer>
    </>
  );
}

/**
 * The launcher on touch: above the dock, or in the corner on pages without
 * it. A long press (timed from the finger going down to it coming up, or to
 * the browser's long-press menu, which it suppresses) or a second tap opens
 * the sheet. Opening twice is harmless when a click follows the long press.
 */
function TouchTrigger(props: { placement: TriggerPlacement }) {
  const shell = useDemoShell();
  const launcher = createLauncher();
  const release = () => {
    if (launcher.released()) shell.openPanel();
  };
  return (
    <LauncherCorner placement={props.placement} awake={launcher.awake()}>
      <Button
        variant="ghost"
        finish="island"
        size="icon-sm"
        class="select-none [-webkit-touch-callout:none]"
        aria-label={t('demo.shellTriggerLabel')}
        onPointerDown={launcher.onPointerDown}
        onPointerUp={release}
        onContextMenu={(event: MouseEvent) => {
          event.preventDefault();
          release();
        }}
        onClick={(event: MouseEvent) => {
          if (launcher.opens(event)) shell.openPanel();
        }}
      >
        <PresentationIcon class="size-6 shrink-0" />
      </Button>
    </LauncherCorner>
  );
}

export function DemoPanel(props: {
  /** The launcher button (`launcher.ts`, `demoLauncherShown`). */
  launcherShown: boolean;
}) {
  const placement = createTriggerPlacement();
  const shell = useDemoShell();
  // The Demo button opens the overview; a reopen after a settings reload
  // opens the tab the switch was changed in (Options, or the overview's
  // Modules).
  const [initialTab, setInitialTab] = createSignal<PanelTab>('overview');
  // Later openings start on the overview again: reset once the panel closes,
  // whenever its content mounted.
  createEffect(
    on(
      shell.panelOpen,
      (open, wasOpen) => {
        if (wasOpen && !open) setInitialTab('overview');
      },
      { defer: true }
    )
  );
  // A switch that needed a reload reopens the controls it was changed in,
  // once the demo's data is there: the controls read it.
  // A look that reloaded the page left a record: dock the controls again on
  // the tab and scroll position they had, once the demo's data is there.
  onMount(() => {
    const restore = readDockRestore();
    if (!restore) return;
    // Cleared only once docked: a look can reload the page a second time
    // while it settles, and the next load must still find the record.
    fireAndForget(
      (async () => {
        await getDemoStore().ready;
        setDockHandoff(restore);
        shell.dockPanel();
        clearDockRestore();
      })(),
      'demo-dock-restore'
    );
  });
  onMount(() => {
    if (!takeDemoSettingsReopen()) return;
    fireAndForget(
      (async () => {
        await getDemoStore().ready;
        setInitialTab(demoSettingsReopenTab());
        shell.openPanel();
      })(),
      'demo-settings-reopen'
    );
  });
  return (
    <Show
      when={isTouchDevice()}
      fallback={
        <DesktopPanel
          placement={placement()}
          launcherShown={props.launcherShown && !placement().hidden}
          initialTab={initialTab()}
        />
      }
    >
      <Show
        when={
          props.launcherShown && !placement().hidden && !shell.panelDocked()
        }
      >
        <TouchTrigger placement={placement()} />
      </Show>
      <TouchPanel initialTab={initialTab()} />
    </Show>
  );
}
