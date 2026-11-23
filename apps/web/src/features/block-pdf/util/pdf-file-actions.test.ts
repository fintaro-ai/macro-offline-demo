import { beforeEach, expect, it, vi } from 'vitest';
import type { PdfMarkup } from './viewed-markup';

const mocks = vi.hoisted(() => ({
  buildAnnotatedPdf: vi.fn(),
  downloadFile: vi.fn(),
  doPrint: vi.fn(),
  failure: vi.fn(),
}));
vi.mock('@core/component/Toast/Toast', () => ({
  toast: { failure: mocks.failure },
}));
vi.mock('@filesystem/download', () => ({ downloadFile: mocks.downloadFile }));
vi.mock('../queries/export-docx', () => ({ fetchExportedDocx: vi.fn() }));
vi.mock('./annotated-pdf', () => ({
  buildAnnotatedPdf: mocks.buildAnnotatedPdf,
}));
vi.mock('./printUtil', () => ({ doPrint: mocks.doPrint }));

import { downloadPdfDocument, printPdfDocument } from './pdf-file-actions';

const ORIGINAL = new Uint8Array([37, 80, 68, 70]);
const ANNOTATED = new Uint8Array([37, 80, 68, 70, 33]);
const NO_MARKUP: PdfMarkup = { highlights: [], placeables: [], threads: [] };
const MARKUP = {
  ...NO_MARKUP,
  highlights: [{ pageNum: 0, rects: [] }],
} as unknown as PdfMarkup;

const proxy = { getData: async () => ORIGINAL } as never;
const auth = { isAuthenticated: true, openLogin: () => {} };

const download = (markup: PdfMarkup) =>
  downloadPdfDocument({
    ...auth,
    documentProxy: proxy,
    markup,
    fileName: 'contract',
  });

const print = (markup: PdfMarkup) =>
  printPdfDocument({ ...auth, documentProxy: proxy, markup });

const blobBytes = (blob: Blob) =>
  new Promise<Uint8Array>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });
const savedBytes = () => blobBytes(mocks.downloadFile.mock.calls[0][0]);
const printedBytes = () => blobBytes(mocks.doPrint.mock.calls[0][0]);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.downloadFile.mockResolvedValue({ saved: true });
  mocks.buildAnnotatedPdf.mockResolvedValue({ bytes: ANNOTATED, skipped: 0 });
});

it('downloads the PDF with its markup drawn in', async () => {
  await download(MARKUP);

  expect(mocks.buildAnnotatedPdf).toHaveBeenCalledWith(
    expect.objectContaining({ bytes: ORIGINAL, ...MARKUP })
  );
  expect(mocks.downloadFile.mock.calls[0][1]).toBe('contract.pdf');
  await expect(savedBytes()).resolves.toEqual(ANNOTATED);
  expect(mocks.failure).not.toHaveBeenCalled();
});

it('says when the download lacks the signatures and markup', async () => {
  mocks.buildAnnotatedPdf.mockRejectedValue(new Error('encrypted'));

  await download(MARKUP);

  // The file outlives the toast, so its name has to say it too.
  expect(mocks.downloadFile.mock.calls[0][1]).toBe('contract (original).pdf');
  await expect(savedBytes()).resolves.toEqual(ORIGINAL);
  expect(mocks.failure).toHaveBeenCalledExactlyOnceWith(
    'Downloaded the original PDF without your signatures, markup or comments'
  );
});

it('downloads an unmarked PDF unchanged', async () => {
  await download(NO_MARKUP);

  expect(mocks.buildAnnotatedPdf).not.toHaveBeenCalled();
  expect(mocks.downloadFile.mock.calls[0][1]).toBe('contract.pdf');
  await expect(savedBytes()).resolves.toEqual(ORIGINAL);
  expect(mocks.failure).not.toHaveBeenCalled();
});

it('does not claim a download the user cancelled', async () => {
  mocks.buildAnnotatedPdf.mockRejectedValue(new Error('encrypted'));
  mocks.downloadFile.mockResolvedValue({ saved: false });

  await download(MARKUP);

  expect(mocks.failure).not.toHaveBeenCalled();
});

it('says when some markup is missing from the download', async () => {
  mocks.buildAnnotatedPdf.mockResolvedValue({ bytes: ANNOTATED, skipped: 1 });

  await download(MARKUP);

  expect(mocks.downloadFile.mock.calls[0][1]).toBe('contract.pdf');
  await expect(savedBytes()).resolves.toEqual(ANNOTATED);
  expect(mocks.failure).toHaveBeenCalledExactlyOnceWith(
    'Some of your markup could not be drawn into the PDF'
  );
});

it('says when some markup is missing from the print', async () => {
  mocks.buildAnnotatedPdf.mockResolvedValue({ bytes: ANNOTATED, skipped: 2 });

  await print(MARKUP);

  await expect(printedBytes()).resolves.toEqual(ANNOTATED);
  expect(mocks.failure).toHaveBeenCalledExactlyOnceWith(
    'Some of your markup could not be drawn into the PDF'
  );
});

it('prints the PDF with its markup drawn in', async () => {
  await print(MARKUP);

  await expect(printedBytes()).resolves.toEqual(ANNOTATED);
  expect(mocks.failure).not.toHaveBeenCalled();
});

it('prints an unmarked PDF unchanged', async () => {
  await print(NO_MARKUP);

  expect(mocks.buildAnnotatedPdf).not.toHaveBeenCalled();
  await expect(printedBytes()).resolves.toEqual(ORIGINAL);
});

it('says when the print lacks the signatures and markup', async () => {
  mocks.buildAnnotatedPdf.mockRejectedValue(new Error('encrypted'));

  await print(MARKUP);

  await expect(printedBytes()).resolves.toEqual(ORIGINAL);
  expect(mocks.failure).toHaveBeenCalledExactlyOnceWith(
    'Printing the original PDF without your signatures, markup or comments'
  );
});
