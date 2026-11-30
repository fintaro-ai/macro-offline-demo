/**
 * @vitest-environment jsdom
 */

import { ok } from 'neverthrow';
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const STORAGE_URL = 'https://location.storage.test/doc.png?signature=abc';
const fetchBinary = vi.hoisted(() => vi.fn());

vi.mock('@queries/storage/binary-document', () => ({
  useBinaryDocumentQuery: () => ({
    isSuccess: true,
    isError: false,
    data: STORAGE_URL,
  }),
}));
vi.mock('@service-storage/util/fetchBinary', () => ({ fetchBinary }));

import { useCanvasMediaSource } from './media';

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(() => {
  URL.createObjectURL = () => 'blob:test/canvas';
  URL.revokeObjectURL = () => {};
  fetchBinary.mockResolvedValue(ok(new Blob(['png'], { type: 'image/png' })));
});

afterEach(() => {
  fetchBinary.mockReset();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

const document = { type: 'document', id: 'doc' } as const;

it('gives an image document as a blob URL, not the storage URL', async () => {
  await createRoot(async (dispose) => {
    const source = useCanvasMediaSource(
      () => document,
      () => 'image'
    );
    await vi.waitFor(() => expect(source.url()).toBe('blob:test/canvas'));
    expect(fetchBinary).toHaveBeenCalledWith(
      STORAGE_URL,
      'blob',
      expect.anything()
    );
    dispose();
  });
});

it('leaves a video document on its storage URL, which img-src does not cover', () => {
  createRoot((dispose) => {
    const source = useCanvasMediaSource(
      () => document,
      () => 'video'
    );
    expect(source.url()).toBe(STORAGE_URL);
    expect(fetchBinary).not.toHaveBeenCalled();
    dispose();
  });
});

it('leaves a static file on its own endpoint', () => {
  createRoot((dispose) => {
    const source = useCanvasMediaSource(
      () => ({ type: 'static', id: 'file' }),
      () => 'image'
    );
    expect(source.url()).toContain('file');
    expect(fetchBinary).not.toHaveBeenCalled();
    dispose();
  });
});
