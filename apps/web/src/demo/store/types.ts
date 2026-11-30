/** The content language of a demo world; the interface language picks it. */
export type DemoLocale = 'de' | 'en';

export const DEMO_LOCALES: readonly DemoLocale[] = ['de', 'en'];

export function isDemoLocale(value: unknown): value is DemoLocale {
  return value === 'de' || value === 'en';
}

/** Who is signed in. `userId` is a Macro id (`macro|<email>`). */
export type DemoSession = {
  signedIn: boolean;
  userId: string | null;
};

/**
 * One JSON-serialisable world per content locale. Tables map row ids to
 * rows; `kv` holds singletons (settings, counters) keyed `<domain>:<name>`.
 * Every timestamp is an ISO-8601 string, so loading can shift them all to
 * keep the demo current.
 */
export type DemoWorld = {
  version: number;
  locale: DemoLocale;
  seededAt: string;
  session: DemoSession;
  tables: Record<string, Record<string, unknown>>;
  kv: Record<string, unknown>;
};

export type DemoChangeOp = 'insert' | 'update' | 'remove';

/** Emitted for every store write; `table` is `kv` for key-value writes. */
export type DemoChange = {
  table: string;
  op: DemoChangeOp;
  id: string;
};

export type DemoRow = { id: string };
