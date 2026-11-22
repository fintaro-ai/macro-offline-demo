// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { convertDocumentMentionsToLinks } from './convertDocumentMentionsToLinks';

function convert(html: string) {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const mentions = convertDocumentMentionsToLinks(body);
  return { mentions, link: body.querySelector('a') };
}

const MENTION =
  '<span data-document-mention="true" data-document-id="doc-1" data-document-name="Plan" data-block-name="md"%s>Plan</span>';

describe('convertDocumentMentionsToLinks', () => {
  it('links the mention and preserves an explicit collapsed flag either way', () => {
    const expanded = convert(MENTION.replace('%s', ' data-collapsed="false"'));
    expect(expanded.mentions[0]?.collapsed).toBe(false);
    expect(expanded.link?.getAttribute('data-collapsed')).toBe('false');

    const collapsed = convert(MENTION.replace('%s', ' data-collapsed="true"'));
    expect(collapsed.mentions[0]?.collapsed).toBe(true);
    expect(collapsed.link?.getAttribute('data-collapsed')).toBe('true');
  });

  it('leaves the flag off when the mention never carried one', () => {
    const { mentions, link } = convert(MENTION.replace('%s', ''));
    expect(mentions[0]?.collapsed).toBeUndefined();
    expect(link?.hasAttribute('data-collapsed')).toBe(false);
    expect(link?.getAttribute('href')).toBe(
      `${window.location.origin}/app/md/doc-1`
    );
  });

  it('links a mention without a saved name under a neutral label', () => {
    const { mentions, link } = convert(
      '<span data-document-mention="true" data-document-id="doc-1" data-block-name="md"></span>'
    );
    expect(link?.textContent).toBe('Linked item');
    expect(link?.getAttribute('href')).toBe(
      `${window.location.origin}/app/md/doc-1`
    );
    // Importing the link again must not save the label as the item's name.
    expect(link?.getAttribute('data-document-name')).toBe('');
    expect(mentions[0]?.documentId).toBe('doc-1');
  });
});

// The native shells serve the app from their own origin, which no recipient can
// open: `tauri://localhost` on macOS, iOS and Linux, `http(s)://tauri.localhost`
// on Windows and Android.
const NATIVE_ORIGINS = [
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
];

function stubLocationOrigin(origin: string) {
  const original = window.location;
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { origin, hostname: new URL(origin).hostname, href: `${origin}/` },
  });
  return () =>
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: original,
    });
}

describe('convertDocumentMentionsToLinks origin', () => {
  let restoreLocation: (() => void) | undefined;
  afterEach(() => {
    restoreLocation?.();
    restoreLocation = undefined;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(NATIVE_ORIGINS)(
    'links to the web origin, not the app origin %s, in the native app',
    (origin) => {
      vi.stubGlobal('__TAURI_INTERNALS__', {});
      vi.stubEnv('VITE_APP_ORIGIN', 'https://macro.example.test');
      restoreLocation = stubLocationOrigin(origin);

      const { mentions, link } = convert(MENTION.replace('%s', ''));

      expect(link?.getAttribute('href')).toBe(
        'https://macro.example.test/app/md/doc-1'
      );
      // The data attributes that rebuild the mention on import stay.
      expect(link?.getAttribute('data-document-id')).toBe('doc-1');
      expect(mentions).toHaveLength(1);
    }
  );

  it('keeps the page origin on the web, where it is the web origin', () => {
    vi.stubEnv('VITE_APP_ORIGIN', 'https://macro.example.test');
    restoreLocation = stubLocationOrigin('https://macro.example.org');

    const { link } = convert(MENTION.replace('%s', ''));

    expect(link?.getAttribute('href')).toBe(
      'https://macro.example.org/app/md/doc-1'
    );
  });
});
