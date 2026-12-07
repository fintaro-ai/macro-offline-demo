/**
 * The interface language of a variant's page. The page draws its own shell
 * outside `AppProviders`, so Macro's account sync (`useInterfaceLanguageSync`)
 * never runs here: the page keeps the language `lib/i18n/i18n.ts` read from
 * storage when it loaded. In a production build the startup chunks evaluate
 * `i18n.ts` before the demo installer has wiped storage and written the boot
 * language (`setInterfaceLanguageHint`, `lifecycle.ts`), so a first German link
 * (`?demo-locale=de`, a branded link) started the page in the browser's
 * language while its frame, which loads later, showed German. The page
 * therefore adopts the stored language when it opens and follows every change
 * a live frame stores (Settings > Appearance inside it).
 */
import {
  interfaceLanguage,
  isLanguage,
  type Language,
  setInterfaceLanguage,
} from '@app/lib/i18n';
import { INTERFACE_LANGUAGE_KEY } from '../lifecycle';

/** The language stored on this device, if it names one of Macro's. */
export function storedInterfaceLanguage(): Language | undefined {
  try {
    const stored = localStorage.getItem(INTERFACE_LANGUAGE_KEY);
    return isLanguage(stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

/** Shows the page in the stored language; true when it had to switch. */
export function adoptStoredInterfaceLanguage(): boolean {
  const stored = storedInterfaceLanguage();
  if (!stored || stored === interfaceLanguage()) return false;
  setInterfaceLanguage(stored);
  return true;
}

/** Follows the language other documents store (a live frame) until stopped. */
export function followStoredInterfaceLanguage(): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === INTERFACE_LANGUAGE_KEY) adoptStoredInterfaceLanguage();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
