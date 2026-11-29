const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Worlds older than this are moved forward on load. */
export const TIME_SHIFT_THRESHOLD_MS = 60 * 60 * 1000;

function shiftString(value: string, deltaMs: number, deltaDays: number) {
  if (ISO_DATE_TIME.test(value)) {
    const time = Date.parse(value);
    return Number.isNaN(time) ? value : new Date(time + deltaMs).toISOString();
  }

  // Due dates and other calendar days move by whole days, so "today" stays today.
  if (ISO_DATE.test(value) && deltaDays !== 0) {
    const time = Date.parse(`${value}T00:00:00Z`);
    if (Number.isNaN(time)) return value;
    return new Date(time + deltaDays * DAY_MS).toISOString().slice(0, 10);
  }

  return value;
}

/**
 * Moves every ISO-8601 timestamp (and calendar date) string in `value` by
 * `deltaMs`, in place. Numbers are left alone, so seeds store times as ISO
 * strings.
 */
export function shiftTimestamps(value: unknown, deltaMs: number): void {
  const deltaDays = Math.round(deltaMs / DAY_MS);
  const visit = (container: unknown): void => {
    if (Array.isArray(container)) {
      for (let index = 0; index < container.length; index++) {
        const item: unknown = container[index];
        if (typeof item === 'string') {
          container[index] = shiftString(item, deltaMs, deltaDays);
        } else {
          visit(item);
        }
      }
      return;
    }

    if (container === null || typeof container !== 'object') return;

    const record = container as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const item = record[key];
      if (typeof item === 'string') {
        record[key] = shiftString(item, deltaMs, deltaDays);
      } else {
        visit(item);
      }
    }
  };
  visit(value);
}
