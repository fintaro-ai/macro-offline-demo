import { useEntryProps, useNavigate } from '@app/lib/split-router';
import { workspacePageRoute } from '@app/routes/routes';
import { fireAndForget } from '@core/util/fireAndForget';
import { useIsWorkspacePreview } from '../../primitives/preview';

/**
 * What one IT page hands the next when it opens it (the original's query
 * strings and anchors): read once when the page mounts.
 */
export type ItHandoff = {
  /** The setup just finished: the overview says so. */
  neu?: boolean;
  /** A question to put into the CEO chat's field. */
  frage?: string;
  /** The approval to scroll to. */
  freigabe?: string;
};

/** Opens a workspace page in this pane, with a handoff for it. */
export function useOpenItPage(): (page: string, handoff?: ItHandoff) => void {
  const navigate = useNavigate();
  return (page, handoff) => {
    fireAndForget(
      navigate(
        { route: workspacePageRoute, params: { page } },
        handoff ? { props: handoff } : {}
      ),
      'workspace-it.open-page'
    );
  };
}

/** The handoff this page was opened with, if any. */
export function useItHandoff(): ItHandoff {
  // A miniature renders outside any pane and was opened with nothing.
  if (useIsWorkspacePreview()) return {};
  return useEntryProps<ItHandoff>() ?? {};
}
