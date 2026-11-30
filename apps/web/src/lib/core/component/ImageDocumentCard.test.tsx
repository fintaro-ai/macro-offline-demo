/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import { err, ok } from 'neverthrow';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const STORAGE_URL = 'https://location.storage.test/doc.png?signature=abc';

const query = vi.hoisted(() => ({ isSuccess: true, isError: false }));
const fetchBinary = vi.hoisted(() => vi.fn());

vi.mock('@components/app/split-layout/layout', () => ({
  useSplitLayout: () => ({
    insertSplit: vi.fn(),
    replaceOrInsertSplit: vi.fn(),
  }),
}));
vi.mock('@core/util/useSplitNavigationHandler', () => ({
  useSplitNavigationHandler: () => ({}),
}));
vi.mock('@queries/storage/binary-document', () => ({
  useBinaryDocumentQuery: () => ({
    get isSuccess() {
      return query.isSuccess;
    },
    get isError() {
      return query.isError;
    },
    data: STORAGE_URL,
  }),
}));
vi.mock('@service-storage/util/fetchBinary', () => ({ fetchBinary }));

import { ImageDocumentCard } from './ImageDocumentCard';

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
let revoked: string[];

beforeEach(() => {
  query.isSuccess = true;
  query.isError = false;
  revoked = [];
  URL.createObjectURL = () => 'blob:test/1';
  URL.revokeObjectURL = (url) => {
    revoked.push(url);
  };
  fetchBinary.mockResolvedValue(ok(new Blob(['png'], { type: 'image/png' })));
});

afterEach(() => {
  cleanup();
  fetchBinary.mockReset();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

it('shows the stored image from a blob URL, never the storage URL', async () => {
  render(() => <ImageDocumentCard documentId="doc" fileName="chart.png" />);

  const img = await screen.findByAltText('chart.png');
  expect(img.getAttribute('src')).toBe('blob:test/1');
  expect(fetchBinary).toHaveBeenCalledWith(
    STORAGE_URL,
    'blob',
    expect.anything()
  );
});

it('shows the pending status while the image is fetched', () => {
  fetchBinary.mockReturnValue(new Promise(() => {}));
  render(() => <ImageDocumentCard documentId="doc" fileName="chart.png" />);

  expect(screen.queryByAltText('chart.png')).toBeNull();
  expect(screen.getByText('Preparing preview')).toBeTruthy();
});

it('shows the unavailable status when the image cannot be fetched', async () => {
  fetchBinary.mockResolvedValue(
    err([{ code: 'NOT_FOUND', message: 'Resource not found' }])
  );
  render(() => <ImageDocumentCard documentId="doc" fileName="chart.png" />);

  expect(await screen.findByText('Preview unavailable')).toBeTruthy();
  expect(screen.queryByAltText('chart.png')).toBeNull();
});

it('revokes the blob URL when the card goes away', async () => {
  render(() => <ImageDocumentCard documentId="doc" fileName="chart.png" />);
  await screen.findByAltText('chart.png');

  cleanup();
  await waitFor(() => expect(revoked).toEqual(['blob:test/1']));
});
