import { afterEach, describe, expect, it, vi } from 'vitest';
import { openedWithStartChoice } from './state';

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
});
