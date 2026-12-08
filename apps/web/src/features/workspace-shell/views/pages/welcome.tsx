import { queryReadyGate } from '@queries/gate';
import { useQuery } from '@tanstack/solid-query';
import { Show, Suspense } from 'solid-js';
import { welcomePageOptions } from '../../queries/dashboard/dashboard';
import { WelcomeView } from '../dashboard/welcome-view';
import { WorkPageState } from '../work/work-page-state';

/** Setting up the workplace and building the dashboard (original `/app/willkommen`). */
export default function WelcomePage() {
  const page = useQuery(() => welcomePageOptions());
  return (
    <div class="@container min-w-0 text-ws-ink">
      <WorkPageState query={page}>
        <Suspense>
          <Show when={queryReadyGate(page) ? page.data : undefined}>
            {(data) => <WelcomeView page={data()} />}
          </Show>
        </Suspense>
      </WorkPageState>
    </div>
  );
}
