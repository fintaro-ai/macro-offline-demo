import { err, ok } from 'neverthrow';
import { afterEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../client';
import { fetchDocumentLoadBundle } from './documentLoadBundle';

const mocks = vi.hoisted(() => ({
  metadata: vi.fn(),
  mintToken: vi.fn(),
}));

vi.mock('@service-storage/client', () => ({
  storageServiceClient: {
    getDocumentMetadata: mocks.metadata,
    permissionsTokens: { createPermissionToken: mocks.mintToken },
  },
}));

vi.mock('../../client', async () => {
  const { QueryClient } = await import('@tanstack/solid-query');
  return { queryClient: new QueryClient() };
});

afterEach(() => queryClient.clear());

it('checks public link access again when the same browser reopens the document', async () => {
  mocks.metadata.mockResolvedValue(
    ok({
      documentMetadata: { documentId: 'document-1' },
      userAccessLevel: 'view',
    })
  );
  mocks.mintToken
    .mockResolvedValueOnce(ok({ token: 'initial-token' }))
    .mockResolvedValueOnce(
      err([{ code: 'UNAUTHORIZED', message: 'Access revoked' }])
    );

  expect(
    (await fetchDocumentLoadBundle('document-1', 'signed-out')).isOk()
  ).toBe(true);
  expect(
    (await fetchDocumentLoadBundle('document-1', 'signed-out')).isErr()
  ).toBe(true);
  expect(mocks.mintToken).toHaveBeenCalledTimes(2);
});
