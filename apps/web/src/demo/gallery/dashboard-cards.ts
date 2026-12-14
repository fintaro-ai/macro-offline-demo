/**
 * The dashboard demos as cards of their own in the demo overview (section
 * `dashboards`, `overview-cards.ts`): each opens one dashboard the demo
 * already has, checked to open in the running demo.
 *
 * - the dashboard builder in the Agents composer, on its Mein Tag template
 *   (`my-dashboards/launch.ts`), in a new tab
 * - the live scene `html-dashboard`, an agent writing an HTML dashboard into
 *   the Code block (`live-edit/scenes/html/`), in a new tab
 * - three of the seeded HTML artifact dashboards (cash flow, ROI, pipeline;
 *   `handlers/documents-editors/generate/artifacts/`), opened in the app
 * - Nova's agent dashboard on its profile
 *   (`handlers/ai-agents-routines-search/agents/home-dashboard.ts`)
 * - the workspace theme's dashboard (`features/workspace-shell`), in a new
 *   tab that turns the theme on
 *
 * Home's "Add as dashboard" tiles have no card: Home has none until a person
 * adds one, so a card would open an empty Home.
 *
 * Plain data, like the other cards: the screenshot script lists these too.
 */
import { NOVA_USER_ID } from '../seed/agent-teammate-id';
import { ids } from '../store/ids';
import type { OverviewCard } from './overview-cards';

/** The builder's one-shot link (`my-dashboards/launch.ts`), native UI only. */
export const DASHBOARD_BUILDER_PATH =
  '?demo-dashboard-builder=1&workspace-shell=off#/agents';

/** The live scene that builds an HTML dashboard (`live-edit/request.ts`). */
export const DASHBOARD_LIVE_PATH = '?demo-live=html-dashboard';

/** The workspace theme on, on its own dashboard. */
export const WORKSPACE_DASHBOARD_PATH = '?workspace-shell#/workspace/dashboard';

/** The Code block route of a seeded Drive document (`seed/storage-drive-projects`). */
function codeRoute(key: string): string {
  return `/code/${ids.uuid(`doc:${key}`)}`;
}

export const DASHBOARD_CARDS: readonly OverviewCard[] = [
  {
    id: 'dashboard-builder',
    section: 'dashboards',
    title: 'demoOverview.dashboardBuilder',
    hint: 'demoOverview.dashboardBuilderHint',
    action: { kind: 'page', path: DASHBOARD_BUILDER_PATH },
    needs: [{ part: 'agents' }],
    isNew: true,
  },
  {
    id: 'dashboard-live',
    section: 'dashboards',
    title: 'demoOverview.dashboardLive',
    hint: 'demoOverview.dashboardLiveHint',
    action: { kind: 'page', path: DASHBOARD_LIVE_PATH },
    needs: [{ part: 'drive' }],
    isNew: true,
  },
  {
    id: 'dashboard-cashflow',
    section: 'dashboards',
    title: 'demoOverview.dashboardCashflow',
    hint: 'demoOverview.dashboardCashflowHint',
    action: { kind: 'route', route: codeRoute('artefakt-liquiditaet') },
    needs: [{ part: 'drive' }],
    isNew: true,
  },
  {
    id: 'dashboard-roi',
    section: 'dashboards',
    title: 'demoOverview.dashboardRoi',
    hint: 'demoOverview.dashboardRoiHint',
    action: { kind: 'route', route: codeRoute('artefakt-roi-rechner') },
    needs: [{ part: 'drive' }],
    isNew: true,
  },
  {
    id: 'dashboard-pipeline',
    section: 'dashboards',
    title: 'demoOverview.dashboardPipeline',
    hint: 'demoOverview.dashboardPipelineHint',
    action: { kind: 'route', route: codeRoute('artefakt-pipeline') },
    needs: [{ part: 'drive' }],
    isNew: true,
  },
  {
    id: 'dashboard-agent',
    section: 'dashboards',
    title: 'demoOverview.dashboardAgent',
    hint: 'demoOverview.dashboardAgentHint',
    action: {
      kind: 'route',
      route: `/agent-accounts/${encodeURIComponent(NOVA_USER_ID)}`,
    },
    needs: [{ part: 'agents' }],
    isNew: true,
  },
  {
    id: 'dashboard-workspace',
    section: 'dashboards',
    title: 'demoOverview.dashboardWorkspace',
    hint: 'demoOverview.dashboardWorkspaceHint',
    action: { kind: 'page', path: WORKSPACE_DASHBOARD_PATH },
    isNew: true,
  },
];
