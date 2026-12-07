/**
 * The agent's lines in a call, spoken one after another: each lights the
 * agent's speaking ring while it lasts, is read aloud when a voice can (the
 * device's own speech synthesis, `voice/narration.ts`), and otherwise holds
 * for its reading time, so the ring still follows the transcript without a
 * voice (headless browsers, muted for the viewer). The tour does not wait
 * for the voice: when lines come faster than they are spoken, the oldest
 * waiting ones are skipped (they are in the transcript already).
 */

export type SpeechQueueOptions = {
  /** Says `text` out loud; `false` when it could not be heard. */
  speak: (text: string) => Promise<boolean>;
  /** Stops the line being said now. */
  stopSpeaking: () => void;
  /** How long a line shows when it is not heard. */
  holdMs: (text: string) => number;
  /** The agent is speaking (a line starts) or quiet (it ended). */
  onSpeaking: (speaking: boolean) => void;
  /** At most this many lines wait; older ones are skipped. Default 2. */
  maxWaiting?: number;
};

export type SpeechQueue = {
  /** Queues a line; resolves once it was said, skipped or cancelled. */
  say: (text: string) => Promise<void>;
  /** Lines waiting behind the one being said. */
  waiting: () => number;
  /** Stops speaking and drops every waiting line. */
  cancel: () => void;
};

type Line = { text: string; done: () => void };

export function createSpeechQueue(options: SpeechQueueOptions): SpeechQueue {
  const maxWaiting = options.maxWaiting ?? 2;
  const queue: Line[] = [];
  let running = false;
  /** Bumped by `cancel`, so a line under way knows it was stopped. */
  let generation = 0;
  let stopHold: (() => void) | undefined;

  const hold = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        stopHold = undefined;
        resolve();
      }, ms);
      stopHold = () => {
        clearTimeout(timer);
        stopHold = undefined;
        resolve();
      };
    });

  const sayLine = async (line: Line, at: number) => {
    options.onSpeaking(true);
    let heard = false;
    try {
      heard = await options.speak(line.text);
    } catch {
      heard = false;
    }
    if (!heard && at === generation) await hold(options.holdMs(line.text));
    if (at === generation) options.onSpeaking(false);
    line.done();
  };

  const run = async () => {
    if (running) return;
    running = true;
    while (queue.length) {
      const line = queue.shift()!;
      await sayLine(line, generation);
    }
    running = false;
  };

  return {
    say(text) {
      return new Promise<void>((resolve) => {
        if (!text.trim()) {
          resolve();
          return;
        }
        queue.push({ text, done: resolve });
        while (queue.length > maxWaiting) queue.shift()!.done();
        // The loop settles every line itself, and its steps never reject.
        run().catch(() => undefined);
      });
    },
    waiting: () => queue.length,
    cancel() {
      generation += 1;
      for (const line of queue.splice(0)) line.done();
      options.stopSpeaking();
      stopHold?.();
      options.onSpeaking(false);
    },
  };
}
