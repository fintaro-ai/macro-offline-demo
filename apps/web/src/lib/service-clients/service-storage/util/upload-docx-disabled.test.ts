import { beforeEach, expect, it, vi } from 'vitest';

// Self-host built with VITE_ENABLE_STORAGE_WEBSOCKET=false: docx conversion
// has no job socket, so a docx upload must fail fast with a clear message
// and never create a half-finished document.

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
vi.mock('@core/constant/featureFlags', () => ({
  ENABLE_STORAGE_WEBSOCKET: false,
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

import { upload } from './upload';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.userInfo.mockReturnValue({ id: 'macro|user@example.com' });
  mocks.contentHash.mockResolvedValue('cd'.repeat(32));
  mocks.hashFile.mockResolvedValue('cd'.repeat(32));
});

it('rejects a docx upload before creating a document', async () => {
  const file = new File(['PK'], 'brief.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  await expect(upload(file, { hideProgressIndicator: true })).rejects.toThrow(
    'Word (.docx) uploads are not available on this server'
  );
  expect(mocks.uploadDocx).not.toHaveBeenCalled();
  expect(mocks.createDocument).not.toHaveBeenCalled();
});
