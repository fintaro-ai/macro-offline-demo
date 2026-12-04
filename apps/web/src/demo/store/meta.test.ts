import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialDemoLocale, readDemoMeta } from './meta';

function browserPrefers(languages: string[]): void {
  vi.stubGlobal('navigator', {
    ...navigator,
    language: languages[0],
    languages,
  });
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('a first visit', () => {
  it('opens the German world for a German browser', () => {
    browserPrefers(['de-AT', 'en']);
    expect(initialDemoLocale()).toBe('de');
    expect(readDemoMeta().locale).toBe('de');
  });

  it('opens the English world for any other browser, as macro main', () => {
    browserPrefers(['en-US']);
    expect(readDemoMeta().locale).toBe('en');
    browserPrefers(['fr-FR', 'de-DE']);
    expect(initialDemoLocale()).toBe('en');
  });

  it('keeps a world chosen earlier', () => {
    browserPrefers(['en-US']);
    localStorage.setItem('macro-demo:meta', JSON.stringify({ locale: 'de' }));
    expect(readDemoMeta().locale).toBe('de');
  });
});
