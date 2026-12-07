/**
 * A live window's content: the real Macro app at the window's route, in a
 * same-origin frame (`variants/frame-env.ts` prepares that document). The
 * frame keeps the boot parameters of the page around it out, carries
 * `?demo-variant-frame=warmthunder` so it joins the variant bridge, and
 * `?demo-frame=phone` on phone layouts so it takes the phone layout.
 *
 * Before the frame starts, the page writes its world to storage
 * (`store.flush()`), so the frame loads what this page shows. The frame says
 * when it has loaded (`FRAME_READY`) and reports the route it shows
 * (`VARIANT_LOCATION`); both are taken only from this frame's window.
 */
import { onCleanup, onMount } from 'solid-js';
import { FRAME_READY, ownOrigin } from '../../booking/frame-ready';
import { FRAME_PARAM } from '../../mode';
import { getDemoStore } from '../../store/current';
import { DEMO_CLEAN_PARAM } from '../../ui/visibility';
import { VARIANT_FRAME_PARAM } from '../frame-env';
import { VARIANT_LOCATION, VARIANT_ROUTE } from '../frame-messages';

/**
 * A frame that never says it is ready shows itself after this long; one
 * still blank by then (its files were refused, see `booking/frame-ready.ts`)
 * loads once more first.
 */
const READY_LIMIT_MS = 45_000;

/** Whether a frame still shows nothing: no text in its document. */
function frameIsBlank(frame: HTMLIFrameElement | undefined): boolean {
  const body = frame?.contentDocument?.body;
  return body ? body.innerText.trim().length === 0 : false;
}

/** The address a live window loads: this page, framed, at `route`. */
export function liveFrameUrl(route: string, phone: boolean): string {
  // From the full address, so a demo opened as a file frames itself too.
  const url = new URL(location.href);
  url.hash = '';
  url.search = '';
  url.searchParams.set(VARIANT_FRAME_PARAM, 'warmthunder');
  url.searchParams.set(DEMO_CLEAN_PARAM, '1');
  if (phone) url.searchParams.set(FRAME_PARAM, 'phone');
  return `${url.href}#${route}`;
}

export type LiveFrameProps = {
  name: string;
  route: string;
  phone: boolean;
  ready: boolean;
  onReady: () => void;
  onLocation: (path: string) => void;
  /** Receives a function that opens a route inside the frame. */
  navigator?: (open: (path: string) => void) => void;
};

export function LiveFrame(props: LiveFrameProps) {
  let frame: HTMLIFrameElement | undefined;

  onMount(() => {
    const onMessage = (event: MessageEvent) => {
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data as { type?: unknown; path?: unknown } | null;
      if (data?.type === FRAME_READY) props.onReady();
      if (data?.type === VARIANT_LOCATION && typeof data.path === 'string')
        props.onLocation(data.path);
    };
    window.addEventListener('message', onMessage);
    let reloaded = false;
    const onLimit = () => {
      if (!props.ready && !reloaded && frameIsBlank(frame)) {
        reloaded = true;
        console.warn('[demo] Warmthunder frame stayed blank, loading again', {
          route: props.route,
        });
        frame?.contentWindow?.location.reload();
        limit = setTimeout(onLimit, READY_LIMIT_MS);
        return;
      }
      props.onReady();
    };
    let limit = setTimeout(onLimit, READY_LIMIT_MS);
    onCleanup(() => {
      window.removeEventListener('message', onMessage);
      clearTimeout(limit);
    });

    props.navigator?.((path) => {
      frame?.contentWindow?.postMessage(
        { type: VARIANT_ROUTE, path },
        ownOrigin()
      );
    });

    const src = liveFrameUrl(props.route, props.phone);
    startFrame(src).catch((error: unknown) =>
      console.error('[demo] Warmthunder frame could not start', error)
    );
  });

  /** Sets the address once the world is on disk, never earlier. */
  const startFrame = async (src: string) => {
    try {
      await getDemoStore().flush();
    } finally {
      if (frame) frame.src = src;
    }
  };

  return (
    <iframe
      ref={frame}
      class="wt-live"
      title={props.name}
      data-ready={props.ready ? '' : undefined}
      data-wt-live-frame
    />
  );
}
