import { getShortcutSheet } from '@core/hotkey/getCommands';
import { useHotKeyRoot } from '@core/hotkey/hotkeys';
import { setActiveScope, setPressedKeys } from '@core/hotkey/state';
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoShows } from '../settings/access';
import { demoPart } from '../settings/parts';
import { DEMO_SETTINGS_REOPEN_KEY } from '../settings/state';
import { DEMO_TOOLS, DEMO_TOOLS_STORAGE_KEY } from '../tools';
import {
  createLauncherGuard,
  DEMO_LAUNCHER_HOTKEY,
  demoLauncherShown,
  demoToolsUrl,
  isKitFrame,
  LAUNCHER_DWELL_MS,
  LAUNCHER_WAKE_MS,
  type LauncherPress,
} from './launcher';
import {
  openDemoToolsPage,
  registerDemoLauncherHotkey,
  setDemoLauncherNavigator,
} from './launcher-hotkey';
import { demoShellVisible } from './visibility';

vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));

const MOUSE: LauncherPress = {
  trusted: true,
  keyboard: false,
  automated: false,
};

function clock(start = 1000) {
  let time = start;
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe('launcher visibility', () => {
  it('has no button on the plain demo: the shell needs the demo tools', () => {
    expect(DEMO_TOOLS).toBe(false);
    expect(demoShellVisible()).toBe(false);
  });

  it('shows the button by default and lets the demo-launcher part hide it', () => {
    const part = demoPart('demo-launcher');
    expect(part?.group).toBe('demo');
    expect(part?.toolsOnly).toBe(true);
    expect(demoShows('demo-launcher')).toBe(true);
    const shown = { partShown: true, guideOpen: false, chapterRunning: false };
    expect(demoLauncherShown(shown)).toBe(true);
    expect(demoLauncherShown({ ...shown, partShown: false })).toBe(false);
  });

  it('steps aside for the guide sheet and a running guide chapter', () => {
    const shown = { partShown: true, guideOpen: false, chapterRunning: false };
    expect(demoLauncherShown({ ...shown, guideOpen: true })).toBe(false);
    expect(demoLauncherShown({ ...shown, chapterRunning: true })).toBe(false);
  });
});

describe('launcher dwell guard', () => {
  it('opens after the pointer rested on the button', () => {
    const time = clock();
    const guard = createLauncherGuard(time.now);
    guard.enter();
    time.advance(LAUNCHER_DWELL_MS);
    expect(guard.press(MOUSE)).toBe('open');
  });

  it('only wakes on a passing click, and opens on the next press', () => {
    const time = clock();
    const guard = createLauncherGuard(time.now);
    guard.enter();
    time.advance(LAUNCHER_DWELL_MS - 1);
    expect(guard.press(MOUSE)).toBe('wake');
    guard.leave();
    time.advance(200);
    guard.enter();
    expect(guard.press(MOUSE)).toBe('open');
  });

  it('falls asleep again when the second press comes too late', () => {
    const time = clock();
    const guard = createLauncherGuard(time.now);
    expect(guard.press(MOUSE)).toBe('wake');
    time.advance(LAUNCHER_WAKE_MS);
    expect(guard.press(MOUSE)).toBe('wake');
  });

  it('forgets the rest when the pointer leaves', () => {
    const time = clock();
    const guard = createLauncherGuard(time.now);
    guard.enter();
    time.advance(LAUNCHER_DWELL_MS);
    guard.leave();
    guard.enter();
    expect(guard.press(MOUSE)).toBe('wake');
  });

  it('on touch opens after a long press, though the finger leaves before the click', () => {
    const time = clock();
    const guard = createLauncherGuard(time.now);
    // Touch order: enter, down, (hold), up, leave, click.
    guard.enter();
    guard.hold();
    time.advance(LAUNCHER_DWELL_MS);
    expect(guard.release()).toBe(true);
    guard.leave();
    expect(guard.press(MOUSE)).toBe('open');
  });

  it('on touch only wakes on a quick tap, and opens on the second', () => {
    const time = clock();
    const guard = createLauncherGuard(time.now);
    guard.enter();
    guard.hold();
    time.advance(80);
    expect(guard.release()).toBe(false);
    guard.leave();
    expect(guard.press(MOUSE)).toBe('wake');
    time.advance(400);
    guard.enter();
    guard.hold();
    time.advance(80);
    expect(guard.release()).toBe(false);
    guard.leave();
    expect(guard.press(MOUSE)).toBe('open');
  });

  it('counts a long press once', () => {
    const time = clock();
    const guard = createLauncherGuard(time.now);
    guard.hold();
    time.advance(LAUNCHER_DWELL_MS);
    expect(guard.release()).toBe(true);
    // The context menu and the lifted finger both end the same press.
    expect(guard.release()).toBe(false);
    expect(guard.press(MOUSE)).toBe('open');
    guard.hold();
    time.advance(80);
    guard.release();
    expect(guard.press(MOUSE)).toBe('wake');
  });

  it('opens at once for the keyboard, the live agent and automation', () => {
    const guard = createLauncherGuard(clock().now);
    expect(guard.press({ ...MOUSE, keyboard: true })).toBe('open');
    expect(guard.press({ ...MOUSE, trusted: false })).toBe('open');
    expect(guard.press({ ...MOUSE, automated: true })).toBe('open');
  });
});

describe('demo tools address', () => {
  it('turns the tools on, drops demo-clean and keeps the route', () => {
    expect(
      demoToolsUrl(
        'https://demo.invalid/app/?demo-clean&demo-locale=de#/mail',
        false
      )
    ).toBe('https://demo.invalid/app/?demo-locale=de&demo-tools#/mail');
  });

  it('replaces demo-tools=off and asks for the shell under automation', () => {
    expect(
      demoToolsUrl('https://demo.invalid/app/?demo-tools=off#/', true)
    ).toBe('https://demo.invalid/app/?demo-tools&demo-shell#/');
  });
});

describe('Alt+Shift+D', () => {
  const disposers: (() => void)[] = [];

  afterEach(() => {
    for (const dispose of disposers.splice(0)) dispose();
    setActiveScope('global');
    setPressedKeys(new Set<string>());
    localStorage.clear();
    sessionStorage.clear();
  });

  function press(init: KeyboardEventInit) {
    document.dispatchEvent(new KeyboardEvent('keydown', init));
    document.dispatchEvent(new KeyboardEvent('keyup', init));
  }

  function mountHotkeys() {
    createRoot((dispose) => {
      disposers.push(dispose);
      useHotKeyRoot();
    });
  }

  it('is the opt+shift+d hotkey', () => {
    expect(DEMO_LAUNCHER_HOTKEY).toBe('opt+shift+d');
  });

  it('runs the launcher through the app hotkey system, not for plain d', () => {
    mountHotkeys();
    const onPress = vi.fn();
    disposers.push(registerDemoLauncherHotkey(onPress).dispose);

    press({ key: 'd', code: 'KeyD' });
    press({ key: 'D', code: 'KeyD', shiftKey: true });
    expect(onPress).not.toHaveBeenCalled();

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Alt', altKey: true })
    );
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Shift',
        altKey: true,
        shiftKey: true,
      })
    );
    press({ key: 'D', code: 'KeyD', altKey: true, shiftKey: true });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('stays out of the shortcut sheet and the command menu', () => {
    mountHotkeys();
    disposers.push(registerDemoLauncherHotkey(() => {}).dispose);

    const sheet = getShortcutSheet('global');
    const bindings = [...sheet.view, ...sheet.app, ...sheet.replaced].flatMap(
      (entry) => entry.bindings.flat()
    );
    expect(bindings).not.toContain(DEMO_LAUNCHER_HOTKEY);
  });

  it('on the plain demo turns the tools on and reopens with the controls', () => {
    const opened: string[] = [];
    disposers.push(setDemoLauncherNavigator((url) => opened.push(url)));

    openDemoToolsPage();

    expect(localStorage.getItem(DEMO_TOOLS_STORAGE_KEY)).toBe('1');
    expect(sessionStorage.getItem(DEMO_SETTINGS_REOPEN_KEY)).toBe('1');
    expect(opened).toHaveLength(1);
    expect(new URL(opened[0] ?? '').searchParams.has('demo-tools')).toBe(true);
  });

  it('in a UI kit frame never loads the frame itself and passes the key to its page', () => {
    const opened: string[] = [];
    disposers.push(setDemoLauncherNavigator((url) => opened.push(url)));
    const posted: unknown[][] = [];
    const framed = vi.spyOn(window, 'parent', 'get').mockReturnValue({
      postMessage: (...args: unknown[]) => posted.push(args),
    } as unknown as Window);
    history.replaceState(
      null,
      '',
      '/app/?demo-variant-frame=lotse&demo-clean=1'
    );
    try {
      openDemoToolsPage();
    } finally {
      framed.mockRestore();
      history.replaceState(null, '', '/');
    }
    expect(opened).toEqual([]);
    expect(localStorage.getItem(DEMO_TOOLS_STORAGE_KEY)).toBeNull();
    // It is the page's key: sent up as the frame bridge would send it.
    expect(posted).toEqual([
      [{ type: 'macro:demo-variant-key', key: 'demo' }, location.origin],
    ]);
  });
});

describe('isKitFrame', () => {
  it('is a framed document that carries the kit frame parameter', () => {
    expect(isKitFrame('?demo-variant-frame=kulisse&demo-clean=1', true)).toBe(
      true
    );
    expect(isKitFrame('?demo-variant-frame=kulisse', false)).toBe(false);
    expect(isKitFrame('?demo-tools', true)).toBe(false);
    expect(isKitFrame('', true)).toBe(false);
  });
});
