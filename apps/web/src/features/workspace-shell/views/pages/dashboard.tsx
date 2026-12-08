import { useEntryProps } from '@app/lib/split-router';
import { queryReadyGate } from '@queries/gate';
import { useQuery } from '@tanstack/solid-query';
import { createEffect, on, Show, Suspense } from 'solid-js';
import { useOpenWorkspacePage } from '../../primitives/navigation';
import { dashboardPageOptions } from '../../queries/dashboard/dashboard';
import { DashboardView } from '../dashboard/dashboard-view';

/** Props the welcome page hands over after building: show the "ready" note. */
export type DashboardEntryProps = { neu?: boolean };

/** My dashboard (original `/app`); without a dashboard, the welcome page. */
export default function DashboardPage() {
  const openPage = useOpenWorkspacePage();
  const entry = useEntryProps<DashboardEntryProps>();
  const page = useQuery(() => dashboardPageOptions());
  const ready = () => (queryReadyGate(page) ? page.data : undefined);

  createEffect(
    on(
      () => ready()?.programm,
      (programm) => {
        if (programm === null) openPage('welcome');
      }
    )
  );

  return (
    <div class="@container min-w-0 text-ws-ink">
      <Suspense>
        <Show when={ready()?.programm ? ready() : undefined}>
          {(data) => (
            <DashboardView page={data()} neu={Boolean(entry?.neu)} />
          )}
        </Show>
      </Suspense>
    </div>
  );
}
