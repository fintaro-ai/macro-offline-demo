import { beforeEach, expect, it, vi } from 'vitest';

// Self-host with a docx unzip worker but no job socket
// (VITE_ENABLE_DOCX_UPLOAD_WITHOUT_JOB=true): the Word editor waits for the
// extracted parts itself, so the upload needs no job.

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  createDocument: vi.fn(),
  deleteDocument: vi.fn(),
  browserPut: vi.fn(),
  ready: vi.fn(),
  createUploadZipRequest: vi.fn(),
  waitForFolderUpload: vi.fn(),
  folderZipSha256: vi.fn(),
  toastSuccess: vi.fn(),
  toastFailure: vi.fn(),
  toastAlert: vi.fn(),
  trackUpload: vi.fn(),
  uploadPreparing: vi.fn(),
  uploadSending: vi.fn(),
  uploadProcessing: vi.fn(),
  uploadDone: vi.fn(),
  contentHash: vi.fn(),
  hashFile: vi.fn(),
  fetch: vi.fn(),
  userInfo: vi.fn(),
  uploadDocx: vi.fn(),
}));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
  convertFileSrc: (path: string) => path,
}));
vi.mock('@app/lib/analytics', () => ({ analytics: { track: vi.fn() } }));
vi.mock('@core/component/Toast/Toast', () => ({
  toast: {
    success: mocks.toastSuccess,
    failure: mocks.toastFailure,
    alert: mocks.toastAlert,
  },
}));
vi.mock('@core/client/zipWorkerClient', () => ({
  getFolderZipSha256: mocks.folderZipSha256,
}));
vi.mock('@core/component/UploadProgress/uploadProgress', () => ({
  trackUpload: mocks.trackUpload,
}));
vi.mock('@core/constant/allBlocks', () => ({
  blockAcceptedMimetypeToFileExtension: {
    'application/pdf': 'pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      'docx',
  },
}));
const flags = vi.hoisted(() => ({
  editor: true,
  withoutJob: true,
  storageSocket: true,
}));
vi.mock('@core/constant/featureFlags', () => ({
  get ENABLE_DOCX_UPLOAD_WITHOUT_JOB() {
    return flags.withoutJob;
  },
  get ENABLE_STORAGE_WEBSOCKET() {
    return flags.storageSocket;
  },
  enableDocxEditor: {},
  isFeatureEnabled: () => flags.editor,
}));
vi.mock('@core/constant/PaywallState', () => ({
  usePaywallState: () => ({ showPaywall: vi.fn() }),
  PaywallKey: {},
}));
vi.mock('@core/util/hash', () => ({ contentHash: mocks.contentHash }));
vi.mock('@core/util/hashFile', () => ({ hashFile: mocks.hashFile }));
vi.mock('@queries/client', () => ({
  queryClient: { getQueryData: mocks.userInfo },
}));
vi.mock('@queries/storage/document-location', () => ({
  waitForDocumentContentReady: mocks.ready,
}));
vi.mock('./folderUploadStatus', () => ({
  waitForFolderUpload: mocks.waitForFolderUpload,
}));
vi.mock('@service-storage/client', () => ({
  DOCUMENT_NAME_TOO_LONG_CODE: 'name-too-long',
  storageServiceClient: {
    createDocument: mocks.createDocument,
    deleteDocument: mocks.deleteDocument,
    projects: { createUploadZipRequest: mocks.createUploadZipRequest },
  },
}));
vi.mock('@service-storage/util/uploadToPresignedUrl', () => ({
  uploadToPresignedUrl: mocks.browserPut,
}));
vi.mock('@service-storage/websocket', () => ({ storageWS: {} }));
vi.mock('./uploadDocx', () => ({ uploadDocx: mocks.uploadDocx }));

import { DocxUploadUnavailableError, upload } from './upload';

beforeEach(() => {
  vi.resetAllMocks();
  flags.editor = true;
  flags.withoutJob = true;
  flags.storageSocket = true;
  // No storage socket answers: asking for a job never yields one.
  mocks.uploadDocx.mockReturnValue([Promise.resolve(undefined), undefined]);
  mocks.userInfo.mockReturnValue({ id: 'macro|user@example.com' });
  mocks.contentHash.mockResolvedValue('cd'.repeat(32));
  mocks.hashFile.mockResolvedValue('cd'.repeat(32));
});

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const docx = () => new File(['PK'], 'brief.docx', { type: DOCX_MIME });

it('stores the Word file without asking for a job', async () => {
  flags.storageSocket = false;
  mocks.createDocument.mockResolvedValue({
    isErr: () => false,
    value: {
      metadata: { documentId: 'doc', documentVersionId: 7 },
      presignedUrl: 'https://storage.test/put',
      contentType: DOCX_MIME,
      fileType: 'docx',
    },
  });
  mocks.browserPut.mockResolvedValue({ isErr: () => false, isOk: () => true });

  await expect(
    upload(docx(), { hideProgressIndicator: true })
  ).resolves.toMatchObject({ documentId: 'doc', fileType: 'docx' });

  expect(mocks.createDocument).toHaveBeenCalledWith(
    expect.objectContaining({ documentName: 'brief.docx', jobId: undefined })
  );
  expect(mocks.browserPut).toHaveBeenCalledOnce();
  expect(mocks.uploadDocx).not.toHaveBeenCalled();
});

it.each([
  ['the editor is off', { editor: false, withoutJob: true }],
  ['the switch is off', { editor: true, withoutJob: false }],
])('still asks for a job when %s', async (_name, state) => {
  Object.assign(flags, state);

  await expect(upload(docx(), { hideProgressIndicator: true })).rejects.toThrow(
    'Failed to upload docx file'
  );
  expect(mocks.uploadDocx).toHaveBeenCalledOnce();
  expect(mocks.createDocument).not.toHaveBeenCalled();
});

it('rejects a job-dependent Word upload before creating a document when the socket is disabled', async () => {
  flags.storageSocket = false;
  flags.withoutJob = false;

  const result = upload(docx(), { hideProgressIndicator: true });

  await expect(result).rejects.toThrow(DocxUploadUnavailableError);
  expect(mocks.uploadDocx).not.toHaveBeenCalled();
  expect(mocks.createDocument).not.toHaveBeenCalled();
});
