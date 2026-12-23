/**
 * The demo state the address carries, before the hash (`../README.md`, "URL
 * parameters"): which keys the demo owns and keeps in sync with what the page
 * shows (`sync.ts`), which ones only act once, and how a state turns into
 * query pairs. The address and the presenter's copied link (`../settings/link.ts`)
 * share these encoders, so both name the same state the same way.
 *
 * Pure and import-free: the installer and the frames read it before any app
 * module runs. The readers that turn a value back into state stay with their
 * features (`focusModeRequest`, `themeRequest`, …); this module only writes.
 */

/** A query pair; a `null` value is written as the bare key (`?demo-tools`). */
export type UrlPair = readonly [key: string, value: string | null];

/** The parts choice as the link writes it: a built-in preset plus what differs. */
export type UrlChoice = {
  preset: string;
  hide: readonly string[];
  show: readonly string[];
};

export type UrlColorMode = 'light' | 'dark' | 'system';

/**
 * Everything the address can carry. A field left undefined writes nothing;
 * `false` writes the explicit "off" form, which only a link uses.
 */
export type UrlState = {
  choice?: UrlChoice;
  /** A Branding Studio kit id; Original Macro is the default and absent. */
  brand?: string;
  /** The interface language the person chose (`DemoMeta.language`). */
  locale?: string;
  theme?: UrlColorMode;
  /** Built-in theme ids (`DEFAULT_THEMES`) per mode. */
  lightTheme?: string;
  darkTheme?: string;
  mono?: boolean;
  tools?: boolean;
  focus?: string;
  ui?: string;
  logo?: string;
  desktopTabs?: boolean;
  workspaceShell?: { on: boolean; name?: string };
  /** The show whose tutorial is open: a reload comes back to its overview. */
  lesson?: string;
};

export const DEMO_PRESET_KEY = 'demo-preset';
export const DEMO_HIDE_KEY = 'demo-hide';
export const DEMO_SHOW_KEY = 'demo-show';
export const DEMO_BRAND_KEY = 'demo-brand';
export const DEMO_LOCALE_KEY = 'demo-locale';
export const DEMO_THEME_KEY = 'demo-theme';
export const DEMO_LIGHT_THEME_KEY = 'demo-light-theme';
export const DEMO_DARK_THEME_KEY = 'demo-dark-theme';
export const DEMO_MONO_KEY = 'demo-mono';
export const DEMO_TOOLS_KEY = 'demo-tools';
export const DEMO_FOCUS_KEY = 'demo-focus';
export const DEMO_UI_KEY = 'demo-ui';
export const DEMO_LOGO_KEY = 'demo-logo';
export const DEMO_DESKTOP_TABS_KEY = 'demo-desktop-tabs';
export const WORKSPACE_SHELL_KEY = 'workspace-shell';
/** The state code (`code.ts`): the whole state packed into one value. */
export const STATE_CODE_KEY = 's';

/** The `?demo-brand` values that name Original Macro (`brand-request.ts`). */
export const ORIGINAL_BRAND_WORDS: readonly string[] = [
  'macro',
  'original',
  'macro-original',
];

/** The keys the sync owns and rewrites, in the order it writes them. */
export const OWNED_KEYS = [
  DEMO_PRESET_KEY,
  DEMO_HIDE_KEY,
  DEMO_SHOW_KEY,
  DEMO_BRAND_KEY,
  DEMO_LOCALE_KEY,
  DEMO_THEME_KEY,
  DEMO_LIGHT_THEME_KEY,
  DEMO_DARK_THEME_KEY,
  DEMO_MONO_KEY,
  DEMO_TOOLS_KEY,
  DEMO_FOCUS_KEY,
  DEMO_UI_KEY,
  DEMO_LOGO_KEY,
  DEMO_DESKTOP_TABS_KEY,
  WORKSPACE_SHELL_KEY,
  STATE_CODE_KEY,
] as const;

/**
 * What a link starts a tour with (`../agent/runtime/tour-link.ts`). They act
 * once, but stay in the address while a tutorial is open, and only then.
 */
const TOUR_KEYS = ['demo-tour', 'demo-tour-mode', 'demo-tour-act'] as const;

/**
 * State keys the address keeps readable beside the state code: the
 * presenter's tools, and the workspace shell, whose flag reads its key while
 * the startup modules load, before the installer can unpack a code. An open
 * tutorial is no state to carry, so no code holds it either.
 */
