/** The content language of a demo world; the interface language picks it. */
export type DemoLocale = 'de' | 'en';

export const DEMO_LOCALES: readonly DemoLocale[] = ['de', 'en'];

export function isDemoLocale(value: unknown): value is DemoLocale {
  return value === 'de' || value === 'en';
}

/**
 * The world an interface language shows: German content for German, the
 * English content for every other of Macro's languages (French, Japanese, …),
 * whose interface stays in that language.
 */
export function demoLocaleFor(language: string | null | undefined): DemoLocale {
  return language === 'de' ? 'de' : 'en';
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

/** Rows by table and id: a world's tables, each row as the store holds it. */
export type DemoRows = Readonly<
  Record<string, Readonly<Record<string, DemoRow>>>
>;

/** Emitted for every store write; `table` is `kv` for key-value writes. */
export type DemoChange = {
  table: string;
  op: DemoChangeOp;
  id: string;
};

export type DemoRow = { id: string };
