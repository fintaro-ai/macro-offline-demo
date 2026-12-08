import { createQueryKeys } from '@lukemorales/query-key-factory';

export const itKeys = createQueryKeys('workspace-it', {
  overview: null,
  ceoPage: null,
  ceoMessages: null,
  team: null,
  approvals: null,
  rights: null,
  order: null,
  setup: null,
  calculation: (groesse: number, datenGb: number, budget: number) => [
    groesse,
    datenGb,
    budget,
  ],
});
