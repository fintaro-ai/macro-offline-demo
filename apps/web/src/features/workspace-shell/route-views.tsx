import { t } from '@app/lib/i18n';
import { useParams } from '@app/lib/split-router';
import { TraceFlow } from '@app/observability/flow';
import {
  usePageViewTracking,
  withAuth,
} from '@components/app/split-layout/split-router/app-route-shell';
import { ErrorBoundary } from 'solid-js';
import { WorkspacePage } from './views/pages';

/** A page that is not built yet, or failed: the frame stays, with a short note. */
function PageMissing(props: { failed?: boolean }) {
  return (
    <div class="px-4 pt-4 md:px-8 md:pt-8">
      <div class="ws-card max-w-xl p-6">
        <div class="ws-eyebrow mb-1">
          {t('workspaceShell.pageMissingEyebrow')}
        </div>
        <p class="text-sm text-ws-muted">
          {props.failed
            ? t('workspaceShell.pageFailed')
            : t('workspaceShell.pageMissing')}
        </p>
      </div>
    </div>
  );
}

function WorkspaceRoutePage(props: { page: string }) {
  usePageViewTracking(`workspace:${props.page}`);
  return (
    // The page scrolls here, on the colour ground (look.css strips the pane's card)
    <div
      data-workspace-page={props.page}
      data-workspace-root
      class="@container size-full overflow-y-auto pb-6 text-ws-ink touch:pb-[calc(84px+var(--safe-bottom,0px))]"
    >
      <ErrorBoundary fallback={<PageMissing failed />}>
        <WorkspacePage id={props.page} fallback={() => <PageMissing />} />
      </ErrorBoundary>
    </div>
  );
}

/**
 * `workspace/:page`: one page of the workspace shell. The route and the
 * `workspace` component exist only while `WORKSPACE_SHELL` is on
 * (`app-router-view.tsx`, `componentRegistry.tsx`); off, the path is not found.
 * Each page load is a `workspace.page` flow under the route's view flow, with
 * the page id (a fixed page name, never personal data).
 */
export const WorkspaceRouteView = withAuth(() => {
  const params = useParams<{ page: string }>();
  return (
    <TraceFlow
      name="workspace.page"
      attributes={{ 'workspace.page_id': params.page }}
      key={() => params.page}
    >
      <WorkspaceRoutePage page={params.page} />
    </TraceFlow>
  );
});
