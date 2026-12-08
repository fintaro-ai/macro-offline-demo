import { createQueryKeys } from '@lukemorales/query-key-factory';

/** The frame's reads: who is signed in, the team, the island and the workplace. */
export const shellKeys = createQueryKeys('workspace-shell', {
  me: null,
  personas: null,
  team: null,
  insel: null,
});
