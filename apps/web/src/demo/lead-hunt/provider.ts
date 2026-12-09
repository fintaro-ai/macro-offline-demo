/**
 * The answer of the lead-hunt session: a "held" turn. The agent runtime asks
 * the AI providers for beats and plays them one by one, waiting for the next
 * beat for as long as the provider's iterator stays pending. This provider
 * answers only the scene's own session: it opens with a thought and the intro
 * line, then waits on a queue the session bridge feeds from the scene's timed
 * ops (notes, then the closing message), and ends when the bridge ends the
 * queue. Until then the turn shows as running, like a real long task.
 *
 * Spike S3 result (read from `agents/runner.ts`): a queue-fed iterator works
 * with the runner as is. `runTurn` awaits `rest.next()` without a timeout, the
 * beats it plays are appended as ACP frames, and the final result frame, the
 * idle turn state and `onDone` follow once the iterator returns. A `pause`
 * beat does nothing there (it only lengthens the previous frame of the same
 * beat), so pacing between beats is done here, in the iterator, with `delay`.
 * `raw` text deltas are appended as they come, which the closing message uses.
 */
import {
  type AiProvider,
  type Beat,
  registerAiProvider,
} from '../handlers/ai-agents-routines-search/ai/provider';
import { delay } from '../runtime/timing';

/** One entry of the queue: a beat to play, a pause before the next, or the end. */
export type HeldItem =
  | { kind: 'beat'; beat: Beat }
  | { kind: 'wait'; ms: number }
  | { kind: 'end' };

/** An async queue with a single reader: the held turn's iterator. */
export class HeldQueue {
  private items: HeldItem[] = [];
  private reader: ((item: HeldItem) => void) | undefined;
  private closed = false;

  /** False once the queue has ended: the item is dropped. */
  push(item: HeldItem): boolean {
    if (this.closed) return false;
    if (item.kind === 'end') this.closed = true;
    const reader = this.reader;
    if (reader) {
      this.reader = undefined;
      reader(item);
    } else {
      this.items.push(item);
    }
    return true;
  }

  /** Ends the queue after the items already in it. Safe to call twice. */
  end(): void {
    this.push({ kind: 'end' });
  }

  get ended(): boolean {
    return this.closed;
  }

  next(): Promise<HeldItem> {
    const item = this.items.shift();
    if (item) return Promise.resolve(item);
    return new Promise((resolve) => {
      this.reader = resolve;
    });
  }
}

export type HeldTurn = {
  sessionId: string;
  /** The opening thought, in the world's language. */
  thought: string;
  /** The first line of the answer. */
  intro: string;
  queue: HeldQueue;
};

async function* heldBeats(
  turn: HeldTurn,
  signal: AbortSignal
): AsyncGenerator<Beat> {
  // A stop from the session UI ends the turn; the queue keeps no reader then.
  const stop = () => turn.queue.end();
  if (signal.aborted) stop();
  signal.addEventListener('abort', stop, { once: true });
  try {
    yield { kind: 'thought', text: turn.thought };
    yield { kind: 'text', text: turn.intro };
    for (;;) {
      const item = await turn.queue.next();
      if (item.kind === 'end') return;
      if (item.kind === 'wait') {
        await delay(item.ms);
        continue;
      }
      yield item.beat;
    }
  } finally {
    signal.removeEventListener('abort', stop);
  }
}

/** Provider id; registering it again replaces the earlier registration. */
export const LEAD_HUNT_PROVIDER_ID = 'lead-hunt';

/** The provider of one held turn; answers no other session. */
export function createHeldTurnProvider(turn: HeldTurn): AiProvider {
  return {
    id: LEAD_HUNT_PROVIDER_ID,
    priority: 1_000,
    answer(request) {
      if (request.sessionId !== turn.sessionId) return undefined;
      return heldBeats(turn, request.signal);
    },
  };
}

/** Registers the held turn's provider; returns its unregister function. */
export function registerHeldTurnProvider(turn: HeldTurn): () => void {
  return registerAiProvider(createHeldTurnProvider(turn));
}
