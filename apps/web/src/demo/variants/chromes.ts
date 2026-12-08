/**
 * The window chrome each UI kit draws in a floating frame
 * (`?demo-layout=float`), keyed by the frame's kit (`?demo-variant-frame`,
 * the `kit` of `shells.ts`). A kit with no entry gets the default title bar
 * (`kit/float/float-chrome.tsx`, Macro's `@ui` buttons); a windows-layout kit
 * adds one lazy entry above the `// new-ui-kit: chromes` anchor
 * (`scripts/new-ui-kit.ts` writes it). An entry loads only in its own kit's
 * frame, and the default draws until it has (`kitChrome`), so a window never
 * shows without its controls. Every chrome gets `FloatChromeProps`.
 */
import type { KitChromeModule } from './kit/float/float-chrome';

/** A kit's window chrome module: its default export draws the title bar. */
export type ChromeModule = KitChromeModule;

export const CHROMES: Readonly<Record<string, () => Promise<ChromeModule>>> = {
  kulisse: () => import('./kulisse/window-chrome'),
  lotse: () => import('./lotse/window-chrome'),
  fensterbank: () => import('./fensterbank/window-chrome'),
  werkbank: () => import('./werkbank/window-chrome'),
  // new-ui-kit: chromes
};

/** The loader of kit `kit`'s own window chrome, if it has one. */
export function chromeLoaderOf(
  kit: string | undefined
): (() => Promise<ChromeModule>) | undefined {
  if (kit === undefined || !Object.hasOwn(CHROMES, kit)) return undefined;
  return CHROMES[kit];
}
