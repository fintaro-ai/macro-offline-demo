import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
  demoMode: false,
  demoActive: false,
  desktop: false,
  os: 'linux',
}));

vi.mock('@app/demo/mode', () => ({
  get DEMO_MODE() {
    return env.demoMode;
  },
}));
vi.mock('@app/demo/desktop-tabs/active', () => ({
  demoDesktopTabsActive: () => env.demoActive,
}));
vi.mock('@core/util/platform', () => ({
  isPlatform: () => env.desktop,
  hasOverlayTitleBar: () => env.desktop && env.os === 'macos',
}));
vi.mock('@tauri-apps/plugin-os', () => ({ type: () => env.os }));

const { desktopTabsSupported, hasDesktopTitleBar, titleBarHasWindowControls } =
  await import('../desktop-tabs-support');

beforeEach(() => {
  env.demoMode = false;
  env.demoActive = false;
  env.desktop = false;
  env.os = 'linux';
});

describe('desktopTabsSupported', () => {
  it('is the macOS desktop app', () => {
    env.desktop = true;
    env.os = 'macos';
    expect(desktopTabsSupported()).toBe(true);
  });

  it('is not another desktop platform', () => {
    env.desktop = true;
    env.os = 'windows';
    expect(desktopTabsSupported()).toBe(false);
  });

  it('is not a browser', () => {
    expect(desktopTabsSupported()).toBe(false);
  });

  it('is a demo browser that asked for the mode', () => {
    env.demoMode = true;
    env.demoActive = true;
    expect(desktopTabsSupported()).toBe(true);
  });

  it('is not a demo browser that did not ask for it', () => {
    env.demoMode = true;
    expect(desktopTabsSupported()).toBe(false);
  });

  it('never asks the demo outside a demo build, whatever it says', () => {
    env.demoActive = true;
    expect(desktopTabsSupported()).toBe(false);
  });
});

describe('hasDesktopTitleBar', () => {
  it('is the macOS app, which draws it over the page', () => {
    env.desktop = true;
    env.os = 'macos';
    expect(hasDesktopTitleBar()).toBe(true);
  });

  it('is a demo browser that asked for desktop tabs', () => {
    env.demoMode = true;
    env.demoActive = true;
    expect(hasDesktopTitleBar()).toBe(true);
  });

  it('is not a plain browser, in a demo build or not', () => {
    expect(hasDesktopTitleBar()).toBe(false);
    env.demoMode = true;
    expect(hasDesktopTitleBar()).toBe(false);
  });

  it('is not a browser outside a demo build, whatever the demo says', () => {
    env.demoActive = true;
    expect(hasDesktopTitleBar()).toBe(false);
  });
});

describe('titleBarHasWindowControls', () => {
  it('is the macOS app only, so a demo browser starts its bar at the edge', () => {
    env.desktop = true;
    env.os = 'macos';
    expect(titleBarHasWindowControls()).toBe(true);

    env.desktop = false;
    env.demoMode = true;
    env.demoActive = true;
    expect(titleBarHasWindowControls()).toBe(false);
  });
});
