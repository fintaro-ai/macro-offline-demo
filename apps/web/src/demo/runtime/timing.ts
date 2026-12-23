/**
 * Simulated latency and scripted delays. `?demo-fast` (in the page URL,
 * before the hash) turns them off, so tests never wait on real timers.
 */
export const DEMO_FAST =
  typeof location !== 'undefined' &&
  new URLSearchParams(location.search).has('demo-fast');

const MIN_LATENCY_MS = 30;
const MAX_LATENCY_MS = 120;

let requestSequence = 0;

/** FNV-1a, enough to spread latencies deterministically. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** 30–120 ms, the same sequence on every load. */
export function demoLatencyMs(key: string): number {
  if (DEMO_FAST) return 0;
  requestSequence += 1;
  const spread = MAX_LATENCY_MS - MIN_LATENCY_MS;
  return MIN_LATENCY_MS + (hashString(`${key}#${requestSequence}`) % spread);
}

/** Waits `ms`, or not at all under `?demo-fast`. */
export function delay(ms: number): Promise<void> {
  if (DEMO_FAST || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Starts demo work nobody awaits (socket replies, scheduled moments) and logs
 * a failure instead of leaving an unhandled rejection.
 */
export function detach(work: unknown, label: string): void {
  Promise.resolve(work).catch((error: unknown) => {
    console.error(`[demo] ${label} failed`, error);
  });
}

type Timer = ReturnType<typeof setTimeout>;

/** The scripted moments still to come. */
const scheduled = new Set<Timer>();

/**
 * Runs a scripted moment later ("a colleague just replied"). Under
 * `?demo-fast` it runs on the next task. Returns a cancel function.
 */
export function scheduleDemoEvent(
  delayMs: number,
  run: () => void | Promise<void>
): () => void {
  const timer = setTimeout(
    () => {
      scheduled.delete(timer);
      detach(runScheduled(run), 'scheduled event');
    },
    DEMO_FAST ? 0 : delayMs
  );
  scheduled.add(timer);
  return () => {
    scheduled.delete(timer);
    clearTimeout(timer);
  };
}

/** Nothing scheduled so far happens any more (a tutorial's example is over). */
export function dropDemoEvents(): void {
  for (const timer of scheduled) clearTimeout(timer);
  scheduled.clear();
}

// Async so a synchronous throw becomes a rejection `detach` reports.
async function runScheduled(run: () => void | Promise<void>): Promise<void> {
  await run();
}
