import { createContext, useContext } from 'solid-js';

/**
 * Whether a page renders as a miniature (the sidebar's mini desktops, the
 * screen switcher's cards): there it shows its state from loading and should
 * not poll, like the original's `sollAktualisieren()`.
 */
export const WorkspacePreviewContext = createContext(false);

export function useIsWorkspacePreview() {
  return useContext(WorkspacePreviewContext);
}

/** Whether a page should refresh now: visible, and not a miniature. */
export function useShouldRefresh(): () => boolean {
  const preview = useIsWorkspacePreview();
  return () => !preview && document.visibilityState === 'visible';
}
