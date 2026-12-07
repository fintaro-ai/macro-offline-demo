/**
 * Measures, once per frame while the agent is on screen, what the effects
 * are placed against: the element the cursor works on, the bubble, the
 * controls, the result to highlight and the text caret. All reads happen
 * first and the store is written once after them, only where a box moved,
 * so following a layout change costs no extra layout.
 */
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { createEffect, on, onCleanup } from 'solid-js';
import { createStore } from 'solid-js/store';
import { DOCK_EDGE, fxDock, placeDock } from './dock';
import {
  type Box,
  CAPTION_HOME,
  type CaptionSide,
  captionSide,
  captionZones,
  coveredArea,
  dockSide,
  dockZones,
  focusCutout,
  type Obstacle,
  type Point,
  type Size,
  sameBox,
} from './geometry';
import { bottomChromeHeight, obstaclesIn } from './keep-clear';
import {
  type Measured,
  measuredBox,
  tightTarget,
  typesInto,
  typingTarget,
} from './tighten';

/** The cursor counts as resting once it has not moved for this long. */
const REST_AFTER_MS = 70;
const CAPTION_GAP = 8;
/** The caption bar returns home once home has been free for this long. */
const CAPTION_RETURN_MS = 900;
const WINDOW_EDGE = 12;
/** The phone's dock and its New button, which the caption bar stays above. */
const TOUCH_DOCK_HEIGHT = 132;
/** A finished run's dock is placed again this often: the page under it rarely moves. */
const DOCK_MEASURE_MS = 250;
/** The page's controls under the dock are looked up again this often. */
const DOCK_SCAN_MS = 500;
/** The arrow and its name tag, from the cursor's point: the caption bar keeps clear. */
const CURSOR_FOOTPRINT = { left: -28, top: -28, width: 150, height: 86 };

export type FxLayout = {
  viewport: Size;
  /** Counts the elements the cursor has worked on, so effects can restart. */
  focusId: number;
  /**
   * The smallest meaningful part of what the cursor works on (`tighten.ts`):
   * the control a press reaches, the paragraph typed into, the text.
   */
  focus: Box | undefined;
  bubble: Box | undefined;
  result: Box | undefined;
  gain: Box | undefined;
  /** Where the dragged item lay when it was picked up. */
  carried: Box | undefined;
  caret: Box | undefined;
  captionSide: CaptionSide;
  /** The verb label's size, once it is drawn. */
  label: Size | undefined;
  /** The callout's size, once it is drawn. */
  callout: Size | undefined;
  /**
   * What the callout may never lie on, measured only while it shows: the
   * caption bar where it is, the agent's controls and the phone's dock.
   */
  calloutBlocked: Box[];
  /** How far the caption bar keeps from its side of the window. */
  captionInset: number;
  resting: boolean;
};

export type TrackingSources = {
  /** Whether anything is on screen to measure for. */
  active: () => boolean;
  /**
   * The run is over and its bar still shows: bar and summary dock where
   * they cover nothing the visitor needs (`dockSide`).
   */
  finished: () => boolean;
  /** The layer's root, which holds the bubble and the controls. */
  layer: () => Element | undefined;
  caption: () => HTMLElement | undefined;
  label: () => HTMLElement | undefined;
  callout: () => HTMLElement | undefined;
  /** Whether the cursor only points at the focused element or presses it. */
  intent: () => 'point' | 'press';
  /** The caption bar says what the bubble would: it is not on screen. */
  bubbleHidden: () => boolean;
  focused: () => Element | undefined;
  result: () => Element | undefined;
  gain: () => Element | undefined;
  carried: () => Element | undefined;
  typing: () => boolean;
  cursor: () => { x: number; y: number; movedAt: number };
};

function boxOf(element: Element | null | undefined): Box | undefined {
  if (!element?.isConnected) return undefined;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return undefined;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function sameOptionalBox(first: Box | undefined, second: Box | undefined) {
  if (!first || !second) return first === second;
  return sameBox(first, second);
}

let measuring: CanvasRenderingContext2D | null | undefined;

/** The width of `text` in the field's font, without touching its layout. */
function textWidth(text: string, style: CSSStyleDeclaration): number {
  measuring ??= document.createElement('canvas').getContext('2d');
  if (!measuring) return 0;
  measuring.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return measuring.measureText(text).width;
}

/** The caret of a one-line field: after the text before the selection's end. */
function inputCaret(input: HTMLInputElement): Box | undefined {
  const end = input.selectionEnd;
  if (end === null) return undefined;

  const rect = input.getBoundingClientRect();
  const style = getComputedStyle(input);
  const inset = Number.parseFloat(style.borderLeftWidth) || 0;
  const padding = Number.parseFloat(style.paddingLeft) || 0;
  const written = textWidth(input.value.slice(0, end), style);
  const height = Math.min(
    (Number.parseFloat(style.fontSize) || 16) * 1.3,
    rect.height
  );

  const left = rect.left + inset + padding + written - input.scrollLeft;
  return {
    left: Math.min(Math.max(left, rect.left), rect.right),
    top: rect.top + (rect.height - height) / 2,
    width: 2,
    height,
  };
}

/** The caret of an editor: the end of the page's selection. */
function selectionCaret(): Box | undefined {
  const selection = getSelection();
  if (!selection || selection.rangeCount === 0) return undefined;

  const range = selection.getRangeAt(0).cloneRange();
  range.collapse(false);
  const rects = range.getClientRects();
  const rect = rects[rects.length - 1];
  if (rect && rect.height > 0) {
    return { left: rect.left, top: rect.top, width: 2, height: rect.height };
  }

  // An empty line has no caret rectangle: its block's start stands in.
  const node = range.startContainer;
  const block = node instanceof Element ? node : node.parentElement;
  const box = boxOf(block);
  if (!box) return undefined;
  return { left: box.left, top: box.top, width: 2, height: box.height };
}

/** Where the next typed character appears, when the browser can tell. */
function caretBox(): Box | undefined {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement) return inputCaret(active);
  if (active instanceof HTMLTextAreaElement) return undefined;
  if (active instanceof HTMLElement && active.isContentEditable) {
    return selectionCaret();
  }
  return undefined;
}

