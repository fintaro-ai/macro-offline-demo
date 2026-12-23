/**
 * Starting, resetting and switching the demo. Everything that clears storage
 * happens at boot, synchronously and before any app module runs: a running
 * page only records what the next boot clears (`pendingWipe`) and reloads.
 */

import {
  WORKSPACE_SHELL_PARAM,
  writeWorkspaceShellChoice,
} from '@app/features/workspace-shell/request';
import { isLanguage } from '@app/lib/i18n/languages';
import { LIVE_AGENT_KEY_STORAGE_KEY } from './agent/backend/key';
import { setOpenLesson } from './agent/runtime/tour-link';
import { DESKTOP_TABS_STORAGE_KEY } from './desktop-tabs/request';
import { DEMO_FOCUS_STORAGE_KEY } from './focus/mode';
import { delay } from './runtime/timing';
import { DEMO_SETTINGS_STORAGE_KEY } from './settings/choice';
import { getDemoStore } from './store/current';
import {
  DEMO_STORAGE_PREFIX,
  type DemoMeta,
  type DemoStartFlow,
  type DemoWipe,
  readDemoMeta,
  updateDemoMeta,
  writeDemoMeta,
} from './store/meta';
import { DEMO_DATABASE, LOCAL_STORAGE_WORLD_PREFIX } from './store/persistence';
import { type DemoLocale, demoLocaleFor, isDemoLocale } from './store/types';
import { DEMO_LOGO_STORAGE_KEY } from './studio/engine/logo-request';
import { DEMO_TOOLS, DEMO_TOOLS_STORAGE_KEY } from './tools';
import { flushUrlState, stopUrlState } from './url-state/notify';
import { stripUrlState } from './url-state/params';

/**
 * URL parameters read before the hash: `?demo-reset` reseeds and
 * `?demo-start=onboarding|signed-out|signed-in` picks how the demo starts;
 * both act once and go from the URL. `?demo-locale=de|en` picks the world and
 * interface language; any other of Macro's interface languages (`fr`, `ja`,
 * …) picks that interface over the world it shows (`demoLocaleFor`). The
 * locale is state, not an action: it stays in the address, which names the
 * chosen language (`url-state/`), and a boot whose locale and language
 * already match it changes nothing. (`?demo-fast` stays: see timing.ts.)
 */
export const DEMO_RESET_PARAM = 'demo-reset';
export const DEMO_START_PARAM = 'demo-start';
export const DEMO_LOCALE_PARAM = 'demo-locale';
/**
 * Marks a URL a handler answered with for a full page load (a checkout's
 * return): a URL that differs only in its hash would not load the page again.
 * Removed on boot like the others.
 */
export const DEMO_RETURN_PARAM = 'demo-return';

const LOGIN_HINT_KEY = 'macro:login';
/** Where `lib/i18n/i18n.ts` remembers the interface language on this device. */
export const INTERFACE_LANGUAGE_KEY = 'interface-language-v1';
/** The query persistence scope: a new one leaves every persisted query behind. */
const CACHE_SCOPE_KEY = 'graphql-cache:scope';

const START_FLOWS: readonly DemoStartFlow[] = [
  'onboarding',
  'signed-out',
  'signed-in',
];

/** IndexedDB databases the demo owns (`macro-demo-files`…), kept by every wipe. */
const DEMO_DATABASE_PREFIX = 'macro-demo';

function isStartFlow(value: string | null): value is DemoStartFlow {
  return START_FLOWS.some((flow) => flow === value);
}

export type DemoBootParams = {
  reset: boolean;
  start?: DemoStartFlow;
  locale?: DemoLocale;
  /** The interface language, when the link names one; else the locale's. */
  language?: string;
};

export function readBootParams(): DemoBootParams {
  const params = new URLSearchParams(location.search);
  const start = params.get(DEMO_START_PARAM);
  const locale = params.get(DEMO_LOCALE_PARAM);
  const language =
    isDemoLocale(locale) || isLanguage(locale) ? locale : undefined;
  return {
    reset: params.has(DEMO_RESET_PARAM),
    start: isStartFlow(start) ? start : undefined,
    locale: language ? demoLocaleFor(language) : undefined,
    language,
  };
}

/**
 * The address without the one-shot parameters; the locale goes with a reset
 * or start, which set the language themselves.
 */
function urlWithoutBootParams(withLocale: boolean): string {
  const url = new URL(location.href);
  url.searchParams.delete(DEMO_RESET_PARAM);
  url.searchParams.delete(DEMO_START_PARAM);
  url.searchParams.delete(DEMO_RETURN_PARAM);
  if (withLocale) url.searchParams.delete(DEMO_LOCALE_PARAM);
  return url.href;
}

/**
 * Turns this page's parameters into a pending start and wipe. A reset clears
 * the app and reseeds; a start clears the app and keeps the worlds; both go
 * from the URL. A locale that differs from the stored one moves into its
 * world as a switch at runtime does (the app's caches go, preferences stay);
 * one that matches changes nothing, so the address can keep it.
 */
