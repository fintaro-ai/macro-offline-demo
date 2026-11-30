/**
 * Plays the live events the demo controls offer. The three built-in slots
 * (a colleague writes, an email arrives, a task is assigned) play through
 * the owning domains' write paths (`live-defaults.ts`); a domain that
 * registers its own event of a kind takes the slot over, and a slot whose
 * data is missing shows as unavailable instead of faking a result.
 */
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { scheduleDemoEvent } from '../runtime/timing';
import {
  type DemoLiveEvent,
  type DemoLiveEventKind,
  type DemoLiveEventResult,
  demoLiveEvents,
  registerDemoLiveEvent,
} from './extensions';
import {
  emailEventAvailable,
  messageEventAvailable,
  playEmailEvent,
  playMessageEvent,
  playTaskEvent,
  taskEventAvailable,
} from './live-defaults';

/** The built-in slots, in the order the controls list them. */
export const LIVE_EVENT_SLOTS: readonly Exclude<DemoLiveEventKind, 'other'>[] =
  ['message', 'email', 'task'];

/** Seconds between the events of „Alle drei nacheinander“. */
const SEQUENCE_GAP_MS = 4000;

type SlotEvent = {
  label: () => string;
  available: () => boolean;
  run: () => DemoLiveEventResult | undefined;
};

const SLOT_EVENTS: Record<(typeof LIVE_EVENT_SLOTS)[number], SlotEvent> = {
  message: {
    label: () => t('demo.liveMessage'),
    available: messageEventAvailable,
    run: playMessageEvent,
  },
  email: {
    label: () => t('demo.liveEmail'),
    available: emailEventAvailable,
    run: playEmailEvent,
  },
  task: {
    label: () => t('demo.liveTask'),
    available: taskEventAvailable,
    run: playTaskEvent,
  },
};

// The shell's own events hold the slots as fallbacks: a domain's event of
// the same kind replaces them, whenever it registers (`demoLiveEvents`).
for (const [index, kind] of LIVE_EVENT_SLOTS.entries()) {
  registerDemoLiveEvent({
    id: `shell:${kind}`,
    kind,
    order: index + 1,
    fallback: true,
    ...SLOT_EVENTS[kind],
  });
}

export function liveEventAvailable(event: DemoLiveEvent): boolean {
  return event.available?.() ?? true;
}

/**
 * Plays one event where the audience sees it arrive, and offers the result
 * (`open` goes to its route). Tells the visitor when it failed.
 */
export async function playLiveEvent(
  event: DemoLiveEvent,
  open: (route: string) => void
): Promise<void> {
  if (!liveEventAvailable(event)) return;
  try {
    const route = (await event.run())?.route;
    toast.success(t('demo.livePlayed'), {
      subtext: event.label(),
      stack: true,
      actions: route
        ? [{ label: t('demo.liveView'), onClick: () => open(route) }]
        : undefined,
    });
  } catch (error) {
    console.error(`[demo] live event ${event.id} failed`, error);
    toast.failure(t('demo.liveFailed'));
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
export function playLiveSequence(open: (route: string) => void): () => void {
  const playable = slotEvents().filter(liveEventAvailable);
  const cancels = playable.map((event, index) =>
    scheduleDemoEvent(index * SEQUENCE_GAP_MS, () => playLiveEvent(event, open))
  );
  return () => {
    for (const cancel of cancels) cancel();
  };
}
