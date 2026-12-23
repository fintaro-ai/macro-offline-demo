import { createQueryKeys } from '@lukemorales/query-key-factory';

/** Keyed by the viewer's account and sign-in session. */
export const agentRequestKeys = createQueryKeys('agentRequests', {
  approval: (scope: string, requestId: string) => [scope, requestId],
});
