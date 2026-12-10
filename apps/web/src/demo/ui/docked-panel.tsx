/**
 * The frame of the demo controls docked beside the live app: a column on the
 * right on a wide mouse window, a bottom sheet on a phone, a tablet and a
 * narrow window. The app narrows (or shortens) to what is left (`dock.css`),
 * so the look picked in the controls shows live beside them.
 *
 * The frame owns the edge handle (drag, arrow keys, Home/End, Enter for the
 * default size), the remembered size, the page attributes the stylesheet
 * reads, and Escape closing the dock while focus is inside it. The controls
 * themselves (`ControlsSurface`, panel.tsx) are its children.
 */
import { t } from '@app/lib/i18n';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import {
  createEffect,
  createMemo,
  createSignal,
  type JSX,
  onCleanup,
  onMount,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { useDemoShell } from './context';
import {
  clampDockHeight,
  clampDockWidth,
  DOCK_DEFAULT_WIDTH,
  DOCK_MIN_WIDTH,
  type DockPlacement,
  type DockSize,
  defaultDockHeight,
  dockDragSize,
  dockKeyResize,
  dockMaxHeight,
  dockMaxWidth,
  dockMinHeight,
  dockPlacement,
  readDockSize,
  writeDockSize,
} from './dock';
import './dock.css';

type Viewport = { width: number; height: number };

function windowSize(): Viewport {
  return { width: window.innerWidth, height: window.innerHeight };
}

export function DockedFrame(props: { children: JSX.Element }) {
  const shell = useDemoShell();
  const [viewport, setViewport] = createSignal<Viewport>(windowSize());
  const [stored, setStored] = createSignal<DockSize>(readDockSize());
  const [dragging, setDragging] = createSignal(false);
  const placement = createMemo<DockPlacement>(() =>
    dockPlacement({
      touch: isTouchDevice(),
      viewportWidth: viewport().width,
    })
  );
  const side = () => placement() === 'side';

  const width = createMemo(() =>
    clampDockWidth(stored().width ?? DOCK_DEFAULT_WIDTH, viewport().width)
  );
  const height = createMemo(() =>
    clampDockHeight(
      stored().height ?? defaultDockHeight(viewport().height),
      viewport().height
    )
  );
  const size = () => (side() ? width() : height());
  const min = () =>
    side() ? DOCK_MIN_WIDTH : dockMinHeight(viewport().height);
  const max = () =>
    side() ? dockMaxWidth(viewport().width) : dockMaxHeight(viewport().height);
  const fallback = () =>
    side() ? DOCK_DEFAULT_WIDTH : defaultDockHeight(viewport().height);

  const set = (next: number, persist: boolean) => {
    const patch: DockSize = side() ? { width: next } : { height: next };
    setStored((before) => ({ ...before, ...patch }));
    if (persist) writeDockSize(patch);
  };

  onMount(() => {
    const onResize = () => setViewport(windowSize());
    window.addEventListener('resize', onResize);
    onCleanup(() => window.removeEventListener('resize', onResize));
  });

  // The page attributes and variables `dock.css` reads: external DOM, so an
  // effect is the right tool.
  createEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-demo-dock', placement());
    if (side()) {
      root.style.setProperty('--demo-dock-width', `${width()}px`);
      root.style.removeProperty('--demo-dock-height');
    } else {
      root.style.setProperty('--demo-dock-height', `${height()}px`);
      root.style.removeProperty('--demo-dock-width');
    }
  });
  onCleanup(() => {
    const root = document.documentElement;
    root.removeAttribute('data-demo-dock');
    root.removeAttribute('data-demo-dock-dragging');
    root.style.removeProperty('--demo-dock-width');
    root.style.removeProperty('--demo-dock-height');
  });

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    setDragging(true);
    document.documentElement.setAttribute(
      'data-demo-dock-dragging',
      placement()
    );
    event.preventDefault();
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!dragging()) return;
    const pointer = side() ? event.clientX : event.clientY;
    const next = dockDragSize({
      placement: placement(),
      pointer,
      viewport: viewport(),
    });
    set(Math.min(max(), Math.max(min(), Math.round(next))), false);
  };
  const endDrag = () => {
    if (!dragging()) return;
    setDragging(false);
    document.documentElement.removeAttribute('data-demo-dock-dragging');
    set(size(), true);
  };
  const onHandleKeyDown = (event: KeyboardEvent) => {
    const next = dockKeyResize({
      key: event.key,
      shift: event.shiftKey,
      placement: placement(),
      size: size(),
      min: min(),
      max: max(),
      fallback: fallback(),
    });
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    set(next, true);
  };

  return (
    <Portal>
      <aside
        data-demo-panel
        data-demo-dock={placement()}
        aria-label={t('demo.panelTitle')}
        class={
          side()
            ? 'fixed inset-y-0 right-0 z-float flex flex-col border-l border-edge-divider bg-panel shadow-xl'
            : 'fixed inset-x-0 bottom-0 z-float flex flex-col rounded-t-2xl border-t border-edge-divider bg-panel pb-(--safe-bottom,0px) shadow-xl'
        }
        style={side() ? { width: `${width()}px` } : { height: `${height()}px` }}
        onKeyDown={(event: KeyboardEvent) => {
          // Escape closes the dock while focus is in it, unless a menu or a
          // field inside already took the key.
          if (event.key !== 'Escape' || event.defaultPrevented) return;
          event.preventDefault();
          shell.closePanel();
        }}
      >
        <div
          data-demo-dock-handle={placement()}
          data-dragging={dragging() ? '' : undefined}
          role="separator"
          tabindex="0"
          aria-orientation={side() ? 'vertical' : 'horizontal'}
          aria-label={t(side() ? 'demo.dockResize' : 'demo.dockResizeSheet')}
          aria-valuemin={min()}
          aria-valuemax={max()}
          aria-valuenow={size()}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={onHandleKeyDown}
          onDblClick={() => set(fallback(), true)}
        />
        {props.children}
      </aside>
    </Portal>
  );
}
