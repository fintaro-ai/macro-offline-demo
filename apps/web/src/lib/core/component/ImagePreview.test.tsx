/** @vitest-environment jsdom */
import { cleanup, render, waitFor } from '@solidjs/testing-library';
import { ok } from 'neverthrow';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const fetchBinary = vi.hoisted(() => vi.fn());
vi.mock('@service-storage/util/fetchBinary', () => ({ fetchBinary }));
vi.mock('@queries/storage/binary-document', () => ({
  fetchBinaryDocumentData: () =>
    Promise.resolve(ok({ blobUrl: 'https://storage.test/a?sig=1' })),
}));
vi.mock('./Lightbox', () => ({ Lightbox: () => null }));
vi.mock('@core/directive/internalDragState', () => ({
  internalDrag: () => {},
}));
vi.mock('../util/imageActions', () => ({
  copyImageToClipboard: () => {},
  downloadImage: () => {},
}));

import { ImagePreview } from './ImagePreview';

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
let blobTypes: string[];

beforeEach(() => {
  blobTypes = [];
  URL.createObjectURL = (blob) => {
    blobTypes.push((blob as Blob).type);
    return `blob:test/${blobTypes.length}`;
  };
  URL.revokeObjectURL = () => {};
});

afterEach(() => {
  cleanup();
  fetchBinary.mockReset();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

const renderPreview = (onError = vi.fn()) =>
  render(() => (
    <ImagePreview
      image={{ id: 'doc' }}
      variant="dynamic"
      isDss
      onError={onError}
    />
  ));

it('shows a raster image from a blob URL', async () => {
  fetchBinary.mockResolvedValue(ok(new Blob(['x'], { type: 'image/png' })));
  const { container } = renderPreview();
  await waitFor(() =>
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'blob:test/1'
    )
  );
});

it('shows an SVG from a data URL, never a blob', async () => {
  fetchBinary.mockResolvedValue(
    ok(new Blob(['<svg/>'], { type: 'image/svg+xml' }))
  );
  const { container } = renderPreview();
  await waitFor(() =>
    expect(container.querySelector('img')?.getAttribute('src')).toMatch(
      /^data:image\/svg\+xml;base64,/
    )
  );
  expect(blobTypes).toEqual([]);
});

it.each(['text/html', '', 'application/octet-stream'])(
  'shows no image for content stored as %j',
  async (type) => {
    fetchBinary.mockResolvedValue(ok(new Blob(['<b/>'], { type })));
    const onError = vi.fn();
    const { container } = renderPreview(onError);
    await waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(container.querySelector('img')).toBeNull();
    expect(blobTypes).toEqual([]);
  }
);
