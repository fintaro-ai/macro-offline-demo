import { createQueryKeys } from '@lukemorales/query-key-factory';

/** The brain's reads: its page, the approvals page, the knowledge net, a note and a search. */
export const brainKeys = createQueryKeys('workspace-brain', {
  page: null,
  approvals: null,
  net: null,
  note: (pfad: string) => ({ queryKey: [pfad] }),
  search: (frage: string, abteilung: string, projekt: string) => ({
    queryKey: [frage, abteilung, projekt],
  }),
});
