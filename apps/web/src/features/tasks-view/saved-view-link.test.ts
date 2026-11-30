// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { savedViewLink } from './saved-view-link';

const VIEW_ID = '60617ec4-4c58-4e8b-90c6-445aa3172713';
const original = window.location;

function stubLocationOrigin(origin: string) {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { origin, hostname: new URL(origin).hostname, href: `${origin}/` },
  });
}

afterEach(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: original,
  });
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('savedViewLink', () => {
  it.each([
    'tauri://localhost',
    'http://tauri.localhost',
    'https://tauri.localhost',
  ])(
    'points at the web origin, not the app origin %s, in the native app',
    (origin) => {
      vi.stubGlobal('__TAURI_INTERNALS__', {});
      vi.stubEnv('VITE_APP_ORIGIN', 'https://macro.example.test');
      stubLocationOrigin(origin);

      const url = new URL(savedViewLink(VIEW_ID) ?? '');

      expect(url.origin).toBe('https://macro.example.test');
      expect(url.pathname).toBe('/app/component/tasks');
      expect(url.search).toContain(VIEW_ID);
    }
  );

  it('points at the page origin on the web', () => {
    vi.stubEnv('VITE_APP_ORIGIN', 'https://macro.example.test');
    stubLocationOrigin('https://macro.example.org');

    const url = new URL(savedViewLink(VIEW_ID) ?? '');

    expect(url.origin).toBe('https://macro.example.org');
    expect(url.pathname).toBe('/app/component/tasks');
    expect(url.search).toContain(VIEW_ID);
  });
});
