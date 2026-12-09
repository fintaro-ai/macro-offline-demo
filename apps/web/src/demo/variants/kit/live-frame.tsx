/**
 * A UI kit's live content: the real Macro app at a route, in a same-origin
 * frame (`variants/frame-env.ts` prepares that document). The frame keeps
 * the boot parameters of the page around it out, carries
 * `?demo-variant-frame=<kit>` so it joins the variant bridge,
 * `?demo-chrome=none` so it draws no sidebar, rail or dock of its own (the
 * kit draws the navigation; `variants/frame-nav.tsx` reports and drives the
 * app's), `?demo-frame=phone` on phone layouts so it takes the phone
 * layout, and `?demo-layout=float` for a desktop of floating windows
 * (`float/floating-splits.tsx`): Macro's panes are the windows and the
 * frame is see-through, so the kit's wallpaper shows between them.
 *
 * Before the frame starts, the page writes its world to storage
 * (`store.flush()`), so the frame loads what this page shows. The frame
 * says when its first view has drawn (`VARIANT_PAINTED`) and when it has
 * settled (`FRAME_READY`); it reports the route it shows
 * (`VARIANT_LOCATION`), its modules (`VARIANT_NAV`), its windows when it
 * floats (`VARIANT_WINDOWS`) and the page keys pressed inside it
 * (`VARIANT_KEY`). All are taken only from this frame's window. The span
 * `<spanPrefix>.frame_boot` (`frame.route`, `frame.phone`, `frame.layout`,
 * `frame.cause`) runs from the address set to the frame's ready, with an
 * event (and `frame.painted_ms`) at its first paint. The frame shows itself
 * at that first paint, not only once ready. `frame-engine.ts` holds what the
 * page knows of it.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import { Telemetry } from '@macro-inc/observability';
import { createSignal, onCleanup, onMount } from 'solid-js';
import { FRAME_READY, ownOrigin } from '../../booking/frame-ready';
import { CHROME_PARAM, FRAME_PARAM, LAYOUT_PARAM } from '../../mode';
import { getDemoStore } from '../../store/current';
import { DEMO_CLEAN_PARAM } from '../../ui/visibility';
import { VARIANT_FRAME_PARAM } from '../frame-env';
import {
  asKeyMessage,
  asNavMessage,
  asWindowsMessage,
  VARIANT_LOCATION,
  VARIANT_PAINTED,
  type VariantKey,
  type VariantNavMessage,
  type VariantWindowsMessage,
} from '../frame-messages';
import { openDemoGallery } from './demo-entry';

/**
 * A frame that has drawn nothing by now (its files were refused, see
 * `booking/frame-ready.ts`) loads once more, unless it is still starting
 * (a dev server or a slow device serves the app's thousands of modules for
 * longer): then it is asked again every `START_RECHECK_MS`, up to
 * `START_WAIT_LIMIT_MS` after its address was set.
 */
const PAINT_LIMIT_MS = 12_000;

/** How often a frame that is still starting is checked again. */
const START_RECHECK_MS = 2000;

/** A frame still starting after this long counts as stuck after all. */
const START_WAIT_LIMIT_MS = 60_000;

/** The mark the app sets once its root has mounted (`index.tsx`). */
const ROOT_MOUNTED_MARK = 'macro.boot.root-mounted';

/** A frame that never says it is ready shows itself after this long. */
const READY_LIMIT_MS = 20_000;

/**
 * Whether a blank frame is still starting rather than stuck: its document
 * still loads its files, or the app has mounted and loads its first view.
 * A reload then would only start the same work again.
 */
function frameStarting(frame: HTMLIFrameElement | undefined): boolean {
  const view = frame?.contentWindow;
  const doc = frame?.contentDocument;
  if (!view || !doc) return false;
  if (doc.readyState !== 'complete') return true;
  return view.performance.getEntriesByName(ROOT_MOUNTED_MARK).length > 0;
}

