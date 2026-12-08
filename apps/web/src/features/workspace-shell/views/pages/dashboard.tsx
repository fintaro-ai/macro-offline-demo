import { useEntryProps } from '@app/lib/split-router';
import { queryReadyGate } from '@queries/gate';
import { useQuery } from '@tanstack/solid-query';
import { createEffect, on, Show, Suspense } from 'solid-js';
import { useOpenWorkspacePage } from '../../primitives/navigation';
import { useIsWorkspacePreview } from '../../primitives/preview';
import { dashboardPageOptions } from '../../queries/dashboard/dashboard';
import { DashboardView } from '../dashboard/dashboard-view';
import { WorkPageState } from '../work/work-page-state';

/** Props the welcome page hands over after building: show the "ready" note. */
export type DashboardEntryProps = { neu?: boolean };

/** My dashboard (original `/app`); without a dashboard, the welcome page. */
export default function DashboardPage() {
  const openPage = useOpenWorkspacePage();
  // A miniature renders outside any pane and was opened with nothing.
  const preview = useIsWorkspacePreview();
  const entry = preview ? undefined : useEntryProps<DashboardEntryProps>();
  const page = useQuery(() => dashboardPageOptions());
  const ready = () => (queryReadyGate(page) ? page.data : undefined);

  createEffect(
    on(
      () => ready()?.programm,
      (programm) => {
        if (programm === null && !preview) openPage('welcome');
      }
    )
  );

  return (
    <div class="@container min-w-0 text-ws-ink">
      <WorkPageState query={page}>
        <Suspense>
          <Show when={ready()?.programm ? ready() : undefined}>
            {(data) => (
              <DashboardView page={data()} neu={Boolean(entry?.neu)} />
            )}
          </Show>
        </Suspense>
      </WorkPageState>
    </div>
  );
}
