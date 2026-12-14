import { createSignal } from 'solid-js';

export type Dashboard = {
  id: string;
  title: string;
  version: number;
  pinned: boolean;
  published: null | { slug: string; version: number };
  blocks: string[];
};
/** Only the addressed Macro composer shows the picker. Draft text stays in Macro. */
export const [dashboardPane, setDashboardPane] =
  /* @__PURE__ */ createSignal<string>();
