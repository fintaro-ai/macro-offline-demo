/**
 * Fensterbank: a UI kit over Macro (see README.md). Its own launcher beside
 * one live frame of the real Macro app, driven by `createFrameEngine`.
 * On desktop and tablet Macro's panes are the windows of a see-through
 * desk (`?demo-layout=float`); a launcher press opens or raises a module's
 * window (`engine.window`), and `<id>.window_open` times it. Phones get the
 * frame in Macro's phone layout and a bottom bar.
 */
import { t } from '@app/lib/i18n';
import {
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  Show,
  untrack,
} from 'solid-js';
import { getDemoStore } from '../../store/current';
import { startVariantBridge } from '../frame-env';
import {
  VARIANT_VIEW,
  type VariantKey,
  type VariantNavMessage,
  type VariantRect,
  type VariantWindowsMessage,
} from '../frame-messages';
import { kitBrandTokens, useKitBrand } from '../kit/brand';
import { createFrameEngine } from '../kit/frame-engine';
import { altDigit, typingIn } from '../kit/keys';
import {
  createSystemDark,
  KIT_PHONE_MAX_WIDTH,
  KitRoot,
  type KitShellProps,
} from '../kit/kit-root';
import {
  idAt,
  type KitModuleGroup,
  launchAction,
  liveModules,
  moduleGroups,
  moduleMeta,
  navItemOf,
  phoneModules,
  windowMarks,
} from '../kit/launcher';
import { LiveFrame } from '../kit/live-frame';
import { browserStorage } from '../kit/persist';
import { createWindowOpenTracker } from '../kit/window-open';
import { isLive, NATIVE_VIEWS, OWN_LOOK } from './catalog';
import { Launcher } from './launcher';
import { kitStore } from './state';
import './fensterbank.css';

/** A Macro module's own route. */
function moduleRoute(id: string): string {
  return navItemOf(id)?.href ?? `/${id}`;
}

