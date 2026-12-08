import { createQueryKeys } from '@lukemorales/query-key-factory';

export const chatKeys = createQueryKeys('workspace-chat', {
  page: null,
  assistant: null,
});
