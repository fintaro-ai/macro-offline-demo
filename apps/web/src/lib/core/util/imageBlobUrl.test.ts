/**
 * @vitest-environment jsdom
 */
import { err, ok } from 'neverthrow';
import { createRoot, createSignal } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const fetchBinary = vi.hoisted(() => vi.fn());
vi.mock('@service-storage/util/fetchBinary', () => ({ fetchBinary }));

import { createImageBlobUrl } from './imageBlobUrl';

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
let blobTypes: string[];
let revoked: string[];

beforeEach(() => {
  blobTypes = [];
  revoked = [];
  let next = 0;
  URL.createObjectURL = (blob) => {
    blobTypes.push((blob as Blob).type);
    return `blob:test/${++next}`;
  };
  URL.revokeObjectURL = (url) => {
    revoked.push(url);
  };
  fetchBinary.mockResolvedValue(ok(new Blob(['x'], { type: 'image/png' })));
});

afterEach(() => {
  fetchBinary.mockReset();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

it('fetches the URL and gives a blob URL, never the fetched URL itself', async () => {
  await createRoot(async (dispose) => {
    const url = createImageBlobUrl(() => 'https://storage.test/a.png?sig=1');
    expect(url()).toBeUndefined();
    await vi.waitFor(() => expect(url()).toBe('blob:test/1'));
    expect(fetchBinary).toHaveBeenCalledWith(
      'https://storage.test/a.png?sig=1',
      'blob',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    dispose();
  });
});

it('fetches nothing without a URL', () => {
  createRoot((dispose) => {
    const url = createImageBlobUrl(() => undefined);
    expect(url()).toBeUndefined();
    expect(fetchBinary).not.toHaveBeenCalled();
    dispose();
  });
});

it('forces the MIME type of a raster image when asked to', async () => {
  fetchBinary.mockResolvedValue(
    ok(new Blob(['x'], { type: 'application/octet-stream' }))
  );
  await createRoot(async (dispose) => {
    const url = createImageBlobUrl(() => 'https://storage.test/a.png', {
      mimeType: 'image/png',
    });
    await vi.waitFor(() => expect(url()).toBe('blob:test/1'));
    expect(blobTypes).toEqual(['image/png']);
    dispose();
  });
});

it.each([
  ['image/svg+xml', undefined],
  ['IMAGE/SVG+XML; charset=utf-8', undefined],
  ['text/html', 'image/svg+xml'],
  ['', 'image/svg+xml'],
])(
  'shows an SVG (served as %j, forced %j) as a data URL, never a blob',
  async (served, mimeType) => {
    fetchBinary.mockResolvedValue(ok(new Blob(['<svg/>'], { type: served })));
    await createRoot(async (dispose) => {
      const onError = vi.fn();
      const url = createImageBlobUrl(() => 'https://s.test/x.svg', {
        mimeType: mimeType ?? undefined,
        onError,
      });
      await vi.waitFor(() => expect(url()).toBeDefined());
      expect(url()).toMatch(/^data:image\/svg\+xml;base64,/);
      expect(blobTypes).toEqual([]);
      expect(onError).not.toHaveBeenCalled();
      dispose();
      expect(revoked).toEqual([]);
    });
  }
);

it.each([
  ['text/html', undefined],
  ['text/html; charset=utf-8', undefined],
  ['application/octet-stream', undefined],
  ['', undefined],
  ['image/png', 'text/html'],
  ['image/png', 'application/octet-stream'],
])(
  'refuses a response served as %j (forced %j): no URL, reported as an error',
  async (served, mimeType) => {
    fetchBinary.mockResolvedValue(ok(new Blob(['<b/>'], { type: served })));
    await createRoot(async (dispose) => {
      const onError = vi.fn();
      const url = createImageBlobUrl(() => 'https://s.test/x', {
        mimeType,
        onError,
      });
      await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
      expect(url()).toBeUndefined();
      expect(blobTypes).toEqual([]);
      dispose();
    });
  }
);

it.each([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'Image/PNG; charset=binary',
])('makes a blob URL of a raster response served as %j', async (type) => {
  fetchBinary.mockResolvedValue(ok(new Blob(['x'], { type })));
  await createRoot(async (dispose) => {
    const url = createImageBlobUrl(() => 'https://s.test/x');
    await vi.waitFor(() => expect(url()).toBe('blob:test/1'));
    dispose();
  });
});

it('revokes the blob URL when the source changes and when disposed', async () => {
  await createRoot(async (dispose) => {
    const [src, setSrc] = createSignal<string | undefined>('https://s.test/1');
    const url = createImageBlobUrl(src);
    await vi.waitFor(() => expect(url()).toBe('blob:test/1'));

    setSrc('https://s.test/2');
    await vi.waitFor(() => expect(url()).toBe('blob:test/2'));
    expect(revoked).toEqual(['blob:test/1']);

    dispose();
    expect(revoked).toEqual(['blob:test/1', 'blob:test/2']);
  });
});

it('reports a failed fetch and gives no URL', async () => {
  fetchBinary.mockResolvedValue(
    err([{ code: 'NOT_FOUND', message: 'Resource not found' }])
  );
  await createRoot(async (dispose) => {
    const onError = vi.fn();
    const url = createImageBlobUrl(() => 'https://s.test/x', { onError });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(url()).toBeUndefined();
    dispose();
  });
});

it('drops a response that arrives after the source changed', async () => {
  await createRoot(async (dispose) => {
    const [src, setSrc] = createSignal<string | undefined>('https://s.test/1');
    const url = createImageBlobUrl(src);
    await vi.waitFor(() => expect(url()).toBe('blob:test/1'));

    let resolveSecond: (value: unknown) => void = () => {};
    fetchBinary.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSecond = resolve;
      })
    );
    setSrc('https://s.test/2');
    await vi.waitFor(() => expect(fetchBinary).toHaveBeenCalledTimes(2));
    setSrc(undefined);
    expect(url()).toBeUndefined();

    resolveSecond(ok(new Blob(['late'], { type: 'image/png' })));
    await Promise.resolve();
    expect(url()).toBeUndefined();
    expect(blobTypes).toHaveLength(1);
    dispose();
  });
});

