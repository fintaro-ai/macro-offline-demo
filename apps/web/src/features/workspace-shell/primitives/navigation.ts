import {
  type PaneId,
  useNavigate,
  useOptionalSplitRouter,
} from '@app/lib/split-router';
import { workspacePageRoute } from '@app/routes/routes';
import { globalSplitManager } from '@app/signal/splitLayout';
import { fireAndForget } from '@core/util/fireAndForget';

const PAGE_PREFIX = 'workspace:';

/** Opens a workspace page (`#/workspace/<page>`) in the active pane. */
export function useOpenWorkspacePage(): (page: string) => void {
  const navigate = useNavigate();
  return (page) => {
    fireAndForget(
      navigate({ route: workspacePageRoute, params: { page } }),
      'workspace-shell.open-page'
    );
  };
}

/** The workspace page the active pane shows, or undefined for any other view. */
export function useCurrentWorkspacePage(): () => string | undefined {
  const router = useOptionalSplitRouter();
  return () => {
    const split = globalSplitManager()?.activeSplit();
    if (!split) return undefined;
    const content = split.content();
    if (content.type === 'component' && content.id.startsWith(PAGE_PREFIX))
      return content.id.slice(PAGE_PREFIX.length);
    const match = router
      ?.entry(split.id as string as PaneId)
      ?.location.route.matches.find((m) => m.id === workspacePageRoute.id);
    const page = (match?.params as { page?: unknown } | undefined)?.page;
    return typeof page === 'string' ? page : undefined;
  };
}
