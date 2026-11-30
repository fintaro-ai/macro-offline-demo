/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));
vi.mock('@core/component/Zoompinch', () => ({ Zoompinch: () => null }));
vi.mock('@components/app/split-layout/mobile/createMobileSplitMotion', () => ({
  SWIPE_EDGE_THRESHOLD: 24,
}));
vi.mock('@core/component/Lightbox/createMomentum', () => ({}));
vi.mock('@core/component/Lightbox/createZoomModel', () => ({}));

import { ImageContent } from './ImageContent';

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
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

it('shows a raster image from a blob URL', async () => {
  const { container } = render(() => (
    <ImageContent file={new Blob(['x'], { type: 'image/png' })} alt="a" />
  ));
  await waitFor(() =>
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'blob:test/1'
    )
  );
});

it('shows an SVG from a data URL, never a blob', async () => {
  const { container } = render(() => (
    <ImageContent
      file={new Blob(['<svg/>'], { type: 'image/svg+xml' })}
      alt="a"
    />
  ));
  await waitFor(() =>
    expect(container.querySelector('img')?.getAttribute('src')).toMatch(
      /^data:image\/svg\+xml;base64,/
    )
  );
  expect(blobTypes).toEqual([]);
});

it.each(['text/html', 'application/octet-stream'])(
  'shows no image for a file typed %j',
  async (type) => {
    const { container } = render(() => (
      <ImageContent file={new Blob(['<b/>'], { type })} alt="a" />
    ));
    await screen.findByLabelText('Image unavailable');
    expect(container.querySelector('img')).toBeNull();
    expect(blobTypes).toEqual([]);
  }
);

it('shows no image for an untyped file that is no raster image', async () => {
  const { container } = render(() => (
    <ImageContent file={new Blob(['<svg/>'])} alt="a" />
  ));
  await screen.findByLabelText('Image unavailable');
  expect(container.querySelector('img')).toBeNull();
  expect(blobTypes).toEqual([]);
});

it('shows an untyped PNG from a typed blob URL', async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const { container } = render(() => (
    <ImageContent file={new Blob([png])} alt="a" />
  ));
  await waitFor(() =>
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'blob:test/1'
    )
  );
  expect(blobTypes).toEqual(['image/png']);
});