const bytes = (...values: number[]): Uint8Array<ArrayBuffer> =>
  new Uint8Array(values);
const ascii = (text: string) => Array.from(text, (c) => c.charCodeAt(0));
const RASTER_SIGNATURES: [string, Uint8Array<ArrayBuffer>, string][] = [
  [
    'png',
    bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13),
    'image/png',
  ],
  ['jpeg', bytes(0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46), 'image/jpeg'],
  ['gif', bytes(...ascii('GIF89a'), 1, 0, 1, 0), 'image/gif'],
  [
    'webp',
    bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBPVP8 ')),
    'image/webp',
  ],
  [
    'avif',
    bytes(0, 0, 0, 0x1c, ...ascii('ftypavif'), 0, 0, 0, 0),
    'image/avif',
  ],
  [
    'bmp',
    bytes(
      ...ascii('BM'),
      0x36,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0x36,
      0,
      0,
      0,
      0x28,
      0,
      0,
      0
    ),
    'image/bmp',
  ],
  ['ico', bytes(0, 0, 1, 0, 1, 0, 16, 16, 0, 0, 1, 0), 'image/x-icon'],
];

it.each(RASTER_SIGNATURES)(
  'makes a typed blob URL of an untyped %s (Tauri sends no content type)',
  async (_name, content, expectedType) => {
    fetchBinary.mockResolvedValue(ok(new Blob([content])));
    await createRoot(async (dispose) => {
      const onError = vi.fn();
      const url = createImageBlobUrl(() => 'https://s.test/x', { onError });
      await vi.waitFor(() => expect(url()).toBe('blob:test/1'));
      expect(blobTypes).toEqual([expectedType]);
      expect(onError).not.toHaveBeenCalled();
      dispose();
    });
  }
);

it.each([
  ['SVG', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
  ['HTML', '<!doctype html><script>alert(1)</script>'],
  ['text', 'GIF is not a GIF89a here'],
  ['random bytes', '\u0001\u0002\u0003\u0004\u0005\u0006\u0007\u0008'],
  ['empty', ''],
])('refuses an untyped %s: no blob, reported as an error', async (_n, text) => {
  fetchBinary.mockResolvedValue(ok(new Blob([text])));
  await createRoot(async (dispose) => {
    const onError = vi.fn();
    const url = createImageBlobUrl(() => 'https://s.test/x', { onError });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(url()).toBeUndefined();
    expect(blobTypes).toEqual([]);
    dispose();
  });
});

it('does not trust the bytes of a blob that has a non-raster type', async () => {
  fetchBinary.mockResolvedValue(
    ok(new Blob([RASTER_SIGNATURES[0]![1]], { type: 'text/html' }))
  );
  await createRoot(async (dispose) => {
    const onError = vi.fn();
    const url = createImageBlobUrl(() => 'https://s.test/x', { onError });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(url()).toBeUndefined();
    dispose();
  });
});
