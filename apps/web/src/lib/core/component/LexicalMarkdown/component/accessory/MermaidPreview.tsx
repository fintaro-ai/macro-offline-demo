import { downloadFile } from '@app/lib/filesystem/download';
import { t } from '@app/lib/i18n';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import ZoomOutIcon from '@icon/system/regular/magnifying-glass-minus.svg';
import ZoomInIcon from '@icon/system/regular/magnifying-glass-plus.svg';
import { Toolbar } from '@ui/components/Toolbar';
import { ResultAsync } from 'neverthrow';
import {
  type Accessor,
  createComputed,
  createMemo,
  createResource,
  createSignal,
  createUniqueId,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { type MermaidResult, renderMermaid } from './mermaid';
import {
  renderPngBlob,
  svgBlobFromDataUrl,
  svgSizeFromDataUrl,
} from './mermaid-export';
import {
  fitSize,
  INITIAL_VIEW,
  type MermaidView,
  mermaidAltText,
  type Point,
  panView,
  type Size,
  viewAfterKey,
  ZOOM_STEP,
  zoomView,
} from './mermaid-viewer';

export type MermaidState =
  | { status: 'off' | 'empty' | 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'error'; message: string };

/** How long a source must stay unchanged before it is drawn again. */
export const MERMAID_DEBOUNCE_MS = 300;

/**
 * Draws `source` while `active` is true. The renderer loads on the first
 * active render, never before. While the source is being typed or streamed,
 * only its latest text is drawn: a change waits `MERMAID_DEBOUNCE_MS`, and a
 * run for older text is aborted so the render queue never works through it.
 * A run is only aborted for a text that differs from the one it draws; when the
 * source comes back to that text within the debounce, it is drawn again, and a
 * run that was aborted never shows as an error while that happens.
 */
export function createMermaidState(
  source: () => string,
  active: () => boolean
): Accessor<MermaidState> {
  const [settled, setSettled] = createSignal(source());
  const [attempt, setAttempt] = createSignal(0);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  /** The text of the latest run. */
  let drawing: string | undefined;
  /** Whether the latest run was still going when it was aborted. */
  let abortedRun = false;
  let running = false;
  const stop = on(
    source,
    (next) => {
      clearTimeout(timer);
      if (controller && next !== drawing) {
        abortedRun ||= running;
        controller.abort();
      }
      timer = setTimeout(() => {
        if (next !== settled()) setSettled(next);
        else if (abortedRun) setAttempt((n) => n + 1);
      }, MERMAID_DEBOUNCE_MS);
    },
    { defer: true }
  );
  createComputed(stop);
  onCleanup(() => {
    clearTimeout(timer);
    controller?.abort();
  });
  const [result] = createResource<MermaidResult, { text: string; run: number }>(
    () =>
      active() && settled().trim() !== ''
        ? { text: settled(), run: attempt() }
        : undefined,
    ({ text }) => {
      controller?.abort();
      const mine = new AbortController();
      controller = mine;
      drawing = text;
      abortedRun = false;
      running = true;
      return renderMermaid(text, mine.signal).finally(() => {
        if (controller === mine) running = false;
      });
    }
  );
  return () => {
    if (!active()) return { status: 'off' };
    if (source().trim() === '') return { status: 'empty' };
    const drawn = result();
    if (
      settled() !== source() ||
      result.loading ||
      !drawn ||
      (!drawn.ok && drawn.superseded)
    ) {
      return { status: 'loading' };
    }
    return drawn.ok
      ? { status: 'ready', url: drawn.url }
      : { status: 'error', message: drawn.message };
  };
}

export function mermaidUrl(state: MermaidState): string | undefined {
  return state.status === 'ready' ? state.url : undefined;
}

/**
 * A line in a code block's header: why there is no picture, if there isn't.
 * `errors` is off where the error is shown in full by `MermaidError`.
 */
export function MermaidNotice(props: {
  state: Accessor<MermaidState>;
  errors?: boolean;
}) {
  return (
    <Switch>
      <Match when={props.state().status === 'loading'}>
        <div class="text-xs text-ink-extra-muted/50 mr-2">Drawing diagram…</div>
      </Match>
      <Match when={props.state().status === 'empty'}>
        <div class="text-xs text-ink-extra-muted/50 mr-2">
          No Mermaid content
        </div>
      </Match>
      <Match when={props.state()} keyed>
        {(state) =>
          state.status === 'error' &&
          props.errors !== false && (
            <div
              role="alert"
              class="text-xs text-failure mr-2 truncate max-w-[22rem]"
              title={state.message}
            >
              {state.message}
            </div>
          )
        }
      </Match>
    </Switch>
  );
}

/**
 * The renderer's message for a diagram that cannot be drawn, in full and as
 * text, so the author can read it beside the code they are fixing.
 */
export function MermaidError(props: {
  state: Accessor<MermaidState>;
  ref?: (element: HTMLDivElement) => void;
  class?: string;
}) {
  return (
    <Show when={errorMessage(props.state())}>
      {(message) => (
        <div
          ref={props.ref}
          role="alert"
          class={`text-xs text-failure whitespace-pre-wrap break-words ${props.class ?? ''}`}
        >
          {message()}
        </div>
      )}
    </Show>
  );
}

function errorMessage(state: MermaidState): string | undefined {
  return state.status === 'error' ? state.message : undefined;
}

/**
 * The drawn diagram, shown as a picture the way the SVG preview shows an SVG,
 * in a box that zooms and pans it: buttons, the wheel with Ctrl or Cmd (which
 * is also a trackpad pinch), a drag, a two-finger pinch, and the keys + - 0 and
 * the arrows when the box has focus. The picture stays an `<img>`; a diagram
 * that is not zoomed in leaves a touch swipe to the page. The diagram can be
 * saved as an SVG or a PNG. `source` gives the picture its alternative text.
 */
export function MermaidImage(props: { url: string; source?: string }) {
  const hintId = createUniqueId();
  const [view, setView] = createSignal<MermaidView>(INITIAL_VIEW);
  const [exportFailed, setExportFailed] = createSignal(false);
  const [exporting, setExporting] = createSignal(false);
  const [box, setBox] = createSignal<Size>({ width: 0, height: 0 });
  const [loadedSize, setLoadedSize] = createSignal<Size>();
  let viewport!: HTMLDivElement;

  // The picture is laid out at its fit size times the zoom, and only moved with
  // translate: WebKit draws an <img> at its layout size, so scale() would blur it.
  const base = createMemo(() =>
    fitSize(
      svgSizeFromDataUrl(props.url) ?? loadedSize() ?? { width: 0, height: 0 },
      box()
    )
  );
  const sizes = (): [Size, Size] => [box(), base()];
  const zoomed = () => view().scale > 1;
  const zoomBy = (factor: number, origin?: Point) => {
    const [container, content] = sizes();
    setView((v) => zoomView(v, factor, container, content, origin));
  };
  const panBy = (dx: number, dy: number) => {
    const [container, content] = sizes();
    setView((v) => panView(v, dx, dy, container, content));
  };
  const fromCenter = (x: number, y: number): Point => {
    const box = viewport.getBoundingClientRect();
    return { x: x - box.left - box.width / 2, y: y - box.top - box.height / 2 };
  };

  // A new drawing starts at its fit size.
  createComputed(
    on(
      () => props.url,
      () => setView(INITIAL_VIEW),
      { defer: true }
    )
  );

  onMount(() => {
    const measure = () =>
      setBox({ width: viewport.clientWidth, height: viewport.clientHeight });
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(viewport);
      onCleanup(() => observer.disconnect());
    }
    // Not a Solid handler: it must be non-passive to stop the page from zooming.
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const delta = Math.max(-50, Math.min(50, event.deltaY));
      zoomBy(Math.exp(-delta * 0.01), fromCenter(event.clientX, event.clientY));
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    onCleanup(() => viewport.removeEventListener('wheel', onWheel));
  });

  const pointers = new Map<number, Point>();
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const middle = (): Point => {
    const [a, b] = [...pointers.values()];
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    viewport.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    const before = pointers.get(event.pointerId);
    if (!before) return;
    if (pointers.size === 2) {
      const [oldSpread, oldMiddle] = [spread(), middle()];
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const [newSpread, newMiddle] = [spread(), middle()];
      if (oldSpread > 0 && newSpread > 0) {
        zoomBy(newSpread / oldSpread, fromCenter(newMiddle.x, newMiddle.y));
        panBy(newMiddle.x - oldMiddle.x, newMiddle.y - oldMiddle.y);
      }
      return;
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1 && zoomed()) {
      panBy(event.clientX - before.x, event.clientY - before.y);
    }
  };
  const onPointerEnd = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (viewport.hasPointerCapture?.(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Ctrl, Cmd and Alt belong to the browser's own zoom and shortcuts.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const [container, content] = sizes();
    const next = viewAfterKey(view(), event.key, container, content);
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    setView(next);
  };

  const save = async (make: () => Blob | Promise<Blob>, filename: string) => {
    setExportFailed(false);
    setExporting(true);
    const made = await ResultAsync.fromPromise(
      (async () => make())(),
      (error) => error
    );
    if (made.isErr()) {
      setExportFailed(true);
    } else {
      // A canceled or failed save is already answered by the save flow itself.
      await downloadFile(made.value, filename);
    }
    setExporting(false);
  };

  return (
    <div class="@container relative size-full p-2 flex flex-col">
      <div
        ref={viewport}
        role="group"
        tabindex="0"
        aria-label={t('markdownEditor.mermaidViewer')}
        aria-describedby={hintId}
        class="w-full flex-1 overflow-hidden flex items-center justify-center min-h-0 select-none outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
        classList={{ 'cursor-grab active:cursor-grabbing': zoomed() }}
        // Unzoomed, a vertical swipe scrolls the page; zoomed, a drag pans.
        style={{ 'touch-action': zoomed() ? 'none' : 'pan-y' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
      >
        <img
          src={props.url}
          alt={mermaidAltText(
            props.source ?? '',
            t('markdownEditor.mermaidDiagram')
          )}
          draggable={false}
          class="block shrink-0 rounded"
          classList={{
            'max-w-full max-h-full': base().width === 0,
            'max-w-none max-h-none': base().width > 0,
          }}
          onLoad={(event) =>
            setLoadedSize({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
          style={{
            background: '#fff',
            width:
              base().width > 0 ? `${base().width * view().scale}px` : undefined,
            height:
              base().width > 0
                ? `${base().height * view().scale}px`
                : undefined,
            transform: `translate(${view().x}px, ${view().y}px)`,
          }}
        />
        <span id={hintId} class="sr-only">
          {t('markdownEditor.mermaidViewerHint')}
        </span>
      </div>
      {/* Over the picture's corner when the box is wide; under it when narrow. */}
      <div class="absolute top-3 right-3 z-10 flex flex-col items-end gap-1 @max-md:static @max-md:mt-2 @max-md:self-end">
        <Toolbar size="sm" aria-label={t('markdownEditor.mermaidControls')}>
          <Toolbar.Group>
            <Toolbar.Button
              size="icon-sm"
              aria-label={t('markdownEditor.mermaidZoomOut')}
              tooltip={t('markdownEditor.mermaidZoomOut')}
              onClick={() => zoomBy(1 / ZOOM_STEP)}
            >
              <ZoomOutIcon class="size-4" />
            </Toolbar.Button>
            <Toolbar.Button
              class="w-12 tabular-nums"
              aria-label={t('markdownEditor.mermaidResetZoom')}
              tooltip={t('markdownEditor.mermaidResetZoom')}
              onClick={() => setView(INITIAL_VIEW)}
            >
              {Math.round(view().scale * 100)}%
            </Toolbar.Button>
            <Toolbar.Button
              size="icon-sm"
              aria-label={t('markdownEditor.mermaidZoomIn')}
              tooltip={t('markdownEditor.mermaidZoomIn')}
              onClick={() => zoomBy(ZOOM_STEP)}
            >
              <ZoomInIcon class="size-4" />
            </Toolbar.Button>
          </Toolbar.Group>
          <Toolbar.Divider />
          <Toolbar.Group>
            <Toolbar.Button
              aria-label={t('markdownEditor.mermaidDownloadSvg')}
              tooltip={t('markdownEditor.mermaidDownloadSvg')}
              onClick={() =>
                save(() => svgBlobFromDataUrl(props.url), 'diagram.svg')
              }
            >
              <DownloadIcon class="size-4" />
              SVG
            </Toolbar.Button>
            <Toolbar.Button
              aria-label={t('markdownEditor.mermaidDownloadPng')}
              tooltip={t('markdownEditor.mermaidDownloadPng')}
              disabled={exporting()}
              onClick={() =>
                save(() => renderPngBlob(props.url), 'diagram.png')
              }
            >
              <DownloadIcon class="size-4" />
              PNG
            </Toolbar.Button>
          </Toolbar.Group>
        </Toolbar>
        <Show when={exportFailed()}>
          <div
            role="alert"
            class="text-xs text-failure bg-panel rounded px-2 py-1"
          >
            {t('markdownEditor.mermaidExportFailed')}
          </div>
        </Show>
      </div>
    </div>
  );
}
