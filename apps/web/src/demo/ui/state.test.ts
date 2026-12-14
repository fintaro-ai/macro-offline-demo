import { afterEach, describe, expect, it, vi } from 'vitest';
import { OVERVIEW_VIEW_KEY, writeViewPrefs } from '../gallery/view-state';
import {
  clearShellState,
  DEMO_SHELL_STORAGE_KEY,
  openedWithStartChoice,
  writeShellState,
} from './state';

function openedWith(url: string) {
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
    { name: url } as PerformanceEntry,
  ]);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('openedWithStartChoice', () => {
  it('is false for the plain demo URL', () => {
    openedWith('https://example.test/demo/#/mail');
    expect(openedWithStartChoice()).toBe(false);
  });

  it('keeps the start dialog closed for a link that carries only a logo variant', () => {
    openedWith('https://example.test/demo/?demo-logo=classic');
    expect(openedWithStartChoice()).toBe(true);
  });

  it('keeps the start dialog closed for a link that carries only a focus mode', () => {
    openedWith('https://example.test/demo/?demo-focus=stage');
    expect(openedWithStartChoice()).toBe(true);
  });

  it('greets a visitor who opens the demo tools without a start choice', () => {
    openedWith('https://example.test/demo/?demo-tools&demo-shell');
    expect(openedWithStartChoice()).toBe(false);
  });

  it('keeps the start dialog closed for a link that chose the language or colour mode', () => {
    openedWith('https://example.test/demo/?demo-tools&demo-locale=en');
    expect(openedWithStartChoice()).toBe(true);
    openedWith('https://example.test/demo/?demo-tools&demo-theme=dark');
    expect(openedWithStartChoice()).toBe(true);
  });

  it('keeps the start dialog off the Netzplan a link opens', () => {
    openedWith('https://example.test/demo/?demo-tools&demo-map=1');
    expect(openedWithStartChoice()).toBe(true);
  });
});

describe('clearShellState', () => {
  it('forgets the card views’ size and folds with the start choice', () => {
    writeShellState({ started: true });
    writeViewPrefs(OVERVIEW_VIEW_KEY, { size: 'large', collapsed: ['files'] });
    clearShellState();
    expect(localStorage.getItem(DEMO_SHELL_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(OVERVIEW_VIEW_KEY)).toBeNull();
  });
});
