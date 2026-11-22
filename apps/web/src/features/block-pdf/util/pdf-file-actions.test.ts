import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  exportPdf: vi.fn(),
  downloadFile: vi.fn(),
  failure: vi.fn(),
}));
vi.mock('@core/component/Toast/Toast', () => ({
  toast: { failure: mocks.failure },
}));
vi.mock('@filesystem/download', () => ({ downloadFile: mocks.downloadFile }));
vi.mock('../queries/export-docx', () => ({ fetchExportedDocx: vi.fn() }));
vi.mock('../websocket/export', () => ({ exportPdf: mocks.exportPdf }));
vi.mock('./printUtil', () => ({ doPrint: vi.fn() }));

import { downloadPdfDocument } from './pdf-file-actions';

const download = (hasModifications: boolean) =>
  downloadPdfDocument({
    isAuthenticated: true,
    openLogin: () => {},
    documentProxy: {
      getData: async () => new Uint8Array([37, 80, 68, 70]),
    } as never,
    hasModifications,
    hasComments: false,
    documentId: 'doc',
    fileName: 'contract',
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.downloadFile.mockResolvedValue({ saved: true });
});

it('says when the download lacks the signatures and markup', async () => {
  mocks.exportPdf.mockRejectedValue(new Error('no export service'));

  await download(true);

  // The file outlives the toast, so its name has to say it too.
  expect(mocks.downloadFile).toHaveBeenCalledExactlyOnceWith(
    expect.any(Blob),
    'contract (original).pdf'
  );
  expect(mocks.failure).toHaveBeenCalledExactlyOnceWith(
    'Downloaded the original PDF without your signatures, markup or comments'
  );
});

it('stays quiet when there was nothing to export', async () => {
  await download(false);

  expect(mocks.downloadFile).toHaveBeenCalledExactlyOnceWith(
    expect.any(Blob),
    'contract.pdf'
  );
  expect(mocks.failure).not.toHaveBeenCalled();
});

it('does not claim a download the user cancelled', async () => {
  mocks.exportPdf.mockRejectedValue(new Error('no export service'));
  mocks.downloadFile.mockResolvedValue({ saved: false });

  await download(true);

  expect(mocks.failure).not.toHaveBeenCalled();
});

it('keeps the name and stays quiet when the export worked', async () => {
  const exported = new Blob(['%PDF exported']);
  mocks.exportPdf.mockResolvedValue(exported);

  await download(true);

  expect(mocks.downloadFile).toHaveBeenCalledExactlyOnceWith(
    exported,
    'contract.pdf'
  );
  expect(mocks.failure).not.toHaveBeenCalled();
});
