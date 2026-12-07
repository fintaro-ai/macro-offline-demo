// The demo controls: a faint launcher button at the bottom right (above the
// phone dock on touch) opens a popover on desktop and a sheet on touch.
import {
  interfaceLanguage,
  LANGUAGES,
  type Language,
  setInterfaceLanguage,
  t,
} from '@app/lib/i18n';
import { MobileDrawer } from '@components/app/mobile/MobileDrawer';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowCounterClockwiseIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import BookOpenIcon from '@icon/system/regular/book-open.svg';
import ChatCircleIcon from '@icon/system/regular/chat-circle.svg';
import CheckSquareIcon from '@icon/system/regular/check-square.svg';
import CursorIcon from '@icon/system/regular/cursor.svg';
import EnvelopeIcon from '@icon/system/regular/envelope.svg';
import InfoIcon from '@icon/system/regular/info.svg';
import PaletteIcon from '@icon/system/regular/palette.svg';
import PlayIcon from '@icon/system/regular/play.svg';
import PresentationIcon from '@icon/system/regular/presentation.svg';
import SignOutIcon from '@icon/system/regular/sign-out.svg';
import UserPlusIcon from '@icon/system/regular/user-plus.svg';
import { Popover } from '@kobalte/core/popover';
import { useSetUserLanguageMutation } from '@queries/auth/user-language';
import { useNavigate } from '@solidjs/router';
import { Button, cn, NavRow, Select, Tooltip } from '@ui';
import {
  type Component,
  createSignal,
  For,
  type JSX,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { useOfferedLiveAgent } from '../agent/ui/context';
import { demoShows } from '../settings/access';
import { DemoSettingsSection } from '../settings/section';
import { takeDemoSettingsReopen } from '../settings/state';
import { getDemoStore } from '../store/current';
import {
  demoSignedIn,
  restartOnboarding,
  showSignIn,
  switchLanguageSignedOut,
} from './actions';
import { BrandSelect } from './brand-select';
import { useDemoShell } from './context';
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

const BRANDING_STUDIO_ROUTE = '/branding-studio';

const LIVE_EVENT_ICONS: Record<string, Component<{ class?: string }>> = {
  message: ChatCircleIcon,
  email: EnvelopeIcon,
  task: CheckSquareIcon,
};

/**
 * Where the launcher sits: the bottom right corner, clear of a rail docked
 * right or at the bottom (`--dock-inset-*`) and of the safe areas; on a phone
 * above the dock. `aboveDock` is the dock's distance from the bottom edge.
 */
type TriggerPlacement = { aboveDock: number | undefined; hidden?: boolean };

/** The corner gap: tight on desktop, a thumb's width more on touch. */
const EDGE = 8;
const TOUCH_EDGE = 12;
const DOCK_GAP = 8;

function measureTrigger(): TriggerPlacement {
  // A page that fills a phone with its own chrome (a UI kit variant) has no
  // free corner for the launcher; it marks itself and leaves via its own exit.
  if (document.querySelector('[data-demo-trigger-hidden]')) {
    return { aboveDock: undefined, hidden: true };
  }
  if (!isTouchDevice()) return { aboveDock: undefined };
  const dock = document.querySelector('[data-mobile-dock-island]');
  const box = dock?.getBoundingClientRect();
  // A dock slid away below the screen leaves the corner free.
  if (!box || box.height === 0 || box.top >= window.innerHeight) {
    return { aboveDock: undefined };
  }
  return { aboveDock: Math.round(window.innerHeight - box.top) + DOCK_GAP };
}

function triggerStyle(placement: TriggerPlacement): JSX.CSSProperties {
  const edge = isTouchDevice() ? TOUCH_EDGE : EDGE;
  return {
    right: `calc(${edge}px + var(--safe-right, 0px) + var(--dock-inset-right, 0px))`,
    bottom:
      placement.aboveDock === undefined
        ? `calc(${edge}px + var(--safe-bottom, 0px) + var(--dock-inset-bottom, 0px))`
        : `${placement.aboveDock}px`,
  };
}

const PLACEMENT_POLL_MS = 1000;

/** Follows the phone dock and pages that take the corner, which come and go. */
function createTriggerPlacement() {
  const [placement, setPlacement] = createSignal<TriggerPlacement>(
    measureTrigger()
  );
  onMount(() => {
    const update = () => {
      const next = measureTrigger();
      const current = placement();
      if (
        next.aboveDock !== current.aboveDock ||
        next.hidden !== current.hidden
      )
        setPlacement(next);
    };
    update();
    const timer = setInterval(update, PLACEMENT_POLL_MS);
    window.addEventListener('resize', update);
    onCleanup(() => {
      clearInterval(timer);
      window.removeEventListener('resize', update);
    });
  });
  return placement;
}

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

/** Everything the controls offer; the same on desktop and in the phone sheet. */
function PanelBody(props: { onClose: () => void }) {
  const shell = useDemoShell();
  // Undefined without `?demo-tools`: the controls then offer no agent.
  const agent = useOfferedLiveAgent();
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
    <div class="flex flex-col gap-1">
      <div class="flex flex-col gap-2 px-2 pb-1">
        <div class="flex items-center justify-between gap-3">
          <span class="text-[13px] font-medium text-ink">
            {t('demo.panelLanguage')}
          </span>
          <LanguageSelect
            value={interfaceLanguage()}
            onChange={changeLanguage}
            disabled={shell.busy()}
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-medium text-ink">
              {t('demo.panelBrand')}
            </span>
            <Show when={demoShows('demo-studio')}>
              <Button
                variant="ghost"
                size="xs"
                onClick={then(() => navigate(BRANDING_STUDIO_ROUTE))}
              >
                <PaletteIcon class="size-3.5 shrink-0" />
                {t('demo.panelOpenStudio')}
              </Button>
            </Show>
          </div>
          <BrandSelect label={t('demo.panelBrand')} />
        </div>
      </div>
      <Divider />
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

function PanelHeader() {
  return (
    <div class="flex items-start gap-2 px-2 pt-1 pb-2">
      <PresentationIcon class="mt-0.5 size-4 shrink-0 text-accent" />
      <div class="flex min-w-0 flex-1 flex-col">
        <Popover.Title class="text-sm font-semibold text-ink">
          {t('demo.panelTitle')}
        </Popover.Title>
        <Popover.Description class="text-xs text-ink-muted">
          {t('demo.panelSubtitle')}
        </Popover.Description>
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

/** The launcher and its popover on desktop. */
function DesktopPanel(props: {
  placement: TriggerPlacement;
  launcherShown: boolean;
}) {
  const shell = useDemoShell();
  const launcher = createLauncher();
  // Set by the trigger's click, read by the open request the click makes.
  let pressOpens = false;
  return (
    <Popover
      open={shell.panelOpen()}
      onOpenChange={(open) => {
        if (!open) shell.closePanel();
        else if (pressOpens) shell.openPanel();
        pressOpens = false;
      }}
      placement="top-end"
      gutter={8}
      // The panel mounts and unmounts with the shell's state below, not
      // through Kobalte's presence: presence waits on close for an exit
      // animation once it missed the open animation's start, and the panel
      // then stayed on screen after Escape.
      forceMount
    >
      {/* The popover's anchor covers the button and stays in the corner
          while the button is hidden, so Alt+Shift+D opens the controls in
          the same place. */}
      <Popover.Anchor
        aria-hidden="true"
        class="pointer-events-none fixed size-7"
        style={triggerStyle(props.placement)}
      />
      <Show when={props.launcherShown}>
        <LauncherCorner placement={props.placement} awake={launcher.awake()}>
          <Tooltip
            label={t('demo.shellMenuItem')}
            shortcut={DEMO_LAUNCHER_HOTKEY}
            placement="left"
            as="span"
          >
            <Popover.Trigger
              as={Button}
              variant="secondary"
              size="icon-sm"
              aria-label={t('demo.shellTriggerLabel')}
              onPointerEnter={launcher.onPointerEnter}
              onPointerLeave={launcher.onPointerLeave}
              onClick={(event: MouseEvent) => {
                pressOpens = shell.panelOpen() || launcher.opens(event);
              }}
            >
              <PresentationIcon class="size-4 shrink-0" />
            </Popover.Trigger>
          </Tooltip>
        </LauncherCorner>
      </Show>
      <Show when={shell.panelOpen()}>
        <Popover.Portal>
          <Popover.Content
            data-demo-panel
            class="menu-surface z-modal flex max-h-[min(720px,calc(100dvh-72px))] w-84 flex-col overflow-y-auto p-2 outline-none animate-menu-open"
          >
            <PanelHeader />
            <PanelBody onClose={() => shell.closePanel()} />
          </Popover.Content>
        </Popover.Portal>
      </Show>
    </Popover>
  );
}

/** The phone sheet, opened from the More menu or the island on sign-in pages. */
function TouchPanel() {
  const shell = useDemoShell();
  return (
    <MobileDrawer
      side="bottom"
      open={shell.panelOpen()}
      onOpenChange={(open) => (open ? shell.openPanel() : shell.closePanel())}
      restoreFocus
    >
      <MobileDrawer.Portal>
        <MobileDrawer.Overlay />
        <MobileDrawer.Content data-demo-panel targetHeight={85}>
          <MobileDrawer.Handle />
          <div class="flex items-start gap-2 px-5 pb-2">
            <PresentationIcon class="mt-0.5 size-5 shrink-0 text-accent" />
            <div class="flex min-w-0 flex-1 flex-col">
              <MobileDrawer.Title class="text-base font-semibold text-ink">
                {t('demo.panelTitle')}
              </MobileDrawer.Title>
              <MobileDrawer.Description class="text-xs text-ink-muted">
                {t('demo.panelSubtitle')}
              </MobileDrawer.Description>
            </div>
          </div>
          <MobileDrawer.ScrollBody class="px-3">
            <PanelBody onClose={() => shell.closePanel()} />
          </MobileDrawer.ScrollBody>
        </MobileDrawer.Content>
      </MobileDrawer.Portal>
    </MobileDrawer>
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
  // A switch that needed a reload reopens the controls it was changed in,
  // once the demo's data is there: the controls read it.
  onMount(() => {
    if (!takeDemoSettingsReopen()) return;
    fireAndForget(
      (async () => {
        await getDemoStore().ready;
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
        />
      }
    >
      <Show when={props.launcherShown && !placement().hidden}>
        <TouchTrigger placement={placement()} />
      </Show>
      <TouchPanel />
    </Show>
  );
}
