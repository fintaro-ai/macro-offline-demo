/**
 * The focus layer: what each focus mode (`mode.ts`) does on the page. It
 * sets `data-demo-focus` on the document root, where the demo CSS
 * (`focus.css`) reads it, and for the modes that need it:
 *
 * - `reveal`: keeps the list of parts shown so far (`reveal.ts`) on the
 *   root. A part shows when the live agent targets something in it, a tap
 *   lands within `NEAR_PX` of it, the keyboard tabs into it, on Escape and
 *   when the agent's run ends.
 * - `focus`, `stage`: marks the app's regions out of focus: every split
 *   that does not hold the focus as a whole, and inside the focused split
 *   its other regions. In focus is what the agent works on, unless the
 *   visitor presses something meanwhile (hover and focus never take it
 *   from the agent); without the agent, the region last pressed, focused
 *   or hovered (after a short dwell); before any of that the first split.
 * - `quiet`: marks the root idle after `QUIET_AFTER_MS` without movement,
 *   key or tap, never while the agent works.
 *
 * Only trusted events count as the visitor's: the agent's own synthetic
 * events reach the layer through what it publishes (`../agent/runtime/attention.ts`).
 */
import './focus.css';
import { agentAttention, onAgentAttention } from '../agent/runtime/attention';
import type { DemoFocusMode } from './mode';
import {
  nearRect,
  OVERLAY_SELECTOR,
  REVEAL_SELECTORS,
  type RevealPart,
  regionOf,
  regionsToDim,
  revealPartsOf,
} from './regions';
import { createRevealBook } from './reveal';

export const FOCUS_MODE_ATTRIBUTE = 'data-demo-focus';
export const FOCUS_REVEALED_ATTRIBUTE = 'data-demo-focus-revealed';
export const FOCUS_AGENT_ATTRIBUTE = 'data-demo-focus-agent';
export const FOCUS_IDLE_ATTRIBUTE = 'data-demo-focus-idle';
export const FOCUS_DIM_ATTRIBUTE = 'data-demo-focus-dim';
export const FOCUS_ON_ATTRIBUTE = 'data-demo-focus-on';

/** How close to a hidden part a tap shows it. */
const NEAR_PX = 32;
/** How long the pointer rests on a region before focus follows it. */
const HOVER_DWELL_MS = 180;
/** Idle time before `quiet` fades the chrome. */
const QUIET_AFTER_MS = 3500;
/** A focus this soon after Tab came from the keyboard. */
const TAB_WINDOW_MS = 500;
/** How often the page's changes may re-mark the regions. */
const MUTATION_REFRESH_MS = 150;

export type FocusLayer = {
  setMode: (mode: DemoFocusMode) => void;
  /** The parts `reveal` has shown (for tests). */
  revealed: () => RevealPart[];
  dispose: () => void;
};

function marksFocus(mode: DemoFocusMode): boolean {
  return mode === 'focus' || mode === 'stage';
}

export type FocusLayerOptions = {
  /** Whether an event is the visitor's; tests pass their own. */
  trusted?: (event: Event) => boolean;
};

