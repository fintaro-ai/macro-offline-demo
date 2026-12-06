/**
 * What the shell's buttons do to the demo: start, restart, reset, switch the
 * content language. Everything that clears storage reloads the page through
 * the core lifecycle (`lifecycle.ts`), which wipes before the app runs again.
 */
import { type Language, setInterfaceLanguage } from '@app/lib/i18n';
import {
  resetDemo,
  restartDemo,
  setInterfaceLanguageHint,
  switchDemoLocale,
} from '../lifecycle';
import { DEMO_VIEWER } from '../seed/world';
import { getDemoStore } from '../store/current';
import { type DemoStartFlow, updateDemoMeta } from '../store/meta';
import { type DemoLocale, demoLocaleFor } from '../store/types';
import { clearShellState, writeShellState } from './state';

export type DemoStartChoice = { locale: DemoLocale; mode: DemoStartFlow };

/**
 * How long a brand picked just before a reload needs to reach storage: the
 * Branding Studio saves 300 ms after a change. A real timer, also under
 * `?demo-fast`, since the save itself is real.
 */
const BRAND_SAVE_MS = 700;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** The running page's world, or undefined while the store loads. */
function loadedStore() {
  const store = getDemoStore();
  try {
    return { locale: store.locale, session: store.session };
  } catch {
    return undefined;
  }
}

/** Whether the running page already shows what `choice` asks for. */
export function startNeedsReload(choice: DemoStartChoice): boolean {
  const current = loadedStore();
  if (!current || current.locale !== choice.locale) return true;
  if (choice.mode !== 'signed-in') return true;
  return !(
    current.session.signedIn && current.session.userId === DEMO_VIEWER.userId
  );
}

/**
 * Records the visitor's start and moves the demo there: nothing to do when
 * the page already shows it, else a reload into the chosen world, session
 * and interface language. Resolves true when the page reloads.
 */
export async function applyStartChoice(
  choice: DemoStartChoice,
  options: { brandChanged: boolean }
): Promise<boolean> {
  writeShellState({ started: true });
  if (!startNeedsReload(choice)) return false;
  updateDemoMeta({ locale: choice.locale, language: choice.locale });
  if (options.brandChanged) await wait(BRAND_SAVE_MS);
  await restartDemo(choice.mode);
  return true;
}

/** Signs in the new hire on a clean app: the real onboarding runs. */
export async function restartOnboarding(): Promise<void> {
  writeShellState({ started: true });
  await restartDemo('onboarding');
}

/** Signs out on a clean app and shows the real sign-in page. */
export async function showSignIn(): Promise<void> {
  writeShellState({ started: true });
  await restartDemo('signed-out');
}

/** Reseeds every world; the start dialog greets the next load again. */
export async function resetDemoData(): Promise<void> {
  const locale = loadedStore()?.locale;
  clearShellState();
  await resetDemo(locale);
}

/**
 * Switches the interface language, and with it the content (German or
 * English, `demoLocaleFor`), for a visitor who is signed out. A language
 * whose world is already loaded switches in place, without a reload. Signed
 * in, the panel goes through the app's own language setting instead, which
 * the demo backend follows with the content.
 */
export async function switchLanguageSignedOut(
  language: Language
): Promise<void> {
  updateDemoMeta({ language });
  const locale = demoLocaleFor(language);
  if (locale === loadedStore()?.locale) {
    setInterfaceLanguageHint(language, true);
    setInterfaceLanguage(language);
    return;
  }
  await switchDemoLocale(locale, language);
}

/** Whether someone is signed in to the demo right now. */
export function demoSignedIn(): boolean {
  return loadedStore()?.session.signedIn ?? false;
}

/** The content locale of the loaded world. */
export function demoLocale(): DemoLocale {
  return getDemoStore().locale;
}
