import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applySidebarCollapsed,
  SIDEBAR_COLLAPSED_KEY,
} from '../../url-state/carry';
import { loadPreset } from '../presets';
import { PRESET_REVISIONS } from '../presets/revisions';
import { ORIGINAL_THEME_IDS } from './app-theme';
import { bootBrand, isOutdatedPreset } from './boot';
import { writeBootSnapshot } from './persistence';

const storedTheme = (key: string): unknown =>
  JSON.parse(localStorage.getItem(key) ?? 'null');

const INDEX_HTML = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

/** The boot shell as index.html paints it, in a demo build for a signed-in visitor. */
function paintBootShell(demo = true, signedIn = true): HTMLElement {
  localStorage.setItem('macro:login', String(signedIn));
  const script = Array.from(
    INDEX_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g),
    ([, body]) => body ?? ''
  ).find((body) => body.includes('Paint the boot shell'));
  if (!script) throw new Error('index.html has no boot shell script');
  document.body.innerHTML = '<div id="boot-shell"></div>';
  new Function(script.replace('%VITE_DEMO_MODE%', String(demo)))();
  const shell = document.getElementById('boot-shell');
  if (!shell) throw new Error('the boot shell is gone');
  return shell;
}

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  history.replaceState(null, '', '/');
  document.getElementById('brand-kit-style')?.remove();
  delete document.documentElement.dataset.brandKit;
});

describe('bootBrand', () => {
  it('keeps Original Macro when nobody picked a kit', () => {
    bootBrand();
    expect(document.documentElement.dataset.brandKit).toBeUndefined();
    expect(document.getElementById('brand-kit-style')).toBeNull();
    expect(storedTheme('macro-light-mode-theme')).toBe(
      ORIGINAL_THEME_IDS.light
    );
    expect(storedTheme('macro-dark-mode-theme')).toBe(ORIGINAL_THEME_IDS.dark);
  });

  it('applies the kit picked in the Branding Studio', async () => {
    const kit = await loadPreset('kira-editorial');
    if (!kit) throw new Error('The bundled preset Kira A is missing.');
    writeBootSnapshot({ kind: 'kit', kit });
    bootBrand();
    expect(document.documentElement.dataset.brandKit).toBe('kira-editorial');
    expect(document.getElementById('brand-kit-style')).not.toBeNull();
  });

  it("gives Macro's default way to the kit unless the address names it", async () => {
    const kit = await loadPreset('kira-editorial');
    if (!kit) throw new Error('The bundled preset Kira A is missing.');
    writeBootSnapshot({ kind: 'kit', kit });
    localStorage.setItem(
      'macro-dark-mode-theme',
      JSON.stringify(ORIGINAL_THEME_IDS.dark)
    );
    bootBrand();
    expect(storedTheme('macro-dark-mode-theme')).toBe(
      'brand:kira-editorial:dark'
    );

    localStorage.setItem(
      'macro-dark-mode-theme',
      JSON.stringify(ORIGINAL_THEME_IDS.dark)
    );
    history.replaceState(null, '', '/?demo-dark-theme=macro-dark');
    bootBrand();
    expect(storedTheme('macro-dark-mode-theme')).toBe(ORIGINAL_THEME_IDS.dark);
  });

  it("shows no Macro mark before a link's brand draws its own", async () => {
    const mark = () => paintBootShell(true, false).querySelector('.bs-mark');
    expect(mark()?.innerHTML).toContain('<path');

    history.replaceState(null, '', '/?demo-brand=kira');
    expect(mark()?.innerHTML).toBe('');

    const kit = await loadPreset('kira');
    if (!kit) throw new Error('The bundled preset Kira is missing.');
    writeBootSnapshot({ kind: 'kit', kit });
    bootBrand();
    expect(document.querySelector('.bs-mark')?.innerHTML).toContain('<path');
  });

  it('does not paint a snapshot of an older revision of a preset', async () => {
    const kit = await loadPreset('kira');
    if (!kit)
      throw new Error('The bundled preset Kira Secure Suite is missing.');
    // As a visitor picked it before the kit changed: old name and colours.
    writeBootSnapshot({
      kind: 'kit',
      kit: {
        ...kit,
        appName: 'KIRA CoWork',
        updatedAt: '2026-12-06T00:00:00.000Z',
      },
    });
    expect(isOutdatedPreset({ id: 'kira', updatedAt: kit.updatedAt })).toBe(
      false
    );
    bootBrand();
    expect(document.documentElement.dataset.brandKit).toBeUndefined();
    expect(storedTheme('macro-dark-mode-theme')).toBe(ORIGINAL_THEME_IDS.dark);
  });

  it('keeps an edited preset and custom kits', () => {
    const revision = Date.parse(PRESET_REVISIONS.kira ?? '');
    const edited = {
      id: 'kira',
      updatedAt: new Date(revision + 60_000).toISOString(),
    };
    expect(isOutdatedPreset(edited)).toBe(false);
    expect(isOutdatedPreset({ id: 'kit-7f3a', updatedAt: '2020-01-01' })).toBe(
      false
    );
  });
});

describe('the boot shell of a demo build', () => {
  it('holds the width of the wide sidebar, and the rail once it is folded', () => {
    const shell = paintBootShell();
    expect(shell.querySelector('.bs-rail')).not.toBeNull();
    expect(shell.dataset.sidebar).toBe('wide');
    applySidebarCollapsed(true);
    expect(localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('true');
    expect(paintBootShell().dataset.sidebar).toBe('folded');
  });

  it('keeps the rail where the app draws no wide sidebar at the side', () => {
    history.replaceState(null, '', '/#/book/anna/intro');
    expect(paintBootShell().dataset.sidebar).toBeUndefined();
    history.replaceState(null, '', '/#/home');
    localStorage.setItem('macro:dock', JSON.stringify({ position: 'top' }));
    expect(paintBootShell().dataset.sidebar).toBeUndefined();
  });

  it('stays as it is in a build without the demo', () => {
    expect(paintBootShell(false).dataset.sidebar).toBeUndefined();
  });

  it('follows a link that folds the sidebar, or a reset that widens it', () => {
    const shell = paintBootShell();
    applySidebarCollapsed(true);
    bootBrand();
    expect(shell.dataset.sidebar).toBe('folded');
    localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    bootBrand();
    expect(shell.dataset.sidebar).toBe('wide');
  });
});