export function startFocusLayer(
  initial: DemoFocusMode,
  options: FocusLayerOptions = {}
): FocusLayer {
  const trusted = options.trusted ?? ((event: Event) => event.isTrusted);
  const root = document.documentElement;
  const book = createRevealBook();
  let mode: DemoFocusMode = initial;
  let userFocus: Element | undefined;
  let agentTarget: Element | undefined;
  /** Which of the two came last: a visitor who takes over wins. */
  let userFocusLatest = false;
  let agentWasActive = agentAttention().active;
  let lastTabAt = Number.NEGATIVE_INFINITY;
  let hoverRegion: Element | undefined;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  let observer: MutationObserver | undefined;
  let dimmed: Element[] = [];
  let focusedRegion: Element | undefined;

  // ---- reveal ----

  const writeRevealed = () => {
    if (mode === 'reveal') {
      root.setAttribute(FOCUS_REVEALED_ATTRIBUTE, book.token());
    } else {
      root.removeAttribute(FOCUS_REVEALED_ATTRIBUTE);
    }
  };

  const reveal = (parts: readonly RevealPart[]) => {
    let changed = false;
    for (const part of parts) changed = book.reveal(part) || changed;
    if (changed) writeRevealed();
  };

  const revealAll = () => {
    if (book.revealAll()) writeRevealed();
  };

  /** Hidden parts that lie within `NEAR_PX` of the point. */
  const revealNear = (point: { x: number; y: number }) => {
    for (const part of book.hidden()) {
      const near = [...document.querySelectorAll(REVEAL_SELECTORS[part])].some(
        (element) => nearRect(element.getBoundingClientRect(), point, NEAR_PX)
      );
      if (near) reveal([part]);
    }
  };

  // ---- focus, stage ----

  const clearMarks = () => {
    for (const element of dimmed) element.removeAttribute(FOCUS_DIM_ATTRIBUTE);
    dimmed = [];
    focusedRegion?.removeAttribute(FOCUS_ON_ATTRIBUTE);
    focusedRegion = undefined;
  };

  /** What is in focus: the agent's target, else the visitor's last choice. */
  const focusElement = (): Element | undefined => {
    const agent =
      agentAttention().active && agentTarget?.isConnected
        ? agentTarget
        : undefined;
    const user = userFocus?.isConnected ? userFocus : undefined;
    return userFocusLatest ? (user ?? agent) : (agent ?? user);
  };

  const refresh = () => {
    refreshTimer = undefined;
    if (!marksFocus(mode)) {
      clearMarks();
      return;
    }
    const element = focusElement();
    const inOverlay = Boolean(element?.closest(OVERLAY_SELECTOR));
    // Before anything was chosen the first split, which holds the page.
    const region = inOverlay
      ? undefined
      : (regionOf(element ?? null) ??
        document.querySelector('[data-split-pane]') ??
        undefined);
    const next = regionsToDim(region);
    for (const element of dimmed) {
      if (!next.includes(element)) element.removeAttribute(FOCUS_DIM_ATTRIBUTE);
    }
    for (const element of next) element.setAttribute(FOCUS_DIM_ATTRIBUTE, '');
    dimmed = next;
    if (focusedRegion !== region) {
      focusedRegion?.removeAttribute(FOCUS_ON_ATTRIBUTE);
      region?.setAttribute(FOCUS_ON_ATTRIBUTE, '');
      focusedRegion = region;
    }
  };

  const scheduleRefresh = (delayMs = 0) => {
    if (refreshTimer !== undefined) return;
    refreshTimer = setTimeout(refresh, delayMs);
  };

  const observe = () => {
    if (marksFocus(mode)) {
      observer ??= new MutationObserver(() =>
        scheduleRefresh(MUTATION_REFRESH_MS)
      );
      observer.observe(document.body, { childList: true, subtree: true });
    } else {
      observer?.disconnect();
    }
  };

  const chooseFocus = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    userFocus = target;
    userFocusLatest = true;
    scheduleRefresh();
  };

  // ---- quiet ----

  const setIdle = (idle: boolean) => {
    if (idle) root.setAttribute(FOCUS_IDLE_ATTRIBUTE, '');
    else root.removeAttribute(FOCUS_IDLE_ATTRIBUTE);
  };

  const activity = () => {
    if (idleTimer !== undefined) clearTimeout(idleTimer);
    idleTimer = undefined;
    setIdle(false);
    if (mode !== 'quiet') return;
    idleTimer = setTimeout(() => {
      idleTimer = undefined;
      if (mode === 'quiet' && !agentAttention().active) setIdle(true);
    }, QUIET_AFTER_MS);
  };

  // ---- events ----

  const onPointerDown = (event: PointerEvent) => {
    if (!trusted(event)) return;
    activity();
    if (mode === 'reveal') {
      reveal(revealPartsOf(event.target as Element | null));
      revealNear({ x: event.clientX, y: event.clientY });
    }
    if (marksFocus(mode)) chooseFocus(event.target);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!trusted(event)) return;
    if (mode === 'quiet') activity();
    if (!marksFocus(mode) || event.pointerType === 'touch') return;
    // While the agent works its target keeps focus: a resting or drifting
    // pointer is no takeover (only a press or a key pauses the agent).
    if (agentAttention().active) {
      hoverRegion = undefined;
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    const region = regionOf(target);
    if (region === hoverRegion) return;
    hoverRegion = region;
    if (hoverTimer !== undefined) clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      hoverTimer = undefined;
      if (agentAttention().active) return;
      if (region && hoverRegion === region) chooseFocus(target);
    }, HOVER_DWELL_MS);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!trusted(event)) return;
    activity();
    if (event.key === 'Tab') lastTabAt = performance.now();
    if (event.key === 'Escape' && mode === 'reveal') revealAll();
  };

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target === document.body) return;
    if (mode === 'reveal' && performance.now() - lastTabAt < TAB_WINDOW_MS) {
      reveal(revealPartsOf(target));
    }
    if (marksFocus(mode) && !agentAttention().active) chooseFocus(target);
  };

  const onActivity = (event: Event) => {
    if (trusted(event) && mode === 'quiet') activity();
  };

  const listen = { capture: true, passive: true } as const;
  document.addEventListener('pointerdown', onPointerDown, listen);
  document.addEventListener('pointermove', onPointerMove, listen);
  document.addEventListener('keydown', onKeyDown, listen);
  document.addEventListener('focusin', onFocusIn, listen);
  document.addEventListener('wheel', onActivity, listen);
  document.addEventListener('touchstart', onActivity, listen);

  const unsubscribe = onAgentAttention((attention) => {
    if (attention.active) root.setAttribute(FOCUS_AGENT_ATTRIBUTE, '');
    else root.removeAttribute(FOCUS_AGENT_ATTRIBUTE);
    // Between steps the agent's last target stays in focus.
    if (attention.target) {
      agentTarget = attention.target;
      userFocusLatest = false;
    }
    if (!attention.active) agentTarget = undefined;
    if (mode === 'reveal') {
      reveal(revealPartsOf(attention.target ?? null));
      // The run is over: everything it did not reach shows now.
      if (agentWasActive && !attention.active) revealAll();
    }
    agentWasActive = attention.active;
    if (mode === 'quiet') activity();
    scheduleRefresh();
  });

  const setMode = (next: DemoFocusMode) => {
    mode = next;
    if (next === 'classic') root.removeAttribute(FOCUS_MODE_ATTRIBUTE);
    else root.setAttribute(FOCUS_MODE_ATTRIBUTE, next);
    if (agentAttention().active) root.setAttribute(FOCUS_AGENT_ATTRIBUTE, '');
    // Choosing "Build step by step" starts it over.
    if (next === 'reveal') book.reset();
    writeRevealed();
    observe();
    activity();
    if (marksFocus(next)) scheduleRefresh();
    else clearMarks();
  };

  setMode(initial);

  return {
    setMode,
    revealed: () => book.revealed(),
    dispose: () => {
      document.removeEventListener('pointerdown', onPointerDown, listen);
      document.removeEventListener('pointermove', onPointerMove, listen);
      document.removeEventListener('keydown', onKeyDown, listen);
      document.removeEventListener('focusin', onFocusIn, listen);
      document.removeEventListener('wheel', onActivity, listen);
      document.removeEventListener('touchstart', onActivity, listen);
      unsubscribe();
      observer?.disconnect();
      for (const timer of [hoverTimer, idleTimer, refreshTimer]) {
        if (timer !== undefined) clearTimeout(timer);
      }
      clearMarks();
      for (const attribute of [
        FOCUS_MODE_ATTRIBUTE,
        FOCUS_REVEALED_ATTRIBUTE,
        FOCUS_AGENT_ATTRIBUTE,
        FOCUS_IDLE_ATTRIBUTE,
      ]) {
        root.removeAttribute(attribute);
      }
    },
  };
}
