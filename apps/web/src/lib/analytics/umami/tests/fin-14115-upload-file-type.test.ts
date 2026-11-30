import { ok } from 'neverthrow';
import { afterEach, expect, it, vi } from 'vitest';

const track = vi.hoisted(() => vi.fn());

vi.mock('@app/lib/analytics', () => ({ analytics: { track } }));
vi.mock('@core/util/platform', () => ({
  getPlatform: () => 'web',
  isTauri: () => false,
}));
vi.mock('@core/client/zipWorkerClient', () => ({}));
vi.mock('@core/component/Toast/Toast', () => ({}));
vi.mock('@core/component/UploadProgress/uploadProgress', () => ({}));
vi.mock('@core/constant/allBlocks', () => ({
  blockAcceptedMimetypeToFileExtension: {},
}));
vi.mock('@core/constant/featureFlags', () => ({}));
vi.mock('@core/constant/PaywallState', () => ({
  usePaywallState: () => ({ showPaywall: vi.fn() }),
}));
vi.mock('@core/mobile/nativeStagedUpload', () => ({
  getUploadFileSize: (file: File) => file.size,
  resolveUploadSource: async (file: File) => ({
    kind: 'file',
    file,
    sha: 'test',
  }),
}));
vi.mock('@queries/auth/cached-user-id', () => ({}));
vi.mock('@queries/storage/document-location', () => ({
  waitForDocumentContentReady: async () => ({ content: { state: 'ready' } }),
}));
vi.mock('@service-storage/client', () => ({
  storageServiceClient: {
    createDocument: async () =>
      ok({
        metadata: { documentId: 'test-document', documentVersionId: 1 },
        presignedUrl: 'https://storage.test/upload',
      }),
  },
}));
vi.mock('@service-storage/util/uploadToPresignedUrl', () => ({
  uploadToPresignedUrl: async () => ok(undefined),
}));
vi.mock('@service-storage/websocket', () => ({}));
vi.mock('@service-storage/util/folderUploadStatus', () => ({}));
vi.mock('@service-storage/util/uploadDocx', () => ({}));

afterEach(() => {
  track.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  { name: 'confidential', expected: [undefined, 'unknown'] },
  { name: 'notes.confidential', expected: [undefined, 'unknown'] },
  { name: 'notes.pdf', expected: ['pdf'] },
])(
  'accepts only known upload file types for $name',
  async ({ name, expected }) => {
    vi.resetModules();
    vi.stubEnv('VITE_UMAMI_HOST_URL', 'https://umami.test');
    vi.stubEnv('VITE_UMAMI_WEBSITE_ID', 'test-site');
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({ cache: 'test-session' })
    );
    vi.stubGlobal('fetch', fetchMock);

    const { upload } = await import('@service-storage/util/upload');
    const { createUmamiProvider } = await import('../provider');
    const provider = createUmamiProvider();
    provider.arm();
    provider.start('test-pseudonym');
    track.mockImplementation(provider.track);

    try {
      await expect(
        upload(new File(['test'], name), {
          hideProgressIndicator: true,
        })
      ).resolves.toMatchObject({ documentId: 'test-document' });

      const event = fetchMock.mock.calls
        .filter(
          ([url, options]) =>
            url === 'https://umami.test/api/send' && options?.method === 'POST'
        )
        .map(([, options]) => JSON.parse(String(options?.body)).payload)
        .find((payload) => payload.name === 'upload_file');

      expect(event?.data).toHaveProperty('destination', 'dss');
      expect(event.data).not.toHaveProperty('fileName');
      expect(expected).toContain(event.data.fileType);
    } finally {
      provider.disarm();
    }
  }
);
