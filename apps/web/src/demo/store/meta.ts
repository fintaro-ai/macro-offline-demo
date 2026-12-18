import { browserLanguage } from '@app/lib/i18n/languages';
import { notifyUrlState } from '../url-state/notify';
import {
  type DemoLocale,
  type DemoSession,
  demoLocaleFor,
  isDemoLocale,
} from './types';

/**
 * How a demo start began (`?demo-start=…`): a fresh signed-in user who still
 * has to onboard, a signed-out visitor, or the default signed-in demo user.
 */
export type DemoStartFlow = 'onboarding' | 'signed-out' | 'signed-in';

/**
 * What the next boot clears before any app module opens it. `all` clears the
 * app's local storage and session storage (keys under `macro-demo:` stay);
 * `caches` only the app's query caches, keeping preferences such as the theme.
 * `databases` are the app's IndexedDB databases, listed while an earlier page
 * ran, since listing is asynchronous.
 */
export type DemoWipe = {
  scope: 'all' | 'caches';
  databases: string[];
  /** Keep the demo worlds (false reseeds them). */
  keepWorlds: boolean;
};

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
  pendingWipe?: DemoWipe;
  /** The app's IndexedDB databases, last listed while the demo ran. */
  knownDatabases?: string[];
  /**
   * The world pack (cast) the last boot ran on; absent means the default.
   * A boot on another pack remaps the session and clears the app's caches
   * (`store/world-pack.ts`).
   */
  worldPack?: string;
};

/** Local storage keys with this prefix belong to the demo and survive wipes. */
export const DEMO_STORAGE_PREFIX = 'macro-demo:';

const META_KEY = `${DEMO_STORAGE_PREFIX}meta`;

/**
 * A first visit's world follows the browser's languages, as macro main's
 * interface does (`browserInterfaceLanguage` in `lib/i18n/i18n.ts`): German
 * for a German browser, English for every other one. `?demo-locale` and the
 * Appearance language switch pick another.
 */
export function initialDemoLocale(): DemoLocale {
  try {
    const preferred = navigator.languages?.length
      ? navigator.languages
      : [navigator.language];
    return demoLocaleFor(browserLanguage(preferred));
  } catch {
    return 'en';
  }
}

/**
 * The interface language a boot starts in before the account's setting has
 * loaded: the one picked, else the browser's when its world is the one
 * loading (French on the English world stays French), else the world's.
 */
export function bootInterfaceLanguage(meta: DemoMeta): string {
  if (meta.language) return meta.language;
  try {
    const preferred = navigator.languages?.length
      ? navigator.languages
      : [navigator.language];
    const browser = browserLanguage(preferred);
    if (browser && demoLocaleFor(browser) === meta.locale) return browser;
  } catch {
    // Without the browser's languages the world's language stands.
  }
  return meta.locale;
}

let previewMeta: DemoMeta | undefined;

/** The frame can finish onboarding without signing the outer Studio into a different account. */
export function beginOnboardingPreview(): void {
  const parentMeta = readDemoMeta();
  previewMeta = {
    locale: parentMeta.locale,
    language: parentMeta.language,
    pendingStart: 'onboarding',
  };
}

export function readDemoMeta(): DemoMeta {
  if (previewMeta) return previewMeta;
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
  return { locale: initialDemoLocale() };
}

export function writeDemoMeta(meta: DemoMeta): void {
  if (previewMeta) {
    previewMeta = meta;
    return;
  }
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Without storage the demo still runs; it starts fresh on reload.
  }
  // The address names the chosen language (`../url-state/`).
  notifyUrlState();
}

export function updateDemoMeta(patch: Partial<DemoMeta>): DemoMeta {
  const next = { ...readDemoMeta(), ...patch };
  writeDemoMeta(next);
  return next;
}
