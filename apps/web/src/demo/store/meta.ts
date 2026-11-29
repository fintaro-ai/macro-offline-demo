import { type DemoLocale, type DemoSession, isDemoLocale } from './types';

/**
 * How a demo start began (`?demo-start=…`): a fresh signed-in user who still
 * has to onboard, a signed-out visitor, or the default signed-in demo user.
 */
export type DemoStartFlow = 'onboarding' | 'signed-out' | 'signed-in';

/**
 * The small, synchronous part of the demo state, in localStorage. The
 * installer reads it before any app module runs (login hint, locale), and it
 * carries the session and language from one locale's world to the other.
 */
export type DemoMeta = {
  locale: DemoLocale;
  session?: DemoSession;
  /** The signed-in person's own interface language (`null`: automatic). */
  language?: string | null;
  /** A start the next world load applies, then clears. */
  pendingStart?: DemoStartFlow;
  /**
   * Storage the next boot clears before any app module opens it: the app's
   * IndexedDB databases (listed while the previous page ran, since listing is
   * asynchronous) and, unless `keepWorlds`, the demo worlds too.
   */
  pendingWipe?: { databases: string[]; keepWorlds: boolean };
};

const META_KEY = 'macro-demo:meta';

/** German is the demo's first language; the world is set in Vienna. */
export const DEFAULT_DEMO_LOCALE: DemoLocale = 'de';

export function readDemoMeta(): DemoMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : undefined;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'locale' in parsed &&
      isDemoLocale(parsed.locale)
    ) {
      return parsed as DemoMeta;
    }
  } catch {
    // Unreadable meta starts the demo from its defaults.
  }
  return { locale: DEFAULT_DEMO_LOCALE };
}

export function writeDemoMeta(meta: DemoMeta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Without storage the demo still runs; it starts fresh on reload.
  }
}

export function updateDemoMeta(patch: Partial<DemoMeta>): DemoMeta {
  const next = { ...readDemoMeta(), ...patch };
  writeDemoMeta(next);
  return next;
}