/** Whether a frame still shows nothing: no text in its document. */
function frameIsBlank(frame: HTMLIFrameElement | undefined): boolean {
  const body = frame?.contentDocument?.body;
  return body ? body.innerText.trim().length === 0 : false;
}

export type LiveFrameLayout = {
  /** Macro's phone layout (`?demo-frame=phone`). */
  phone: boolean;
  /** Macro's panes as floating windows (`?demo-layout=float`). */
  float?: boolean;
};

/**
 * The address a kit's live frame loads: this page, framed for `kit`, at
 * `route`.
 */
export function liveFrameUrl(
  kit: string,
  route: string,
  layout: LiveFrameLayout
): string {
  // From the full address, so a demo opened as a file frames itself too.
  const url = new URL(location.href);
  url.hash = '';
  url.search = '';
  url.searchParams.set(VARIANT_FRAME_PARAM, kit);
  url.searchParams.set(DEMO_CLEAN_PARAM, '1');
  url.searchParams.set(CHROME_PARAM, 'none');
  if (layout.phone) url.searchParams.set(FRAME_PARAM, 'phone');
  if (layout.float) url.searchParams.set(LAYOUT_PARAM, 'float');
  return `${url.href}#${route}`;
}

/** Sends a message to the frame's window, same origin. */
export type FramePost = (message: object) => void;

export type LiveFrameProps = {
  /** The kit the frame belongs to: its `demo-variant-frame` value. */
  kit: string;
  /** The kit's span prefix: the boot span is `<spanPrefix>.frame_boot`. */
  spanPrefix: string;
  /** The kit's class for the frame element. */
  class?: string;
  name: string;
  route: string;
  phone: boolean;
  /** Macro's panes as floating windows on a see-through frame. */
  float?: boolean;
  /** Why this frame loads: the kit started, or the phone width was crossed. */
  cause?: 'start' | 'layout';
  ready: boolean;
  /** The first view has drawn: the poster may go. */
  onPainted?: () => void;
  onReady: () => void;
  /** The frame's document went away (it loads again): it is not ready now. */
  onReload: () => void;
  onLocation: (path: string) => void;
  /** The modules the frame's app lists, the one shown and their unread. */
  onNav?: (nav: VariantNavMessage) => void;
  /** A page key pressed while the frame had focus. */
  onKey?: (key: VariantKey) => void;
  /** A floating frame's windows, whenever they change. */
  onWindows?: (windows: VariantWindowsMessage) => void;
  /** Receives a function that posts a message to the frame. */
  connect?: (post: FramePost) => void;
};

