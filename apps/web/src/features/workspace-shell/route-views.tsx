import { useParams } from '@app/lib/split-router';
import {
  RedirectSplit,
  usePageViewTracking,
  withAuth,
} from '@components/app/split-layout/split-router/app-route-shell';
import { WORKSPACE_SHELL } from '@core/constant/featureFlags';
import { Show } from 'solid-js';
import { WorkspacePage } from './views/pages';

function WorkspaceRoutePage(props: { page: string }) {
  usePageViewTracking(`workspace:${props.page}`);
  return (
    <WorkspacePage
      id={props.page}
      fallback={() => <RedirectSplit to={{ type: 'component', id: 'home' }} />}
    />
  );
}

/** `workspace/:page`: one page of the workspace shell, while it is on. */
export const WorkspaceRouteView = withAuth(() => {
  const params = useParams<{ page: string }>();
  return (
    <Show
      when={WORKSPACE_SHELL}
      fallback={<RedirectSplit to={{ type: 'component', id: 'home' }} />}
    >
      <WorkspaceRoutePage page={params.page} />
    </Show>
  );
});
