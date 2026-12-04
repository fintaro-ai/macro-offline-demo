/**
 * What other demo modules add to the demo shell (src/demo/README.md, "Demo
 * shell"): sections of the demo controls and scripted live events. A domain
 * registers from its own module, like routes and resolvers; the shell lists
 * whatever is registered when it renders.
 *
 * This module holds no UI and imports no app module, so handler modules can
 * import it while the demo loads.
 */
import { createSignal, type JSX } from 'solid-js';

/** A part of the demo controls, e.g. the local AI switch. */
export type DemoPanelSection = {
  id: string;
  /** Lower first. The built-in sections are 100 (language) to 900 (about). */
  order?: number;
  /** False leaves the section out, e.g. while the demo hides its part. */
  shown?: () => boolean;
  /** Renders inside the controls, on desktop and in the phone sheet alike. */
  render: () => JSX.Element;
};

/**
 * The live events the controls offer. `message`, `email` and `task` are the
 * built-in slots (a colleague writes, an email arrives, a task is assigned);
 * a domain that registers one of those kinds takes its slot over.
 */
export type DemoLiveEventKind = 'message' | 'email' | 'task' | 'other';

/** What a played event offers next: a route to look at the result. */
export type DemoLiveEventResult = { route?: string };

export type DemoLiveEvent = {
  id: string;
  kind: DemoLiveEventKind;
  /** Lower first among events of the same kind. */
  order?: number;
  /** The control's label, read where it renders (call `t()` in it). */
  label: () => string;
  /** False greys the event out, e.g. while the domain's data is missing. */
  available?: () => boolean;
  /** Holds a slot until a domain registers an event of the same kind. */
  fallback?: boolean;
  run: () =>
    | DemoLiveEventResult
    | undefined
    | Promise<DemoLiveEventResult | undefined>;
};

const [panelSections, setPanelSections] = createSignal<
  readonly DemoPanelSection[]
>([]);
const [liveEvents, setLiveEvents] = createSignal<readonly DemoLiveEvent[]>([]);

function byOrder<T extends { order?: number }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.order ?? 500) - (b.order ?? 500));
}

/** Adds a section to the demo controls; returns a function that removes it. */
export function registerDemoPanelSection(
  section: DemoPanelSection
): () => void {
  setPanelSections((current) => [
    ...current.filter((existing) => existing.id !== section.id),
    section,
  ]);
  return () =>
    setPanelSections((current) =>
      current.filter((existing) => existing !== section)
    );
}

/** The registered sections, in order (reactive). */
export function demoPanelSections(): readonly DemoPanelSection[] {
  return byOrder(
    panelSections().filter((section) => section.shown?.() ?? true)
  );
}

/** Adds a live event; an event with a registered id replaces it. */
export function registerDemoLiveEvent(event: DemoLiveEvent): () => void {
  setLiveEvents((current) => [
    ...current.filter((existing) => existing.id !== event.id),
    event,
  ]);
  return () =>
    setLiveEvents((current) =>
      current.filter((existing) => existing !== event)
    );
}

/**
 * The registered live events, in order (reactive). Each built-in kind shows
 * one event: the last registered one, a domain's before the shell's
 * fallback, whichever loaded first.
 */
export function demoLiveEvents(): readonly DemoLiveEvent[] {
  const events = liveEvents();
  const shown = new Map<DemoLiveEventKind, DemoLiveEvent>();
  for (const event of events) {
    if (event.kind === 'other') continue;
    const current = shown.get(event.kind);
    if (!current || current.fallback || !event.fallback) {
      shown.set(event.kind, event);
    }
  }
  return byOrder(
    events.filter(
      (event) => event.kind === 'other' || shown.get(event.kind) === event
    )
  );
}
