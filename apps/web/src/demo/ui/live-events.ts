/**
 * Plays the live events the demo controls offer. The three built-in slots
 * (a colleague writes, an email arrives, a task is assigned) belong to the
 * domains that own the data; until a domain registers its event the slot
 * shows as unavailable instead of faking a result.
 */
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { scheduleDemoEvent } from '../runtime/timing';
import {
  type DemoLiveEvent,
  type DemoLiveEventKind,
  demoLiveEvents,
  registerDemoLiveEvent,
} from './extensions';

/** The built-in slots, in the order the controls list them. */
export const LIVE_EVENT_SLOTS: readonly Exclude<DemoLiveEventKind, 'other'>[] =
  ['message', 'email', 'task'];

/** Seconds between the events of „Alle drei nacheinander“. */
const SEQUENCE_GAP_MS = 4000;

const SLOT_LABELS = {
  message: () => t('demo.liveMessage'),
  email: () => t('demo.liveEmail'),
  task: () => t('demo.liveTask'),
} as const;

// Placeholders hold each slot's place and label; a domain's event of the
// same kind registered later replaces them (`demoLiveEvents`).
for (const [index, kind] of LIVE_EVENT_SLOTS.entries()) {
  registerDemoLiveEvent({
    id: `shell:${kind}`,
    kind,
    order: index + 1,
    label: SLOT_LABELS[kind],
    fallback: true,
    available: () => false,
    run: () => undefined,
  });
}

export function liveEventAvailable(event: DemoLiveEvent): boolean {
  return event.available?.() ?? true;
}

/**
 * Plays one event. Resolves with the route to its result, if the event
 * names one, and tells the visitor when it failed.
 */
export async function playLiveEvent(
  event: DemoLiveEvent
): Promise<string | undefined> {
  if (!liveEventAvailable(event)) return undefined;
  try {
    const result = await event.run();
    return result?.route;
  } catch (error) {
    console.error(`[demo] live event ${event.id} failed`, error);
    toast.failure(t('demo.liveFailed'));
    return undefined;
  }
}

/** The available events of the built-in slots, in slot order. */
export function slotEvents(): DemoLiveEvent[] {
  const events = demoLiveEvents();
  return LIVE_EVENT_SLOTS.flatMap((kind) => {
    const event = events.find((candidate) => candidate.kind === kind);
    return event ? [event] : [];
  });
}

/**
 * Plays the built-in slots one after another, a few seconds apart, the way
 * they would happen during a presentation. Returns a cancel function.
 */
export function playLiveSequence(): () => void {
  const playable = slotEvents().filter(liveEventAvailable);
  const cancels = playable.map((event, index) =>
    scheduleDemoEvent(index * SEQUENCE_GAP_MS, async () => {
      await playLiveEvent(event);
    })
  );
  return () => {
    for (const cancel of cancels) cancel();
  };
}
