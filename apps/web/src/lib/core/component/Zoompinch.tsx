import { Zoompinch as ZoompinchEngine } from '@zoompinch/core';
import { createEffect, createSignal, type JSX, onCleanup } from 'solid-js';

export type ZoompinchHandle = {
  engine: ZoompinchEngine;
  wrapperElement: HTMLDivElement;
};

type ZoompinchProps = {
  handleRef?: (handle: ZoompinchHandle | undefined) => void;
  minScale?: number;
  maxScale?: number;
  clampBounds?: boolean;
  rotation?: boolean;
  /** Zoom with the wheel and native trackpad pinch. */
  zoomOnWheel?: boolean;
  /** Called on every transform update. */
  onUpdate?: (engine: ZoompinchEngine) => void;
  /**
   * Override the wheel handler. Defaults to forwarding to the engine, which
   * zooms when ctrlKey is held and pans otherwise (trackpad-friendly).
   */
  onWheel?: (e: WheelEvent, engine: ZoompinchEngine) => void;
  /**
   * Override individual touch handlers. Each defaults to forwarding directly
   * to the engine. Useful for intercepting swipes for gallery navigation.
   */
  touch?: {
    onStart?: (e: TouchEvent, engine: ZoompinchEngine) => void;
    onWindowMove?: (e: TouchEvent, engine: ZoompinchEngine) => void;
    onWindowEnd?: (e: TouchEvent, engine: ZoompinchEngine) => void;
  };
  class?: string;
  style?: JSX.CSSProperties;
  /**
   * Inline style for the .canvas element. The canvas defaults to filling the
   * wrapper; pass an explicit size to give it its own layout box (the engine
   * contain-fits it into the wrapper via naturalScale).
   */
  canvasStyle?: JSX.CSSProperties;
  overlay?: JSX.Element;
  children?: JSX.Element;
};

/**
 * SolidJS component that wraps a Zoompinch engine. Renders a wrapper div with
 * a .canvas child and wires all mouse, wheel, touch, and gesture event handlers.
 *
 * Exposes an imperative handle via `ref` for calling `applyTransform` etc.
 * The handle is set when the engine initialises and cleared on unmount.
 */