export function createFxTracking(sources: TrackingSources): FxLayout {
  const [layout, setLayout] = createStore<FxLayout>({
    viewport: { width: window.innerWidth, height: window.innerHeight },
    focusId: 0,
    focus: undefined,
    bubble: undefined,
    result: undefined,
    gain: undefined,
    carried: undefined,
    caret: undefined,
    captionSide: 'bottom',
    label: undefined,
    callout: undefined,
    calloutBlocked: [],
    captionInset: WINDOW_EDGE,
    resting: false,
  });

  let lastFocused: Element | undefined;
  /**
   * The tight part of an element the cursor points at or presses, and of
   * the marked result: looked up once per element and intent, then only
   * measured. A typed-into field is looked up every frame (the caret moves).
   */
  let tight:
    | { source: Element; intent: 'point' | 'press'; measured: Measured }
    | undefined;
  let tightResult: { source: Element; measured: Measured } | undefined;
  /** What the run worked on and marked last; kept after it let go of them. */
  let lastWorked: Element | undefined;
  let lastMarked: Element | undefined;
  let homeFreeSince: number | undefined;
  /** What the dock's zones last found under them, and when. */
  let scanned: { at: number; zones: number; obstacles: Obstacle[] } | undefined;

  /**
   * Where the finished run's bar and summary dock. The page's controls are
   * looked up now and then, and at once when the zones change (the summary
   * opened or folded).
   */
  const dockPlace = (
    bar: Size,
    summary: Size | undefined,
    viewport: Size
  ): { side: CaptionSide; inset: number } => {
    const chrome = bottomChromeHeight(viewport);
    const insets = {
      top: DOCK_EDGE.top,
      bottom: chrome > 0 ? chrome + CAPTION_GAP : DOCK_EDGE.bottom,
    };
    const zones = dockZones(bar, summary, viewport, insets, CAPTION_GAP);

    const now = performance.now();
    const count = zones.top.length;
    if (
      !scanned ||
      scanned.zones !== count ||
      now - scanned.at >= DOCK_SCAN_MS
    ) {
      const worked = [lastWorked, lastMarked];
      const obstacles = obstaclesIn(
        [...zones.top, ...zones.bottom],
        worked,
        viewport
      );
      scanned = { at: now, zones: count, obstacles };
    }

    const side = dockSide(fxDock.side, zones, scanned.obstacles);
    return { side, inset: insets[side] };
  };

  const measure = () => {
    // Reads.
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const layer = sources.layer();
    const finished = sources.finished();
    const focused = sources.focused();
    if (focused) lastWorked = focused;
    const typing = sources.typing();
    let focus: Box | undefined;
    // An editor the agent holds is marked like one it types into, also
    // while its callout is read before the first key.
    if (focused && (typing || typesInto(focused))) {
      focus = measuredBox(typingTarget(focused, viewport));
    } else if (focused) {
      const intent = sources.intent();
      if (tight?.source !== focused || tight.intent !== intent) {
        tight = {
          source: focused,
          intent,
          measured: tightTarget(focused, intent, viewport),
        };
      }
      focus = measuredBox(tight.measured) ?? boxOf(focused);
    }
    const bubble = sources.bubbleHidden()
      ? undefined
      : boxOf(layer?.querySelector('[data-demo-agent-bubble]'));
    const controls = boxOf(layer?.querySelector('[data-demo-agent-controls]'));
    const marked = sources.result();
    if (marked) lastMarked = marked;
    if (marked && tightResult?.source !== marked) {
      tightResult = {
        source: marked,
        measured: tightTarget(marked, 'point', viewport),
      };
    }
    const result = marked
      ? (measuredBox(tightResult?.measured) ?? boxOf(marked))
      : undefined;
    const gain = boxOf(sources.gain());
    const carried = boxOf(sources.carried());
    const caret = typing ? caretBox() : undefined;
    const captionElement = sources.caption();
    const caption = captionElement && {
      width: captionElement.offsetWidth,
      height: captionElement.offsetHeight,
    };
    const labelElement = sources.label();
    const label = labelElement && {
      width: labelElement.offsetWidth,
      height: labelElement.offsetHeight,
    };
    const calloutElement = sources.callout();
    const callout =
      calloutElement && calloutElement.offsetWidth > 0
        ? {
            width: calloutElement.offsetWidth,
            height: calloutElement.offsetHeight,
          }
        : undefined;
    const cursor = sources.cursor();
    const resting = performance.now() - cursor.movedAt > REST_AFTER_MS;

    // The caption bar goes beside the controls, on the side that is free.
    const controlsOnTop =
      controls !== undefined &&
      controls.top + controls.height / 2 < viewport.height / 2;
    const dock = isTouchDevice() ? TOUCH_DOCK_HEIGHT : WINDOW_EDGE;
    const insets = {
      top:
        controls && controlsOnTop
          ? controls.top + controls.height + CAPTION_GAP
          : WINDOW_EDGE,
      bottom:
        controls && !controlsOnTop
          ? viewport.height - controls.top + CAPTION_GAP
          : dock,
    };
    let side = layout.captionSide;
    let captionInset: number | undefined;
    if (finished) {
      // Bar and summary dock together; the summary lies beside the bar.
      const bar = controls ?? { width: 0, height: 0 };
      const placed = dockPlace(bar, caption, viewport);
      placeDock(placed.side, placed.inset);
      side = placed.side;
      captionInset = placed.inset + bar.height + CAPTION_GAP;
    } else if (caption) {
      const reach = {
        ...CURSOR_FOOTPRINT,
        left: cursor.x + CURSOR_FOOTPRINT.left,
        top: cursor.y + CURSOR_FOOTPRINT.top,
      };
      const anchor: Point = caret
        ? { x: caret.left, y: caret.top + caret.height / 2 }
        : { x: cursor.x, y: cursor.y };
      const working = [
        focus && focusCutout(focus, viewport, anchor),
        bubble,
        reach,
      ];
      const avoid = working.filter((box) => box !== undefined);
      const zones = captionZones(caption, viewport, insets);

      const now = performance.now();
      const homeFree = coveredArea(zones[CAPTION_HOME], avoid) === 0;
      if (!homeFree) homeFreeSince = undefined;
      if (homeFree) homeFreeSince ??= now;
      const homeSettled =
        homeFreeSince !== undefined && now - homeFreeSince >= CAPTION_RETURN_MS;
      side = captionSide(side, zones, avoid, homeSettled);
    }
    // What the callout keeps off; the dock is looked up only while it shows.
    const blocked: Box[] = [];
    if (callout && !finished) {
      if (controls) blocked.push(controls);
      if (caption) {
        const inset = captionInset ?? insets[side];
        const at = { top: inset, bottom: inset };
        blocked.push(captionZones(caption, viewport, at)[side]);
      }
      const chrome = bottomChromeHeight(viewport);
      if (chrome > 0) {
        blocked.push({
          left: 0,
          top: viewport.height - chrome,
          width: viewport.width,
          height: chrome,
        });
      }
    }

    // Writes.
    if (focused !== lastFocused) {
      lastFocused = focused;
      if (focused) setLayout('focusId', (id) => id + 1);
    }
    const next = { focus, bubble, result, gain, carried, caret };
    for (const key of Object.keys(next) as (keyof typeof next)[]) {
      if (!sameOptionalBox(layout[key], next[key])) setLayout(key, next[key]);
    }
    if (
      viewport.width !== layout.viewport.width ||
      viewport.height !== layout.viewport.height
    ) {
      setLayout('viewport', viewport);
    }
    if (
      label?.width !== layout.label?.width ||
      label?.height !== layout.label?.height
    ) {
      setLayout('label', label);
    }
    if (
      callout?.width !== layout.callout?.width ||
      callout?.height !== layout.callout?.height
    ) {
      setLayout('callout', callout);
    }
    if (
      blocked.length !== layout.calloutBlocked.length ||
      blocked.some(
        (box, index) => !sameOptionalBox(box, layout.calloutBlocked[index])
      )
    ) {
      setLayout('calloutBlocked', blocked);
    }
    setLayout({
      captionSide: side,
      captionInset: captionInset ?? insets[side],
      resting,
    });
  };

  createEffect(
    on(sources.active, (active) => {
      if (!active) return;

      // Every frame while the agent works; a finished run's dock follows the
      // page under it at a slower beat.
      let timer: ReturnType<typeof setTimeout> | undefined;
      let frame = requestAnimationFrame(function tick() {
        measure();
        if (!sources.finished()) {
          frame = requestAnimationFrame(tick);
          return;
        }
        timer = setTimeout(() => {
          frame = requestAnimationFrame(tick);
        }, DOCK_MEASURE_MS);
      });
      onCleanup(() => {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
      });
    })
  );

  return layout;
}