export function applyBootParams(): void {
  const params = readBootParams();
  const search = new URLSearchParams(location.search);
  if (!params.reset && !params.start) {
    // A return from a handler's URL (checkout) only has its marker to drop.
    if (search.has(DEMO_RETURN_PARAM)) {
      history.replaceState(history.state, '', urlWithoutBootParams(false));
    }
    if (params.locale) applyLocaleParam(params.locale, params.language);
    return;
  }

  const meta = readDemoMeta();
  const next: DemoMeta = { ...meta };
  if (params.locale) {
    next.locale = params.locale;
    next.language = params.language ?? params.locale;
  }
  if (params.reset) {
    next.session = undefined;
    if (!params.locale) next.language = undefined;
    // The plain app comes back, unless the link names the workspace theme.
    if (!search.has(WORKSPACE_SHELL_PARAM)) writeWorkspaceShellChoice(false);
  }
  const start = params.start ?? (params.reset ? 'signed-in' : undefined);
  if (start) next.pendingStart = start;
  next.pendingWipe = {
    scope: 'all',
    databases: meta.knownDatabases ?? [],
    keepWorlds: !params.reset,
  };
  writeDemoMeta(next);
  history.replaceState(history.state, '', urlWithoutBootParams(true));
}

/** A kept `?demo-locale`: nothing when it matches, else a switch into its world. */
function applyLocaleParam(locale: DemoLocale, language: string = locale): void {
  const meta = readDemoMeta();
  if (meta.locale === locale && meta.language === language) return;
  // The interface starts in the link's language, as after a switch.
  setInterfaceLanguageHint(language, true);
  // Only the language changes: the world, caches and preferences stay.
  if (meta.locale === locale) {
    writeDemoMeta({ ...meta, language });
    return;
  }
  writeDemoMeta({
    ...meta,
    locale,
    language,
    pendingWipe: {
      scope: 'caches',
      databases: meta.knownDatabases ?? [],
      keepWorlds: true,
    },
  });
}

function clearLoginCookie(): void {
  document.cookie = 'login=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
}

function clearLocalStorage(wipe: DemoWipe): void {
  if (wipe.scope === 'caches') {
    localStorage.removeItem(CACHE_SCOPE_KEY);
    return;
  }
  const kept: [string, string][] = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key) continue;
    // `?demo-tools` stays on until `?demo-tools=off`, whatever else the URL asks.
    if (key === DEMO_TOOLS_STORAGE_KEY) {
      kept.push([key, localStorage.getItem(key) ?? '']);
      continue;
    }
    if (!key.startsWith(DEMO_STORAGE_PREFIX)) continue;
    if (!wipe.keepWorlds && key.startsWith(LOCAL_STORAGE_WORLD_PREFIX))
      continue;
    // A reset also brings back everything the demo settings hid.
    if (!wipe.keepWorlds && key === DEMO_SETTINGS_STORAGE_KEY) continue;
    // A presenter's model key does not outlive a reset (`agent/backend/key.ts`).
    if (!wipe.keepWorlds && key === LIVE_AGENT_KEY_STORAGE_KEY) continue;
    // ... and the original look: the focus mode goes back to `classic`.
    if (!wipe.keepWorlds && key === DEMO_FOCUS_STORAGE_KEY) continue;
    // ... and a kit's logo goes back to the workspace header.
    if (!wipe.keepWorlds && key === DEMO_LOGO_STORAGE_KEY) continue;
    // ... and the plain app comes back: desktop tabs are off.
    if (!wipe.keepWorlds && key === DESKTOP_TABS_STORAGE_KEY) continue;
    kept.push([key, localStorage.getItem(key) ?? '']);
  }
  localStorage.clear();
  for (const [key, value] of kept) localStorage.setItem(key, value);
}

/**
 * Clears what a previous page or the boot parameters asked to clear. Runs
 * before any app module: the IndexedDB deletions queue ahead of the app's
 * own opens, so the app never reads what was cleared.
 */
export function applyPendingWipe(): void {
  const meta = readDemoMeta();
  const wipe = meta.pendingWipe;
  if (!wipe) return;

  try {
    clearLocalStorage(wipe);
    if (wipe.scope === 'all') sessionStorage.clear();
  } catch {
    // Unavailable storage has nothing to clear.
  }
  if (wipe.scope === 'all') clearLoginCookie();

  for (const name of wipe.databases) {
    if (name.startsWith(DEMO_DATABASE_PREFIX)) continue;
    indexedDB.deleteDatabase(name);
  }
  if (!wipe.keepWorlds) indexedDB.deleteDatabase(DEMO_DATABASE);

  delete meta.pendingWipe;
  writeDemoMeta(meta);
}

/**
 * The app reads the login hint while its modules load; the installer sets it
 * first. A production build has evaluated the app's identity gate
 * (`@core/context/user-info-gate`) before the installer runs, and the gate
 * read the hint once, at import: on a wiped page (a start link, a restart, a
 * first visit) it saw no hint, never asked who is signed in and sent the
 * visitor to the signed-out `/welcome`, where the onboarding ran in English
 * and the agent's walk lost its route. The gate listens for the `storage`
 * event another tab's sign-in raises, so signing in raises it here too.
 */
