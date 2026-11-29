import { delay } from './runtime/timing';
import { getDemoStore } from './store/current';
import {
  type DemoStartFlow,
  readDemoMeta,
  updateDemoMeta,
  writeDemoMeta,
} from './store/meta';
import { DEMO_DATABASE } from './store/persistence';
import type { DemoLocale } from './store/types';

/** `?demo-reset` reseeds; `?demo-start=onboarding|signed-out|signed-in` picks how the demo starts. */
export const DEMO_RESET_PARAM = 'demo-reset';
export const DEMO_START_PARAM = 'demo-start';

const DEMO_STORAGE_PREFIX = 'macro-demo:';
const LOGIN_HINT_KEY = 'macro:login';
const INTERFACE_LANGUAGE_KEY = 'interface-language-v1';

const START_FLOWS: readonly DemoStartFlow[] = ['onboarding', 'signed-out', 'signed-in'];

function isStartFlow(value: string | null): value is DemoStartFlow {
  return START_FLOWS.some((flow) => flow === value);
}

/** What the page URL (before the hash) asks the demo to do on this load. */
export function readStartParams(): { reset: boolean; start?: DemoStartFlow } {
  const params = new URLSearchParams(location.search);
  const start = params.get(DEMO_START_PARAM);
  return {
    reset: params.has(DEMO_RESET_PARAM),
    start: isStartFlow(start) ? start : undefined,
  };
}

/** The current URL without the one-shot demo parameters. */
function urlWithoutStartParams(): string {
  const url = new URL(location.href);
  url.searchParams.delete(DEMO_RESET_PARAM);
  url.searchParams.delete(DEMO_START_PARAM);
  return url.href;
}

function clearLoginCookie(): void {
  document.cookie = 'login=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
}

/** The app reads the login hint while its modules load; the installer sets it first. */
export function syncLoginHint(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(LOGIN_HINT_KEY, 'true');
    else localStorage.removeItem(LOGIN_HINT_KEY);
  } catch {
    // Without storage the cookie below still carries the hint.
  }
  if (!signedIn) clearLoginCookie();
}

/** Starts the interface in the demo's language on a first visit or a switch. */
export function setInterfaceLanguageHint(language: string, force: boolean): void {
  try {
    if (force || !localStorage.getItem(INTERFACE_LANGUAGE_KEY)) {
      localStorage.setItem(INTERFACE_LANGUAGE_KEY, language);
    }
  } catch {
    // The account language still applies once it has loaded.
  }
}

/**
 * Clears what a previous page asked to clear, synchronously and before any
 * app module runs: IndexedDB deletions queue ahead of the app's own opens.
 */
export function applyPendingWipe(): void {
  const meta = readDemoMeta();
  const wipe = meta.pendingWipe;
  if (!wipe) return;

  const kept: [string, string][] = [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key) continue;
      if (key.startsWith(DEMO_STORAGE_PREFIX) && (wipe.keepWorlds || key === 'macro-demo:meta')) {
        kept.push([key, localStorage.getItem(key) ?? '']);
      }
    }
    localStorage.clear();
    for (const [key, value] of kept) localStorage.setItem(key, value);
    sessionStorage.clear();
  } catch {
    // Unavailable storage has nothing to clear.
  }
  clearLoginCookie();

  for (const name of wipe.databases) {
    if (name === DEMO_DATABASE && wipe.keepWorlds) continue;
    indexedDB.deleteDatabase(name);
  }
  if (!wipe.keepWorlds) indexedDB.deleteDatabase(DEMO_DATABASE);

  const next = readDemoMeta();
  delete next.pendingWipe;
  writeDemoMeta(next);
}

async function listDatabases(): Promise<string[]> {
  try {
    const databases = (await indexedDB.databases?.()) ?? [];
    return databases.flatMap((database) => (database.name ? [database.name] : []));
  } catch {
    return [];
  }
}

/**
 * Reloads into a clean app: the next boot clears the app's storage (and the
 * demo worlds unless `keepWorlds`) before anything runs.
 */
export async function reloadIntoFreshApp(options: {
  keepWorlds: boolean;
  locale?: DemoLocale;
  pendingStart?: DemoStartFlow;
  url?: string;
}): Promise<void> {
  if (options.keepWorlds) {
    try {
      await getDemoStore().flush();
    } catch {
      // A store that never loaded has nothing to save.
    }
  }
  const databases = await listDatabases();
  updateDemoMeta({
    ...(options.locale ? { locale: options.locale } : {}),
    ...(options.pendingStart ? { pendingStart: options.pendingStart } : {}),
    ...(options.keepWorlds ? {} : { session: undefined, language: undefined }),
    pendingWipe: { databases, keepWorlds: options.keepWorlds },
  });
  location.replace(options.url ?? urlWithoutStartParams());
}

/** Reseeds every world and starts over (`__MACRO_DEMO__.reset()`, `?demo-reset`). */
export async function resetDemo(locale?: DemoLocale): Promise<void> {
  await reloadIntoFreshApp({ keepWorlds: false, locale, pendingStart: 'signed-in' });
}

/** Signs in or out as `flow` asks, on a clean app (`?demo-start=…`). */
export async function restartDemo(flow: DemoStartFlow): Promise<void> {
  await reloadIntoFreshApp({ keepWorlds: true, pendingStart: flow });
}

async function showLocaleNotice(locale: DemoLocale): Promise<void> {
  const [{ toast }, { t }] = await Promise.all([
    import('@core/component/Toast/Toast'),
    import('@app/lib/i18n'),
  ]);
  toast.success(
    locale === 'de' ? t('demo.switchingToGerman') : t('demo.switchingToEnglish')
  );
}

const LOCALE_NOTICE_MS = 1200;

/**
 * Moves to the other locale's world: the demo content follows the
 * interface language. Saves, says so, and reloads into that world with the
 * same session; its own changes stay in the world they were made in.
 */
export async function switchDemoLocale(
  locale: DemoLocale,
  interfaceLanguage: string = locale
): Promise<void> {
  const store = getDemoStore();
  if (store.locale === locale) return;
  updateDemoMeta({ session: store.session });
  setInterfaceLanguageHint(interfaceLanguage, true);
  try {
    await showLocaleNotice(locale);
  } catch (error) {
    console.warn('[demo] locale notice failed', error);
  }
  await delay(LOCALE_NOTICE_MS);
  await reloadIntoFreshApp({ keepWorlds: true, locale, url: location.href });
}
