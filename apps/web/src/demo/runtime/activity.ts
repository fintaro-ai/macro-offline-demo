/**
 * Counts the demo requests in flight, so tests can wait until the page has
 * gone quiet (`__MACRO_DEMO__.idle()`) instead of sleeping.
 */

let inFlight = 0;
let answered = 0;
let lastChange = 0;
const listeners = new Set<() => void>();

function changed(): void {
  lastChange = performance.now();
  for (const listener of listeners) listener();
}

/** Counts `work` as in flight until it settles. */
export async function trackDemoWork<T>(work: Promise<T>): Promise<T> {
  inFlight += 1;
  changed();
  try {
    return await work;
  } finally {
    inFlight -= 1;
    answered += 1;
    changed();
  }
}

export function demoActivity(): { inFlight: number; answered: number } {
  return { inFlight, answered };
}

/**
 * Resolves `true` once no demo request has been in flight for `quietMs`, or
 * `false` after `timeoutMs` (a page that never settles, such as a poll every
 * few hundred milliseconds).
 */
export function whenDemoIdle(
  quietMs = 300,
  timeoutMs = 15_000
): Promise<boolean> {
  return new Promise((resolve) => {
    let quietTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = (idle: boolean) => {
      clearTimeout(quietTimer);
      clearTimeout(timeout);
      listeners.delete(check);
      resolve(idle);
    };

    // Each change restarts the quiet period; only a full one without
    // requests counts as idle.
    const check = () => {
      clearTimeout(quietTimer);
      if (inFlight > 0) return;
      const quietFor = performance.now() - lastChange;
      quietTimer = setTimeout(
        () => finish(true),
        Math.max(0, quietMs - quietFor)
      );
    };

    const timeout = setTimeout(() => finish(false), timeoutMs);
    listeners.add(check);
    check();
  });
}