export const READABLE_KEYS: readonly string[] = [
  DEMO_TOOLS_KEY,
  WORKSPACE_SHELL_KEY,
  ...TOUR_KEYS,
];

/** A state key by the short name the code uses: `brand` for `demo-brand`. */
export function shortKey(key: string): string {
  return key.startsWith('demo-') ? key.slice('demo-'.length) : key;
}

/** The state key a short name stands for, or undefined for one the code may not carry. */
export function longKey(short: string): string | undefined {
  const key = (OWNED_KEYS as readonly string[]).includes(`demo-${short}`)
    ? `demo-${short}`
    : short;
  if (!(OWNED_KEYS as readonly string[]).includes(key)) return undefined;
  if (key === STATE_CODE_KEY || READABLE_KEYS.includes(key)) return undefined;
  return key;
}

/**
 * Actions, not state: applied once by their owners and not written back, but
 * for an open tutorial's.
 */
export const ONE_SHOT_KEYS = [
  'demo-reset',
  'demo-start',
  'demo-return',
  ...TOUR_KEYS,
  'demo-tour-speed',
  'demo-live',
  'demo-live-agents',
  'demo-live-speed',
  'demo-dashboard-builder',
  'demo-connect',
  'wt-intro',
] as const;

/** Keys that mark a document as one of the demo's frames. */
export const FRAME_KEYS = [
  'demo-frame',
  'demo-sim',
  'demo-variant-frame',
  'demo-frame-onboarding',
] as const;

const OWNED: ReadonlySet<string> = new Set([...OWNED_KEYS, ...TOUR_KEYS]);
const STRIPPED: ReadonlySet<string> = new Set([
  ...OWNED_KEYS,
  ...ONE_SHOT_KEYS,
]);

/** A built-in theme id as the address writes it: `Macro Light` gives `macro-light`. */
export function themeSlug(id: string): string {
  return id
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
}

/** The built-in theme a value names (its id or its slug), or undefined. */
export function themeIdFromParam(
  value: string | null | undefined,
  ids: readonly string[]
): string | undefined {
  if (!value) return undefined;
  const slug = themeSlug(value);
  return ids.find((id) => themeSlug(id) === slug);
}

const ON_WORDS = ['', '1', 'on', 'true', 'an', 'ein'];
const OFF_WORDS = ['0', 'off', 'false', 'aus'];

/** On, off, or undefined for a missing or unknown value. */
export function switchParam(
  value: string | null | undefined
): boolean | undefined {
  if (value === null || value === undefined) return undefined;
  const word = value.trim().toLowerCase();
  if (ON_WORDS.includes(word)) return true;
  if (OFF_WORDS.includes(word)) return false;
  return undefined;
}

/** The pairs one field writes, in the fixed order of `OWNED_KEYS`. */
export const encode = {
  choice: (choice: UrlChoice): UrlPair[] => [
    [DEMO_PRESET_KEY, choice.preset],
    ...(choice.hide.length > 0
      ? [[DEMO_HIDE_KEY, choice.hide.join(',')] as const]
      : []),
    ...(choice.show.length > 0
      ? [[DEMO_SHOW_KEY, choice.show.join(',')] as const]
      : []),
  ],
  brand: (id: string): UrlPair[] => [[DEMO_BRAND_KEY, id]],
  locale: (language: string): UrlPair[] => [[DEMO_LOCALE_KEY, language]],
  theme: (mode: UrlColorMode): UrlPair[] => [[DEMO_THEME_KEY, mode]],
  lightTheme: (id: string): UrlPair[] => [
    [DEMO_LIGHT_THEME_KEY, themeSlug(id)],
  ],
  darkTheme: (id: string): UrlPair[] => [[DEMO_DARK_THEME_KEY, themeSlug(id)]],
  mono: (on: boolean): UrlPair[] => [[DEMO_MONO_KEY, on ? '1' : '0']],
  tools: (on: boolean): UrlPair[] => [[DEMO_TOOLS_KEY, on ? null : 'off']],
  focus: (mode: string): UrlPair[] => [[DEMO_FOCUS_KEY, mode]],
  ui: (id: string): UrlPair[] => [[DEMO_UI_KEY, id]],
  logo: (variant: string): UrlPair[] => [[DEMO_LOGO_KEY, variant]],
  desktopTabs: (on: boolean): UrlPair[] => [
    [DEMO_DESKTOP_TABS_KEY, on ? null : 'off'],
  ],
  workspaceShell: (shell: { on: boolean; name?: string }): UrlPair[] => [
    [
      WORKSPACE_SHELL_KEY,
      !shell.on ? 'off' : shell.name?.trim() ? shell.name.trim() : null,
    ],
  ],
  lesson: (showId: string): UrlPair[] => [
    ['demo-tour', showId],
    ['demo-tour-mode', 'lernen'],
    // The tiles to choose from, without the cards before them.
    ['demo-tour-act', 'auswahl'],
  ],
} satisfies { [K in keyof UrlState]-?: (value: never) => UrlPair[] };

