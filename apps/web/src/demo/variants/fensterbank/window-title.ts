/**
 * A window's name on its title bar. The bar draws inside the frame, where
 * the interface language is known, but Macro reports a root window's title
 * in English whatever the language ("Email", "Tasks"). A root window's
 * English name becomes the module's own name in the interface language; any
 * other title (a document, a thread) stays as Macro reports it. Read where
 * it renders, so it follows the language.
 */
import { inEnglish } from '@app/lib/i18n';
import { SIDEBAR_NEXT_NAV_ITEMS } from '@components/app/sidebar-next/nav-items';

/**
 * Macro names a few split roots in English with a name that is not the
 * English name of their module ("Channels" is the Chat module's).
 */
const ROOT_TITLE_MODULE: Readonly<Record<string, string>> = {
  Channels: 'channels',
};

export function localWindowTitle(title: string): string {
  const id = Object.hasOwn(ROOT_TITLE_MODULE, title)
    ? ROOT_TITLE_MODULE[title]
    : undefined;
  const item = SIDEBAR_NEXT_NAV_ITEMS.find(
    (each) => each.id === id || inEnglish(() => each.label) === title
  );
  return item?.label ?? title;
}
