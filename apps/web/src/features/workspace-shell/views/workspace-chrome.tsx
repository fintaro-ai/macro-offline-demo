import '../workspace-shell.css';
import { onCleanup, onMount } from 'solid-js';

export { WorkspaceSidebar } from './workspace-sidebar';
export { WorkspaceTeamBar } from './workspace-team-bar';

/**
 * Turns on the shell's look for the whole document while it is mounted: the
 * stylesheet comes with this module, and `data-workspace-shell` on <html> scopes
 * its rules, so they never apply while the shell is off.
 */
export function WorkspaceShellLook() {
  onMount(() => {
    document.documentElement.dataset.workspaceShell = '';
    onCleanup(() => {
      delete document.documentElement.dataset.workspaceShell;
    });
  });
  return null;
}