const FIELD_ORDER = [
  'choice',
  'brand',
  'locale',
  'theme',
  'lightTheme',
  'darkTheme',
  'mono',
  'tools',
  'focus',
  'ui',
  'logo',
  'desktopTabs',
  'workspaceShell',
  'lesson',
] as const satisfies readonly (keyof UrlState)[];

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The pairs a state writes, in a fixed order. `address` leaves out every
 * field equal to its default (the plain page writes nothing); `link` writes
 * every field that is set, as a copied link names what it carries.
 */
export function serialize(
  state: UrlState,
  defaults: UrlState,
  mode: 'address' | 'link'
): UrlPair[] {
  const pairs: UrlPair[] = [];
  for (const field of FIELD_ORDER) {
    const value = state[field];
    if (value === undefined) continue;
    if (mode === 'address' && same(value, defaults[field])) continue;
    const write = encode[field] as (value: unknown) => UrlPair[];
    pairs.push(...write(value));
  }
  return pairs;
}

/** One pair as it stands in a query: readable, commas kept for part lists. */
export function formatPair([key, value]: UrlPair): string {
  if (value === null) return key;
  return `${key}=${encodeURIComponent(value).replace(/%2C/gi, ',')}`;
}

export function formatPairs(pairs: readonly UrlPair[]): string {
  return pairs.map(formatPair).join('&');
}

function keyOf(segment: string): string {
  const raw = segment.split('=', 1)[0] ?? '';
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return raw;
  }
}

/** The query without the segments whose key `drop` names; others stay as written. */
function withoutKeys(search: string, drop: ReadonlySet<string>): string[] {
  return search
    .replace(/^\?/, '')
    .split('&')
    .filter((segment) => segment !== '' && !drop.has(keyOf(segment)));
}

/**
 * `url` with the owned keys replaced by `pairs`: foreign keys keep their
 * place and spelling, the hash is untouched. Returns the same `url`.
 */
export function applyTo(url: URL, pairs: readonly UrlPair[]): URL {
  const kept = withoutKeys(url.search, OWNED);
  const query = [...kept, ...pairs.map(formatPair)].join('&');
  url.search = query ? `?${query}` : '';
  return url;
}

/** `url` without any demo state or one-shot action (a frame's own address). */
export function stripUrlState(url: URL): URL {
  const kept = withoutKeys(url.search, STRIPPED);
  url.search = kept.length > 0 ? `?${kept.join('&')}` : '';
  return url;
}

const NOT_SHARED: ReadonlySet<string> = new Set([
  DEMO_TOOLS_KEY,
  ...ONE_SHOT_KEYS,
  ...FRAME_KEYS,
]);

/**
 * `url` as a visitor shares it ("Aktuelle Ansicht teilen"): the state and the
 * view stay, `?demo-tools`, one-shot actions and frame keys go, so the link
 * opens what the page shows without the presenter's tools or a replayed
 * action. Foreign keys and the hash are kept. Returns the same `url`.
 */
export function shareableUrl(url: URL): URL {
  const kept = withoutKeys(url.search, NOT_SHARED);
  url.search = kept.length > 0 ? `?${kept.join('&')}` : '';
  return url;
}

/**
 * Whether this document is one of the demo's frames (a studio device, the
 * booking simulator, a UI kit's live frame): it never writes an address.
 */
export function isFramedDocument(): boolean {
  try {
    if (window.parent !== window) return true;
    const params = new URLSearchParams(location.search);
    return FRAME_KEYS.some((key) => params.has(key));
  } catch {
    return true;
  }
}
