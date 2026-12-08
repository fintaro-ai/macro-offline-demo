/**
 * The language model in the offline demo: there is none. Callers check
 * `hasLLM()` and fall back to their rule-based answers, exactly as the
 * original does without a configured model. Nothing here touches the
 * network. `fakeStream` makes a prepared answer arrive piece by piece like
 * a real model's.
 */

export const MODEL = 'demo';
export const MODEL_SMALL = MODEL;

export type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

export function hasLLM(): boolean {
  return false;
}

export function complete(
  _messages: Msg[],
  _opts: { model?: string; json?: boolean; temperature?: number } = {}
): Promise<string> {
  return Promise.reject(new Error('Kein Sprachmodell konfiguriert'));
}

export function completeJson<T>(
  _messages: Msg[],
  _opts: { model?: string } = {}
): Promise<T | null> {
  return Promise.resolve(null);
}

/** Reads an image as JSON: never in the demo. */
export function bildJson<T>(
  _system: string,
  _aufgabe: string,
  _dataUrl: string
): Promise<T | null> {
  return Promise.resolve(null);
}

/** Streams text from the model: never in the demo; use `fakeStream`. */
export function streamText(
  _messages: Msg[],
  _opts: { model?: string; temperature?: number } = {}
): Promise<ReadableStream<Uint8Array>> {
  return Promise.reject(new Error('Kein Sprachmodell konfiguriert'));
}

const warten = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/** Text piece by piece, so the demo feels like a real model. */
export function fakeStream(
  text: string,
  chunk = 18,
  delayMs = 12
): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      for (let i = 0; i < text.length; i += chunk) {
        controller.enqueue(enc.encode(text.slice(i, i + chunk)));
        await warten(delayMs);
      }
      controller.close();
    },
  });
}

/** Words of a text worth matching (longer than three letters, lower case). */
export function stichworte(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-zäöüß0-9]+/)
    .filter((w) => w.length > 3);
}

/**
 * The candidate whose text shares the most keywords with `text`; the first
 * one on a tie. The demo's stand-in for "let the model pick".
 */
export function bestePassung<T>(
  text: string,
  kandidaten: readonly T[],
  textVon: (k: T) => string
): T | undefined {
  const woerter = stichworte(text);
  const punkte = (k: T) => {
    const t = textVon(k).toLowerCase();
    return woerter.filter((w) => t.includes(w)).length;
  };
  let best: T | undefined;
  let bestPunkte = -1;
  for (const k of kandidaten) {
    const p = punkte(k);
    if (p > bestPunkte) {
      best = k;
      bestPunkte = p;
    }
  }
  return best;
}
