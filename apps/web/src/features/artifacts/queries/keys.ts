import { createQueryKeys } from '@lukemorales/query-key-factory';

export const sharedArtifactKeys = createQueryKeys('sharedArtifact', {
  page: (documentId: string) => ({ queryKey: [documentId] }),
});
