import { createSignal } from 'solid-js';
import type {
  DashboardAudience,
  DashboardRelease,
} from '../handlers/documents-editors/dss/dashboard-artifacts';

export type { DashboardAudience, DashboardRelease };

export type Dashboard = {
  id: string;
  title: string;
  version: number;
  pinned: boolean;
  published: null | {
    slug: string;
    version: number;
    audience: DashboardAudience;
  };
  blocks: string[];
};

/** Only the addressed Macro composer shows the picker. Draft text stays in Macro. */
export const [dashboardPane, setDashboardPane] =
  /* @__PURE__ */ createSignal<string>();