export function LiveFrame(props: LiveFrameProps) {
  let frame: HTMLIFrameElement | undefined;
  // The frame's document has drawn its first view: show the frame then,
  // while it settles, not only at `FRAME_READY`.
  const [painted, setPainted] = createSignal(false);

  onMount(() => {
    let disposed = false;
    let reloaded = false;
    let boot: ReturnType<typeof Telemetry.span> | undefined;
    let bootStart = 0;
    const endBoot = (outcome: string) => {
      boot?.setAttr('frame.outcome', outcome);
      boot?.end();
      boot = undefined;
    };
    // A ready document that goes (the frame was moved in the page, or loads
    // again) takes its readiness with it, so the poster shows and the next
    // frame waits until this one is back. Keyed by document: the frame's
    // window object stays the same across loads.
    const watched = new WeakSet<Document>();
    const watchDocument = (view: Window) => {
      if (watched.has(view.document)) return;
      watched.add(view.document);
      view.addEventListener('pagehide', () => {
        if (disposed) return;
        setPainted(false);
        props.onReload();
        armLimits();
      });
    };
    const onMessage = (event: MessageEvent) => {
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data as { type?: unknown; path?: unknown } | null;
      if (data?.type === VARIANT_PAINTED) {
        setPainted(true);
        clearTimeout(paintLimit);
        if (frame.contentWindow) watchDocument(frame.contentWindow);
        boot?.event('frame.painted');
        boot?.setAttr(
          'frame.painted_ms',
          Math.round(performance.now() - bootStart)
        );
        props.onPainted?.();
        return;
      }
      if (data?.type === FRAME_READY) {
        if (frame.contentWindow) watchDocument(frame.contentWindow);
        clearTimeout(readyLimit);
        endBoot(painted() ? 'ready' : 'ready_unpainted');
        props.onReady();
        return;
      }
      if (data?.type === VARIANT_LOCATION && typeof data.path === 'string') {
        props.onLocation(data.path);
        return;
      }
      const nav = asNavMessage(event.data);
      if (nav) {
        props.onNav?.(nav);
        return;
      }
      const windows = asWindowsMessage(event.data);
      if (windows) {
        props.onWindows?.(windows);
        return;
      }
      const key = asKeyMessage(event.data);
      // Alt+Shift+D pressed in the frame is the page's, for every kit.
      if (!key) return;
      if (key.key === 'demo') openDemoGallery();
      else props.onKey?.(key);
    };
    window.addEventListener('message', onMessage);

    const startWaitOver = () =>
      performance.now() - bootStart > START_WAIT_LIMIT_MS;
    const onPaintLimit = () => {
      if (painted() || reloaded || !frameIsBlank(frame)) return;
      if (frameStarting(frame) && !startWaitOver()) {
        boot?.event('frame.still_starting');
        paintLimit = setTimeout(onPaintLimit, START_RECHECK_MS);
        return;
      }
      reloaded = true;
      console.warn('[demo] UI kit frame stayed blank, loading again', {
        kit: props.kit,
        route: props.route,
      });
      boot?.event('frame.reload');
      frame?.contentWindow?.location.reload();
    };
    const onReadyLimit = () => {
      if (props.ready) return;
      // Shown while it still loads, the frame would replace the poster
      // with an empty desk: wait for its first paint instead.
      if (!painted() && frameStarting(frame) && !startWaitOver()) {
        readyLimit = setTimeout(onReadyLimit, START_RECHECK_MS);
        return;
      }
      endBoot('limit');
      props.onReady();
    };
    let paintLimit: ReturnType<typeof setTimeout> | undefined;
    let readyLimit: ReturnType<typeof setTimeout> | undefined;
    const armLimits = () => {
      clearTimeout(paintLimit);
      clearTimeout(readyLimit);
      paintLimit = setTimeout(onPaintLimit, PAINT_LIMIT_MS);
      readyLimit = setTimeout(onReadyLimit, READY_LIMIT_MS);
    };
    onCleanup(() => {
      disposed = true;
      window.removeEventListener('message', onMessage);
      clearTimeout(paintLimit);
      clearTimeout(readyLimit);
      endBoot('gone');
    });

    props.connect?.((message) => {
      frame?.contentWindow?.postMessage(message, ownOrigin());
    });

    /** Sets the address once the world is on disk, never earlier. */
    const startFrame = async (src: string) => {
      try {
        await getDemoStore().flush();
      } finally {
        if (frame && !disposed) {
          boot = Telemetry.span(`${props.spanPrefix}.frame_boot`);
          boot.setAttr('frame.route', props.route);
          boot.setAttr('frame.phone', props.phone);
          boot.setAttr('frame.layout', props.float ? 'float' : 'tabs');
          boot.setAttr('frame.cause', props.cause ?? 'start');
          bootStart = performance.now();
          armLimits();
          frame.src = src;
        }
      }
    };
    fireAndForget(
      startFrame(
        liveFrameUrl(props.kit, props.route, {
          phone: props.phone,
          float: props.float,
        })
      ),
      `${props.spanPrefix}.frame_start`
    );
  });

  return (
    <iframe
      ref={frame}
      class={props.class}
      title={props.name}
      data-ready={painted() || props.ready ? '' : undefined}
      data-kit-live-frame={props.kit}
      data-kit-frame-layout={props.float ? 'float' : 'tabs'}
    />
  );
}
