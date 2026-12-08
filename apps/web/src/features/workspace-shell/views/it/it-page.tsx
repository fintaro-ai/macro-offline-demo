import { fireAndForget } from '@core/util/fireAndForget';
import { queryReadyGate } from '@queries/gate';
import type { UseQueryResult } from '@tanstack/solid-query';
import { type Accessor, type JSX, Match, onMount, Switch } from 'solid-js';
import { ItLoadError, ItNoAccess } from '../../components/it/no-access';
import { useOpenWorkspacePage } from '../../primitives/navigation';
import { useIsWorkspacePreview } from '../../primitives/preview';
import { isNoAccess } from '../../queries/it/it';

/**
 * One IT page's read: nothing while it loads (the page's header comes with
 * the data, as on the server-rendered original), the no-access state on a
 * 403, a retry on other failures, else the page. Data stays on screen
 * through refetches and their errors.
 */
export function ItPage<T>(props: {
  query: UseQueryResult<T>;
  children: (data: Accessor<T>) => JSX.Element;
}) {
  const open = useOpenWorkspacePage();
  const ready = () => queryReadyGate(props.query);
  const retry = () => fireAndForget(props.query.refetch(), 'workspace-it');
  return (
    <Switch>
      <Match when={ready()}>
        {props.children(() => props.query.data as T)}
      </Match>
      <Match when={props.query.isError && isNoAccess(props.query.error)}>
        <ItNoAccess onHome={() => open('dashboard')} onRetry={retry} />
      </Match>
      <Match when={props.query.isError}>
        <ItLoadError onRetry={retry} />
      </Match>
    </Switch>
  );
}

/** Not set up yet: the original sends the IT to the setup. */
export function ItSendToSetup(props: { onOpen: () => void }) {
  const preview = useIsWorkspacePreview();
  onMount(() => {
    if (!preview) props.onOpen();
  });
  return null;
}
