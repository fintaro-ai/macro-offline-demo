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

  it('on the plain demo turns the tools on and reopens with the controls', () => {
    const opened: string[] = [];
    disposers.push(setDemoLauncherNavigator((url) => opened.push(url)));

    openDemoToolsPage();

    expect(localStorage.getItem(DEMO_TOOLS_STORAGE_KEY)).toBe('1');
    expect(sessionStorage.getItem(DEMO_SETTINGS_REOPEN_KEY)).toBe('1');
    expect(opened).toHaveLength(1);
    expect(new URL(opened[0] ?? '').searchParams.has('demo-tools')).toBe(true);
  });
});