export function syncLoginHint(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(LOGIN_HINT_KEY, 'true');
    else localStorage.removeItem(LOGIN_HINT_KEY);
  } catch {
    // Without storage the cookie still carries the hint.
  }
  if (!signedIn) {
    clearLoginCookie();
    return;
  }
  window.dispatchEvent(
    new StorageEvent('storage', { key: LOGIN_HINT_KEY, newValue: 'true' })
  );
}

/** Starts the interface in the demo's language on a first visit or a switch. */
export function setInterfaceLanguageHint(
  language: string,
  force: boolean
): void {
  try {
    if (force || !localStorage.getItem(INTERFACE_LANGUAGE_KEY)) {
      localStorage.setItem(INTERFACE_LANGUAGE_KEY, language);
    }
  } catch {
    // The account language still applies once it has loaded.
  }
}

/** Whether this boot starts signed in, before the world has loaded. */
export function bootSignedIn(meta: DemoMeta): boolean {
  if (meta.pendingStart) return meta.pendingStart !== 'signed-out';
  return meta.session?.signedIn ?? true;
}

async function listAppDatabases(): Promise<string[]> {
  try {
    const databases = (await indexedDB.databases?.()) ?? [];
    return databases.flatMap((database) =>
      database.name && !database.name.startsWith(DEMO_DATABASE_PREFIX)
        ? [database.name]
        : []
    );
  } catch {
    return [];
  }
}

/**
 * Records the app's IndexedDB databases, so a later boot can delete them
 * synchronously (`?demo-start`, `?demo-reset`). The installer calls it a few
 * times while the app starts.
 */
export async function rememberAppDatabases(): Promise<void> {
  const databases = await listAppDatabases();
  const known = new Set([
    ...(readDemoMeta().knownDatabases ?? []),
    ...databases,
  ]);
  updateDemoMeta({ knownDatabases: [...known].sort() });
}

/** Reloads into a clean app: the next boot clears storage before anything runs. */
async function reloadWith(
  meta: Partial<DemoMeta>,
  wipe: Omit<DemoWipe, 'databases'>
): Promise<void> {
  if (wipe.keepWorlds) {
    try {
      await getDemoStore().flush();
    } catch {
      // A store that never loaded has nothing to save.
    }
  }
  const databases = await listAppDatabases();
  updateDemoMeta({ ...meta, pendingWipe: { ...wipe, databases } });
  // A URL that differs only in its hash would not reload: replace, then
  // reload. A reset starts from the plain demo, so the sync stops and the
  // address loses its state (the hash stays); otherwise the address names
  // the new state (the language, `url-state/`). Where no sync runs, a stale
  // locale goes so it cannot switch back.
  const reset = wipe.scope === 'all' && !wipe.keepWorlds;
  // The workspace theme is read before the next boot's wipe runs.
  if (reset) writeWorkspaceShellChoice(false);
  if (reset && stopUrlState()) {
    const plain = stripUrlState(new URL(location.href));
    history.replaceState(history.state, '', plain.href);
  } else {
    history.replaceState(history.state, '', urlWithoutBootParams(false));
    if (reset || !flushUrlState()) {
      history.replaceState(history.state, '', urlWithoutBootParams(true));
    }
  }
  location.reload();
}

/** Reseeds every world and starts over signed in (`__MACRO_DEMO__.reset()`). */
export async function resetDemo(locale?: DemoLocale): Promise<void> {
  await reloadWith(
    {
      ...(locale ? { locale, language: locale } : { language: undefined }),
      session: undefined,
      pendingStart: 'signed-in',
    },
    { scope: 'all', keepWorlds: false }
  );
}

/** Signs in or out as `flow` asks, on a clean app (`__MACRO_DEMO__.start()`). */
export async function restartDemo(flow: DemoStartFlow): Promise<void> {
  // A new start leaves an open tutorial: the address must not reopen it over
  // the flow asked for, or over a run queued for the next load.
  setOpenLesson(undefined);
  await reloadWith({ pendingStart: flow }, { scope: 'all', keepWorlds: true });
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
 * interface language. Saves and reloads into that world with the same
 * session; each world keeps its own changes. Preferences such as the theme
 * stay; the app's query caches go. Only with the demo's tools does a toast
 * say so first: the plain page shows no demo UI.
 */
export async function switchDemoLocale(
  locale: DemoLocale,
  interfaceLanguage: string = locale
): Promise<void> {
  const store = getDemoStore();
  if (store.locale === locale) return;
  // A chosen language follows the switch, so the address names the new one;
  // an automatic one (unset) stays automatic.
  const chosen = typeof readDemoMeta().language === 'string';
  updateDemoMeta({
    session: store.session,
    ...(chosen ? { language: interfaceLanguage } : {}),
  });
  setInterfaceLanguageHint(interfaceLanguage, true);
  if (DEMO_TOOLS) {
    try {
      await showLocaleNotice(locale);
    } catch (error) {
      console.warn('[demo] locale notice failed', error);
    }
    await delay(LOCALE_NOTICE_MS);
  }
  await reloadWith({ locale }, { scope: 'caches', keepWorlds: true });
}