export function FensterbankShell(props: KitShellProps) {
  const storage = browserStorage();
  const saved = kitStore.load(storage);
  const [width, setWidth] = createSignal(window.innerWidth);
  const phone = () => width() <= KIT_PHONE_MAX_WIDTH;
  /** What the kit shows: a Macro module, or one of its own views. */
  const [active, setActive] = createSignal(saved.active);
  const systemDark = createSystemDark();
  const theme = () => (systemDark() ? 'dark' : 'light');
  const brand = useKitBrand({ follow: () => saved.followBrand, theme });

  const startAt = isLive(saved.active) ? saved.active : 'home';
  const engine = createFrameEngine({
    spanPrefix: 'fensterbank',
    startAt,
    route: moduleRoute(startAt),
    phone: untrack(phone),
    isLive,
    kindOf: (id) => (isLive(id) ? 'macro' : 'native'),
    liveIds: () => live().map((item) => item.id),
  });
  const live = () => liveModules(engine.state.nav, isLive);
  const nativeIds = NATIVE_VIEWS.map((view) => view.id);
  const groups = createMemo(() => moduleGroups(live(), nativeIds));
  /** A phone's bar: four of Macro's modules, then the kit's own views. */
  const phoneGroups = (): KitModuleGroup[] => [
    { id: 'start', ids: phoneModules(live().map((item) => item.id)) },
    ...(nativeIds.length > 0
      ? [{ id: 'native' as const, ids: nativeIds }]
      : []),
  ];
  /** Macro's panes float as windows everywhere but on a phone. */
  const desk = () => props.layout === 'windows' && !engine.start().phone;
  const tracker = createWindowOpenTracker('fensterbank');
  const marks = createMemo(() => windowMarks(engine.windows()));
  let deskHost: HTMLDivElement | undefined;
  /** Launcher entry `id`'s box in the frame's pixels: a window flies out of it. */
  const launcherBox = (id: string): VariantRect | undefined => {
    const entry = document.querySelector(`[data-kit-launch="${id}"]`);
    if (!entry || !deskHost) return undefined;
    const box = entry.getBoundingClientRect();
    const origin = deskHost.getBoundingClientRect();
    return {
      left: box.left - origin.left,
      top: box.top - origin.top,
      width: box.width,
      height: box.height,
    };
  };
  const frontModule = () => {
    const front = [...engine.windows()]
      .reverse()
      .find((win) => win.state !== 'min');
    return front?.viewId ?? front?.native;
  };

  const remember = (id: string) => {
    setActive(id);
    kitStore.save(storage, { ...saved, active: id });
  };

  /** A launcher press: open (or raise) the module, or show a kit view. */
  const open = (id: string, newWindow = false) => {
    if (!isLive(id)) {
      engine.instant(id, engine.at());
      remember(id);
      return;
    }
    const fromView = !isLive(active());
    remember(id);
    if (desk()) {
      const mark = marks()[id];
      if (launchAction(mark, { newWindow }) === 'home') {
        engine.send({ type: VARIANT_VIEW, viewId: id });
        return;
      }
      const trace = tracker.start(id, { mark, newWindow, from: 'launcher' });
      engine.window(
        { op: 'open', viewId: id, newWindow, from: launcherBox(id) },
        { trace }
      );
      return;
    }
    // Back from a kit view, the frame shows the module as it was; a press
    // on the module in front takes it home, as its sidebar row would.
    if (engine.show(id) || fromView) return;
    engine.send({ type: VARIANT_VIEW, viewId: id });
  };

  const onNav = (nav: VariantNavMessage) => {
    engine.nav(nav);
    if (desk()) return;
    const shown = nav.active;
    if (!shown || !isLive(shown) || !isLive(active())) return;
    if (shown !== engine.at() && engine.settled()) {
      engine.follow(shown);
      remember(shown);
    }
  };
  const onWindows = (report: VariantWindowsMessage) => {
    engine.windowsReport(report);
    tracker.report(engine.windows());
  };
  const onFrameKey = (key: VariantKey) => {
    if (key.key === 'tab') {
      const id = idAt(key.n, groups());
      if (id) open(id);
    } else if (key.key === 'escape' && !isLive(active())) {
      remember(engine.at());
    }
  };
  const onReload = () => {
    engine.reload();
    if (isLive(active())) engine.show(active());
  };

  onMount(() => {
    // The page's writes reach the frame, and the frame's reach the page.
    const bridge = startVariantBridge(getDemoStore());
    onCleanup(() => bridge.stop());
    const onResize = () => {
      const wasPhone = phone();
      setWidth(window.innerWidth);
      if (phone() === wasPhone) return;
      // Once per crossing: a new frame in the other layout.
      const tab = isLive(active()) ? active() : engine.at();
      engine.restart(phone(), tab, moduleRoute(tab));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (typingIn(event)) return;
      const n = altDigit(event);
      const id = n === undefined ? undefined : idAt(n, groups());
      if (!id) return;
      event.preventDefault();
      open(id);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      engine.dispose();
      tracker.dispose();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  /** The launcher entry in front. */
  const current = () => {
    if (desk() && isLive(active())) return frontModule();
    return active();
  };

  return (
    <KitRoot
      variant={props.variant}
      kit={props.kit}
      layout={props.layout}
      width={width()}
      theme={theme()}
      class="fb-root"
      data-demo-trigger-hidden={phone() ? '' : undefined}
      style={kitBrandTokens(brand.brand(), OWN_LOOK)}
    >
      <Launcher
        groups={phone() ? phoneGroups() : groups()}
        active={current()}
        nav={engine.state.nav}
        marks={marks()}
        phone={phone()}
        brandName={brand.name() ?? 'Fensterbank'}
        onOpen={open}
        onPreload={engine.preload}
        onSearch={() => engine.command('search')}
        onCreate={() => engine.command('create')}
        onExit={props.onExit}
      />
      <main class="fb-main" aria-label={t('demoVariants.fensterbankWorkspace')}>
        <div
          class="fb-frame-host"
          ref={deskHost}
          data-desk={desk() ? '' : undefined}
        >
          {/* A new start (the phone width crossed) loads a new frame here. */}
          <Show when={engine.start()} keyed>
            {(start) => (
              <LiveFrame
                kit={props.kit}
                spanPrefix="fensterbank"
                class="fb-frame"
                name={t('demoVariants.fensterbankWorkspace')}
                route={start.route}
                phone={start.phone}
                float={props.layout === 'windows' && !start.phone}
                onWindows={onWindows}
                cause={start.cause}
                ready={engine.state.ready}
                onPainted={engine.painted}
                onReady={engine.ready}
                onReload={onReload}
                onLocation={engine.location}
                onNav={onNav}
                onKey={onFrameKey}
                connect={engine.connect}
              />
            )}
          </Show>
        </div>
        <Show when={!engine.state.painted}>
          <div class="fb-poster" role="status">
            {t('demoVariants.fensterbankLoading', {
              name: moduleMeta(engine.at()).label(),
            })}
          </div>
        </Show>
      </main>
    </KitRoot>
  );
}
