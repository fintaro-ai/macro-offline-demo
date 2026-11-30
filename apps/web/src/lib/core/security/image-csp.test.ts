import { afterEach, describe, expect, it } from 'vitest';
import {
  buildContentSecurityPolicy,
  buildFontSrcPolicy,
  buildImageSrcPolicy,
  buildStyleSrcPolicy,
  type ImageCspOptions,
  installImageCsp,
  isImageOriginAllowed,
} from './image-csp';

const base: ImageCspOptions = {
  appOrigin: 'https://app.example.test',
  remoteHosts: [],
  tauri: false,
};

const sources = (options: Partial<ImageCspOptions>) =>
  buildImageSrcPolicy({ ...base, ...options })
    .replace(/^img-src /, '')
    .split(' ');

describe('buildImageSrcPolicy', () => {
  it('only emits an img-src directive', () => {
    const policy = buildImageSrcPolicy(base);
    expect(policy.startsWith('img-src ')).toBe(true);
    expect(policy).not.toContain(';');
  });

  it('allows the own origin, data and blob images, and the fixed GIF host', () => {
    expect(sources({})).toEqual([
      "'self'",
      'data:',
      'blob:',
      'https://static.klipy.com',
    ]);
  });

  it('turns hosts on the app origin into self', () => {
    expect(
      sources({ remoteHosts: ['https://app.example.test/image-proxy'] })
    ).toEqual(sources({}));
  });

  it('adds the origin of each remote host, without its path', () => {
    const list = sources({
      remoteHosts: [
        'https://gateway.example.test/image-proxy',
        'https://static.example.test',
      ],
    });
    expect(list).toContain('https://gateway.example.test');
    expect(list).toContain('https://static.example.test');
    expect(list.join(' ')).not.toContain('image-proxy');
  });

  it('deduplicates origins', () => {
    const list = sources({
      remoteHosts: [
        'https://gateway.example.test/image-proxy',
        'https://gateway.example.test/unfurl',
      ],
    });
    expect(
      list.filter((s) => s === 'https://gateway.example.test')
    ).toHaveLength(1);
  });

  it('ignores websocket and invalid hosts', () => {
    const list = sources({
      remoteHosts: ['wss://ws.example.test/x', 'not a url'],
    });
    expect(list).toEqual(sources({}));
  });

  it('adds the asset protocol only in Tauri', () => {
    expect(sources({})).not.toContain('asset:');
    const list = sources({ tauri: true });
    expect(list).toContain('asset:');
    expect(list).toContain('http://asset.localhost');
  });

  it('never allows a wildcard or a whole scheme', () => {
    const list = sources({
      tauri: true,
      remoteHosts: ['https://gateway.example.test/x'],
    });
    for (const source of list) {
      expect(source).not.toContain('*');
      expect(['https:', 'http:']).not.toContain(source);
    }
  });
});

describe('buildFontSrcPolicy', () => {
  it('allows own and data fonts and the Google font files, not blob', () => {
    const policy = buildFontSrcPolicy(base);
    expect(policy).toBe("font-src 'self' data: https://fonts.gstatic.com");
    expect(policy).not.toContain('blob:');
  });

  it('is the same in Tauri, where bundled files are the own origin', () => {
    expect(buildFontSrcPolicy({ ...base, tauri: true })).toBe(
      buildFontSrcPolicy(base)
    );
  });

  it('does not depend on the service hosts', () => {
    expect(
      buildFontSrcPolicy({
        ...base,
        remoteHosts: ['https://gateway.example.test/image-proxy'],
      })
    ).toBe(buildFontSrcPolicy(base));
  });
});

describe('buildStyleSrcPolicy', () => {
  it('allows own and inline styles only', () => {
    expect(buildStyleSrcPolicy(base)).toBe("style-src 'self' 'unsafe-inline'");
    expect(buildStyleSrcPolicy({ ...base, tauri: true })).toBe(
      "style-src 'self' 'unsafe-inline'"
    );
  });

  it('does not allow the Google stylesheet host', () => {
    // The app only fetches those stylesheets as text (font-source.ts).
    expect(buildStyleSrcPolicy(base)).not.toContain('googleapis');
  });
});

describe('buildContentSecurityPolicy', () => {
  const directives = (options: Partial<ImageCspOptions> = {}) =>
    buildContentSecurityPolicy({ ...base, ...options }).split('; ');

  it('joins img-src, font-src and style-src with "; "', () => {
    expect(directives()).toEqual([
      buildImageSrcPolicy(base),
      buildFontSrcPolicy(base),
      buildStyleSrcPolicy(base),
    ]);
  });

  it('sets no other directive: connect-src and media-src stay open', () => {
    const names = directives({ tauri: true }).map((d) => d.split(' ')[0]);
    expect(names).toEqual(['img-src', 'font-src', 'style-src']);
  });

  it('never allows a wildcard or a whole scheme', () => {
    for (const directive of directives({ tauri: true })) {
      for (const source of directive.split(' ').slice(1)) {
        expect(source).not.toContain('*');
        expect(['https:', 'http:', 'wss:', 'ws:']).not.toContain(source);
      }
    }
  });
});

describe('isImageOriginAllowed', () => {
  const options = {
    ...base,
    remoteHosts: ['https://gateway.example.test/image-proxy'],
  };

  it('allows the app, proxy and GIF origins and local schemes', () => {
    expect(
      isImageOriginAllowed('https://app.example.test/a.png', options)
    ).toBe(true);
    expect(
      isImageOriginAllowed(
        'https://gateway.example.test/image-proxy/proxy?url=x',
        options
      )
    ).toBe(true);
    expect(
      isImageOriginAllowed('https://static.klipy.com/a.gif', options)
    ).toBe(true);
    expect(isImageOriginAllowed('data:image/png;base64,AAAA', options)).toBe(
      true
    );
    expect(
      isImageOriginAllowed('blob:https://app.example.test/1', options)
    ).toBe(true);
  });

  it('rejects other origins', () => {
    expect(
      isImageOriginAllowed('https://evil.example.test/a.png', options)
    ).toBe(false);
    expect(isImageOriginAllowed('http://app.example.test/a.png', options)).toBe(
      false
    );
  });
});

describe('isImageOriginAllowed with relative and unparsable URLs', () => {
  const options = {
    ...base,
    remoteHosts: ['https://gateway.example.test/image-proxy'],
  };

  it('allows a relative path, which is on the app origin', () => {
    expect(isImageOriginAllowed('/branding/logo192.png', options)).toBe(true);
    expect(isImageOriginAllowed('logo192.png', options)).toBe(true);
    expect(isImageOriginAllowed('./a/../logo192.png', options)).toBe(true);
  });

  it('does not allow a URL that cannot be parsed', () => {
    expect(isImageOriginAllowed('http://', options)).toBe(false);
    expect(isImageOriginAllowed('https://[bad', options)).toBe(false);
  });
});

describe('installImageCsp', () => {
  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('adds one CSP meta tag, once', () => {
    installImageCsp();
    installImageCsp();
    const tags = document.head.querySelectorAll(
      'meta[http-equiv="Content-Security-Policy"]'
    );
    expect(tags).toHaveLength(1);
    expect(tags[0]?.getAttribute('content')).toMatch(
      /^img-src 'self' data: blob:/
    );
    expect(tags[0]?.getAttribute('content')).toContain(
      "; font-src 'self' data: https://fonts.gstatic.com; style-src 'self' 'unsafe-inline'"
    );
  });
});
