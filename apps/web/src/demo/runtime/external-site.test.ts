import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** `network.ts` keeps the page's own `window.open`: stub it before loading. */
async function load(options: { activation?: boolean } = {}) {
  const nativeOpen = vi.fn(() => null);
  vi.stubGlobal('open', nativeOpen);
  if (options.activation !== undefined) {
    vi.stubGlobal('navigator', {
      ...navigator,
      userActivation: { isActive: options.activation },
    });
  }
  const { installDemoNetwork, openExternalSite } = await import('./network');
  installDemoNetwork();
  return { nativeOpen, openExternalSite };
}

describe('openExternalSite', () => {
  it('opens a web page in a new tab without opener or referrer', async () => {
    const { nativeOpen, openExternalSite } = await load({ activation: true });
    expect(openExternalSite('https://macro.com/')).toBe(true);
    expect(nativeOpen).toHaveBeenCalledExactlyOnceWith(
      'https://macro.com/',
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('opens nothing without a click or key press', async () => {
    const { nativeOpen, openExternalSite } = await load({ activation: false });
    expect(openExternalSite('https://macro.com/')).toBe(false);
    expect(nativeOpen).not.toHaveBeenCalled();
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,hello',
    'file:///etc/passwd',
    'blob:https://macro.com/x',
    'ftp://macro.com/',
    'https://demo.invalid/dss/documents',
    `${location.origin}/app/`,
    'not a url',
  ])('never opens %s', async (href) => {
    const { nativeOpen, openExternalSite } = await load({ activation: true });
    expect(openExternalSite(href)).toBe(false);
    expect(nativeOpen).not.toHaveBeenCalled();
  });

  it('leaves window.open itself blocked for pages of the web', async () => {
    const { nativeOpen } = await load({ activation: true });
    expect(window.open('https://macro.com/', '_blank')).toBeNull();
    expect(nativeOpen).not.toHaveBeenCalled();
  });
});
