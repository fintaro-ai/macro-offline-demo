/**
 * `?workspace-shell[=<name>|off]` and the demo controls' way of storing the
 * same choice: one key, one set of name rules.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dropWorkspaceShellParam,
  normalizeWorkspaceShellName,
  WORKSPACE_SHELL_STORAGE_KEY,
  writeWorkspaceShellChoice,
} from './request';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  history.replaceState(null, '', '/');
  vi.unstubAllEnvs();
});

describe('normalizeWorkspaceShellName', () => {
  it('trims and cuts to 32 characters', () => {
    expect(normalizeWorkspaceShellName('  Fintaro ')).toBe('Fintaro');
    expect(normalizeWorkspaceShellName('x'.repeat(40))).toBe('x'.repeat(32));
  });

  it('gives no name for the words that mean on or off', () => {
    for (const word of ['', '  ', 'true', '1', 'off', '0', 'false']) {
      expect(normalizeWorkspaceShellName(word)).toBeUndefined();
    }
    expect(normalizeWorkspaceShellName(undefined)).toBeUndefined();
  });
});

describe('writeWorkspaceShellChoice', () => {
  it('stores the name, or 1 without one', () => {
    writeWorkspaceShellChoice(true, ' Fintaro ');
    expect(localStorage.getItem(WORKSPACE_SHELL_STORAGE_KEY)).toBe('Fintaro');
    writeWorkspaceShellChoice(true);
    expect(localStorage.getItem(WORKSPACE_SHELL_STORAGE_KEY)).toBe('1');
  });

  it('removes only its own key when off', () => {
    localStorage.setItem('macro-demo:desktop-tabs', '1');
    writeWorkspaceShellChoice(true, 'Fintaro');
    writeWorkspaceShellChoice(false, 'Fintaro');
    expect(localStorage.getItem(WORKSPACE_SHELL_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem('macro-demo:desktop-tabs')).toBe('1');
  });
});

describe('dropWorkspaceShellParam', () => {
  it('removes the parameter and keeps the rest of the address', () => {
    history.replaceState(null, '', '/app/?workspace-shell=Fintaro&x=1#/mail');
    dropWorkspaceShellParam();
    expect(location.search).toBe('?x=1');
    expect(location.hash).toBe('#/mail');
  });

  it('leaves an address without it alone', () => {
    history.replaceState(null, '', '/app/?x=1');
    dropWorkspaceShellParam();
    expect(location.search).toBe('?x=1');
  });
});

describe('the page’s choice', () => {
  async function load(url: string, stored?: string) {
    localStorage.clear();
    if (stored !== undefined)
      localStorage.setItem(WORKSPACE_SHELL_STORAGE_KEY, stored);
    history.replaceState(null, '', url);
    // The URL and storage are read only in demo builds.
    vi.stubEnv('VITE_DEMO_MODE', 'true');
    vi.resetModules();
    return import('./request');
  }

  it('reads the link: on, named, or off again', async () => {
    const named = await load('/?workspace-shell=Fintaro');
    expect(named.workspaceShellRequested()).toBe(true);
    expect(named.workspaceShellName()).toBe('Fintaro');
    const bare = await load('/?workspace-shell');
    expect(bare.workspaceShellRequested()).toBe(true);
    expect(bare.workspaceShellName()).toBeUndefined();
    const off = await load('/?workspace-shell=off', '1');
    expect(off.workspaceShellRequested()).toBe(false);
    expect(localStorage.getItem(WORKSPACE_SHELL_STORAGE_KEY)).toBeNull();
  });

  it.each([
    '/?demo-reset',
    '/?demo-brand=macro',
    '/?demo-brand=Original',
    '/?demo-brand=macro-original&demo-tools',
  ])('forgets the stored choice for %s, a plain-app link', async (url) => {
    const plain = await load(url, 'Kira');
    expect(plain.workspaceShellRequested()).toBe(false);
    expect(localStorage.getItem(WORKSPACE_SHELL_STORAGE_KEY)).toBeNull();
  });

  it.each([
    '/?workspace-shell=Kira&demo-reset',
    '/?s=jx&workspace-shell&demo-tools&demo-brand=macro',
  ])('lets a key typed after the theme win, as in %s', async (url) => {
    const plain = await load(url, 'Kira');
    expect(plain.workspaceShellRequested()).toBe(false);
    expect(localStorage.getItem(WORKSPACE_SHELL_STORAGE_KEY)).toBeNull();
    expect(new URLSearchParams(location.search).has('workspace-shell')).toBe(
      false
    );
  });

  it('keeps the choice beside another brand, and when the link names it', async () => {
    const branded = await load('/?demo-brand=kira', 'Kira');
    expect(branded.workspaceShellRequested()).toBe(true);
    const named = await load('/?demo-brand=macro&workspace-shell=Kira');
    expect(named.workspaceShellName()).toBe('Kira');
    const reset = await load('/?demo-reset&workspace-shell', 'Kira');
    expect(reset.workspaceShellRequested()).toBe(true);
  });

  it('reads the stored choice without a link, and lets the link win', async () => {
    const stored = await load('/', 'Kira');
    expect(stored.workspaceShellRequested()).toBe(true);
    expect(stored.workspaceShellName()).toBe('Kira');
    const overridden = await load('/?workspace-shell=Fintaro', 'Kira');
    expect(overridden.workspaceShellName()).toBe('Fintaro');
  });
});
