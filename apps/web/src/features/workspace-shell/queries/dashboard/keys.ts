import { createQueryKeys } from '@lukemorales/query-key-factory';

/** The dashboard's reads: its page, the welcome page, and each data tool. */
export const dashboardKeys = createQueryKeys('workspace-dashboard', {
  page: null,
  welcome: null,
  tool: (tool: string, args: string) => [tool, args],
});