export function Zoompinch(props: ZoompinchProps) {
  const [wrapperRef, setWrapperRef] = createSignal<
    HTMLDivElement | undefined
  >();

  // Snapshot stable config at component init — not reactive.
  // The engine doesn't support hot-reloading options, so this is intentional.
  const minScale = props.minScale ?? 1;
  const maxScale = props.maxScale ?? 5;
  const clampBounds = props.clampBounds ?? false;
  const rotation = props.rotation ?? false;
  const zoomOnWheel = props.zoomOnWheel ?? false;
  const onUpdate = props.onUpdate;
  const onWheelOverride = props.onWheel;
  const touch = props.touch ?? {};
  const ref = props.handleRef;

  createEffect(() => {
    const wrapper = wrapperRef();
    if (!wrapper) return;

    const e = new ZoompinchEngine(
      wrapper,
      { top: 0, right: 0, bottom: 0, left: 0 },
      0, // translateX
      0, // translateY
      1, // scale
      0, // rotate
      minScale,
      maxScale,
      clampBounds,
      rotation
    );

    // Zoompinch initializes canvasBounds/wrapperBounds in a rAF callback, but
    // its ResizeObserver callbacks fire before rAF and access canvasBounds —
    // crashing if uninitialized. Pre-populate synchronously as a workaround.
    const canvasEl = wrapper.querySelector('.canvas') as HTMLElement | null;
    if (canvasEl) {
      e.canvasBounds = canvasEl.getBoundingClientRect();
      e.wrapperBounds = wrapper.getBoundingClientRect();
    }

    // Apply the centering identity transform once bounds are valid.
    const center: [number, number] = [0.5, 0.5];
    let initialTransformApplied = false;
    const tryApplyInitialTransform = () => {
      if (initialTransformApplied) return;
      if (
        e.canvasBounds.width > 0 &&
        e.canvasBounds.height > 0 &&
        e.wrapperBounds.width > 0 &&
        e.wrapperBounds.height > 0
      ) {
        initialTransformApplied = true;
        e.applyTransform(1, center, center);
      }
    };
    e.addEventListener('init', tryApplyInitialTransform);
    e.addEventListener('update', tryApplyInitialTransform);
    let previousSize:
      | {
          width: number;
          height: number;
          fittedWidth: number;
          fittedHeight: number;
        }
      | undefined;
    e.addEventListener('update', () => {
      const { width, height } = e.wrapperBounds;
      const fittedWidth = e.canvasBounds.width * e.naturalScale;
      const fittedHeight = e.canvasBounds.height * e.naturalScale;
      if (zoomOnWheel && fittedWidth > 0 && fittedHeight > 0) {
        const previous = previousSize;
        previousSize = { width, height, fittedWidth, fittedHeight };

        // A share stays mounted when it moves between the stage and the strip.
        // Keep the point under its center when its full-size canvas resizes.
        if (
          previous &&
          (width !== previous.width ||
            height !== previous.height ||
            fittedWidth !== previous.fittedWidth ||
            fittedHeight !== previous.fittedHeight)
        ) {
          e.applyTransform(e.scale, center, [
            (previous.width / 2 - e.translateX) /
              (previous.fittedWidth * e.scale),
            (previous.height / 2 - e.translateY) /
              (previous.fittedHeight * e.scale),
          ]);
          return;
        }
      }
      onUpdate?.(e);
    });

    // Only the wrapper that started a drag should consume window events.
    let dragging = false;
    const handleMouseDown = (ev: MouseEvent) => {
      if (
        ev.button !== 0 ||
        (ev.target instanceof Element && ev.target.closest('button'))
      )
        return;
      dragging = true;
      e.handleMousedown(ev);
    };
    const handleWindowMouseMove = (ev: MouseEvent) => {
      if (dragging) e.handleMousemove(ev);
    };
    const handleWindowMouseUp = (ev: MouseEvent) => {
      if (!dragging || ev.button !== 0) return;
      dragging = false;
      e.handleMouseup(ev);
    };
    wrapper.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);

    // Scroll wheel zoom
    const zoomAt = (scale: number, x: number, y: number) => {
      // A tile can move without a resize, for example when a panel opens.
      e.wrapperBounds = wrapper.getBoundingClientRect();
      const [canvasX, canvasY] = e.normalizeClientCoords(x, y);
      const targetScale = Math.min(maxScale, Math.max(minScale, scale));
      e.applyTransform(
        targetScale,
        [
          (x - e.wrapperInnerX) / e.wrapperInnerWidth,
          (y - e.wrapperInnerY) / e.wrapperInnerHeight,
        ],
        [canvasX / e.canvasBounds.width, canvasY / e.canvasBounds.height]
      );
    };
    const handleWheel = (ev: WheelEvent) => {
      if (onWheelOverride) {
        onWheelOverride(ev, e);
      } else if (zoomOnWheel && ev.deltaY !== 0) {
        ev.preventDefault();
        let delta = ev.deltaY;
        if (ev.deltaMode === WheelEvent.DOM_DELTA_LINE) delta *= 16;
        if (ev.deltaMode === WheelEvent.DOM_DELTA_PAGE)
          delta *= wrapper.clientHeight;
        zoomAt(e.scale * Math.exp(-delta / 400), ev.clientX, ev.clientY);
      } else {
        e.handleWheel(ev);
      }
    };
    wrapper.addEventListener('wheel', handleWheel);

    // Safari desktop pinch-to-zoom via gesture events
    let touching = false;
    let gestureStartScale: number | undefined;
    const handleGestureStart = (ev: Event) => {
      // WebKit also emits gesture events for the touchscreen pinch handled below.
      if (zoomOnWheel && touching) return;
      gestureStartScale = e.scale;
      if (zoomOnWheel) ev.preventDefault();
      else e.handleGesturestart(ev as UIEvent);
    };
    const handleGestureChange = (ev: Event) => {
      if (gestureStartScale === undefined || (zoomOnWheel && touching)) return;
      if (!zoomOnWheel) {
        e.handleGesturechange(ev as UIEvent);
      } else if (
        'scale' in ev &&
        typeof ev.scale === 'number' &&
        'clientX' in ev &&
        typeof ev.clientX === 'number' &&
        'clientY' in ev &&
        typeof ev.clientY === 'number'
      ) {
        ev.preventDefault();
        zoomAt(gestureStartScale * ev.scale, ev.clientX, ev.clientY);
      }
    };
    const handleGestureEnd = (ev: Event) => {
      if (gestureStartScale === undefined) return;
      gestureStartScale = undefined;
      if (zoomOnWheel) ev.preventDefault();
      else e.handleGestureend(ev as UIEvent);
    };
    wrapper.addEventListener('gesturestart', handleGestureStart);
    window.addEventListener('gesturechange', handleGestureChange);
    window.addEventListener('gestureend', handleGestureEnd);

    // Touch — overrideable for swipe navigation etc.
    const touchesInWrapper = (ev: TouchEvent) =>
      Array.from(ev.touches).every(
        ({ target }) => target instanceof Node && wrapper.contains(target)
      );
    const onTouchStart = touch.onStart ?? ((ev) => e.handleTouchstart(ev));
    const onWindowTouchMove =
      touch.onWindowMove ??
      ((ev) => {
        if (touching && ev.touches.length && touchesInWrapper(ev)) {
          e.handleTouchmove(ev);
        }
      });
    const onWindowTouchEnd =
      touch.onWindowEnd ??
      ((ev) => {
        if (!touching) return;
        touching = ev.touches.length > 0 && touchesInWrapper(ev);
        e.handleTouchend(ev);
      });
    const handleTouchStart = (ev: TouchEvent) => {
      touching = touchesInWrapper(ev);
      if (!touching && !touch.onStart) return;
      e.wrapperBounds = wrapper.getBoundingClientRect();
      onTouchStart(ev, e);
    };
    const handleWindowTouchMove = (ev: TouchEvent) => onWindowTouchMove(ev, e);
    const handleWindowTouchEnd = (ev: TouchEvent) => onWindowTouchEnd(ev, e);
    const handleTouchCancel = (ev: TouchEvent) => {
      if (!touching) return;
      touching = false;
      e.handleTouchend(ev);
    };
    wrapper.addEventListener('touchstart', handleTouchStart, {
      passive: !!touch.onStart,
    });
    window.addEventListener('touchmove', handleWindowTouchMove, {
      passive: false,
    });
    window.addEventListener('touchend', handleWindowTouchEnd, {
      passive: true,
    });
    wrapper.addEventListener('touchcancel', handleTouchCancel);

    ref?.({ engine: e, wrapperElement: wrapper });

    onCleanup(() => {
      ref?.(undefined);
      e.destroy();
      wrapper.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      wrapper.removeEventListener('wheel', handleWheel);
      wrapper.removeEventListener('gesturestart', handleGestureStart);
      window.removeEventListener('gesturechange', handleGestureChange);
      window.removeEventListener('gestureend', handleGestureEnd);
      wrapper.removeEventListener('touchstart', handleTouchStart);
      wrapper.removeEventListener('touchcancel', handleTouchCancel);
      window.removeEventListener('touchmove', handleWindowTouchMove);
      window.removeEventListener('touchend', handleWindowTouchEnd);
    });
  });

  return (
    <div
      ref={setWrapperRef}
      class={props.class}
      style={{ ...props.style, 'touch-action': 'none' }}
    >
      <div
        class="canvas size-full will-change-transform"
        style={props.canvasStyle}
      >
        {props.children}
      </div>
      {props.overlay}
    </div>
  );
}
