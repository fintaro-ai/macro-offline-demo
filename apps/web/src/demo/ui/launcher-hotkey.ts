/**
 * Alt+Shift+D (⌥⇧D): the demo launcher's shortcut, through the app's own
 * hotkey system. With the demo shell mounted it opens and closes the demo
 * controls (`shell.tsx`). On the plain demo, where nothing of the demo shows,
 * it turns the demo's tools on and opens the page again with the controls
 * open (`mount.tsx`). It stays out of Macro's shortcut list and command menu.
 */
import { t } from '@app/lib/i18n';
import { registerHotkey } from '@core/hotkey/hotkeys';
import type { RegisterHotkeyReturn } from '@core/hotkey/types';
import { DEMO_SETTINGS_REOPEN_KEY } from '../settings/state';
import { DEMO_TOOLS_STORAGE_KEY } from '../tools';
import { VARIANT_KEY } from '../variants/frame-messages';
import { DEMO_LAUNCHER_HOTKEY, demoToolsUrl, isKitFrame } from './launcher';

/** Registers the shortcut on the app's global scope. */
export function registerDemoLauncherHotkey(
  onPress: () => void
): RegisterHotkeyReturn {
  return registerHotkey({
    scopeId: 'global',
    hotkey: DEMO_LAUNCHER_HOTKEY,
    description: () => t('demo.shellMenuItem'),
    // `hide` keeps it out of the command menu, `sheetHidden` out of the
    // shortcut sheet (which lists hidden keys too), and without a
    // `hotkeyToken` no tooltip or keyboard lesson shows it.
    hide: true,
    sheetHidden: true,
    runWithInputFocused: true,
    keyDownHandler: () => {
      onPress();
      return true;
    },
  });
}

/** Tests replace the navigation; returns a function that restores it. */
let navigate = (url: string): void => {
  if (url === location.href) location.reload();
  else location.replace(url);
};

export function setDemoLauncherNavigator(
  next: (url: string) => void
): () => void {
  const previous = navigate;
  navigate = next;
  return () => {
    navigate = previous;
  };
}

/**
 * Turns the demo's tools on and opens the page again with the demo controls
 * open: the tools are read once per page (`tools.ts`), so only a new page
 * shows them.
 */
export function openDemoToolsPage(): void {
  // A UI kit's frame passes the key to its page; loading the frame itself
  // with the tools would end the kit's desk. The frame's own bridge
  // (`variants/frame-nav.tsx`) forwards the key too, but it loads lazily and
  // seconds after the first paint on a dev server: this answers until then.
  if (isKitFrame(location.search, window.parent !== window)) {
    window.parent.postMessage(
      { type: VARIANT_KEY, key: 'demo' },
      location.origin
    );
    return;
  }
  try {
    localStorage.setItem(DEMO_TOOLS_STORAGE_KEY, '1');
    sessionStorage.setItem(DEMO_SETTINGS_REOPEN_KEY, '1');
  } catch {
    // Without storage `?demo-tools` in the address still turns them on.
  }
  navigate(demoToolsUrl(location.href, navigator.webdriver === true));
}
