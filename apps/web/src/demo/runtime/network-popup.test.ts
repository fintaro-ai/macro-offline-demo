import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/**
 * A tab the app opened empty during a click (the Forms builder's Preview)
 * and sent to an app path later: the demo routes only through the hash, so
 * the tab lands on this page's hash route, not on `/app/form/…` (Home on
 * the dev server, the host's 404 on a static site).
 */
it.each(['/', '/macro-offline-demo/'])(
  'sends an empty tab to an app path on the page hash route (%s)',
  async (folder) => {
    window.history.replaceState(null, '', folder);
    const page = `${location.origin}${folder}`;
    const assign = vi.fn();
    const child = {
      closed: false,
      close: vi.fn(),
      opener: {},
      document: { title: '', body: { textContent: '' } },
      location: { href: 'about:blank', assign, replace: vi.fn() },
    };
    const nativeOpen = vi.fn(() => child as unknown as Window);
    vi.stubGlobal('open', nativeOpen);
    const { installDemoNetwork } = await import('./network');
    installDemoNetwork();

    const tab = window.open('about:blank', '_blank');
    expect(nativeOpen).toHaveBeenCalledWith('about:blank', '_blank', undefined);
    expect(tab).not.toBeNull();
    tab!.opener = null;
    tab!.location.replace(
      `${location.origin}/app/form/form-1/respond?preview=true`
    );

    expect(assign).toHaveBeenCalledWith(
      `${page}#/form/form-1/respond?preview=true`
    );
    expect(child.close).not.toHaveBeenCalled();
  }
);
