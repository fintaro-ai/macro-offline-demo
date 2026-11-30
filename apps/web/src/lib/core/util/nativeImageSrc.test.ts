/**
 * @vitest-environment jsdom
 */
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const platformFetch = vi.hoisted(() => vi.fn());
vi.mock('@core/util/platformFetch', () => ({ platformFetch }));
vi.mock('@core/util/platform', () => ({ isTauri: () => true }));
vi.mock('@core/util/imageProxy', () => ({ isImageProxyUrl: () => true }));
vi.mock('@macro-inc/observability', () => ({
  Telemetry: {
    span: (_name: string, fn: (span: unknown) => unknown) =>
      fn({ setAttr: () => {}, error: () => {} }),
  },
}));

import { createNativeImageSrc } from './nativeImageSrc';

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
let blobTypes: string[];
let revoked: string[];

function respond(type: string, body = 'x') {
  platformFetch.mockResolvedValue({
    ok: true,
    status: 200,
    headers: new Headers(type ? { 'content-type': type } : {}),
    blob: () => Promise.resolve(new Blob([body], { type })),
  });
}

beforeEach(() => {
  blobTypes = [];
  revoked = [];
  URL.createObjectURL = (blob) => {
    blobTypes.push((blob as Blob).type);
    return `blob:test/${blobTypes.length}`;
  };
  URL.revokeObjectURL = (url) => {
    revoked.push(url);
  };
});

afterEach(() => {
  platformFetch.mockReset();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

it('shows a raster image from a blob URL, revoked on disposal', async () => {
  respond('image/png');
  await createRoot(async (dispose) => {
    const src = createNativeImageSrc(() => 'https://proxy.test/a', {
      onError: vi.fn(),
    });
    await vi.waitFor(() => expect(src()).toBe('blob:test/1'));
    dispose();
    expect(revoked).toEqual(['blob:test/1']);
  });
});

it.each(['image/svg+xml', 'IMAGE/SVG+XML; charset=utf-8'])(
  'shows %j as a data URL, never a blob',
  async (type) => {
    respond(type, '<svg/>');
    await createRoot(async (dispose) => {
      const onError = vi.fn();
      const src = createNativeImageSrc(() => 'https://proxy.test/a', {
        onError,
      });
      await vi.waitFor(() => expect(src()).not.toBe(''));
      expect(src()).toMatch(/^data:image\/svg\+xml;base64,/);
      expect(blobTypes).toEqual([]);
      expect(onError).not.toHaveBeenCalled();
      dispose();
      expect(revoked).toEqual([]);
    });
  }
);

it.each(['text/html', 'image/x-unknown', 'application/octet-stream', ''])(
  'shows no image for a response served as %j',
  async (type) => {
    respond(type, '<b/>');
    await createRoot(async (dispose) => {
      const onError = vi.fn();
      const src = createNativeImageSrc(() => 'https://proxy.test/a', {
        onError,
      });
      await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
      expect(src()).toBe('');
      expect(blobTypes).toEqual([]);
      dispose();
    });
  }
);
