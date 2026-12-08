# Workspace shell

A workplace frame over the Macro app, behind the env-only flag
`WORKSPACE_SHELL` (`lib/core/constant/featureFlags.ts`): builds that want it
set `VITE_WORKSPACE_SHELL=true` and `VITE_WORKSPACE_SHELL_NAME` for the
wordmark; demo builds also take `?workspace-shell`, `?workspace-shell=<name>`
and `?workspace-shell=off` (`request.ts`). Off, the app is macro main: every
entry point checks the flag and the code loads lazily.

## Map

| Path | Contents |
| --- | --- |
| `request.ts` | The demo's URL switch and wordmark name, remembered in localStorage; the build's name; imports nothing. |
| `core/screens.ts` | The workplace's screens and the app views they open; the other areas listed below them. |
| `workspace-shell.css` | The look (glass, colour ground, Inter, orange), scoped to `html[data-workspace-shell]`; overrides the app's tokens with `!important` so it wins over a Branding Studio kit. |
| `components/workspace-mark.tsx` | The glass sphere and the wordmark. |
| `views/workspace-chrome.tsx` | Loads the stylesheet and sets `data-workspace-shell` (`WorkspaceShellLook`); re-exports the sidebar and team bar for `Layout.tsx`. |
| `views/workspace-sidebar.tsx` | The desktop sidebar: mark, screens as cards, other areas, the person with the app's footer actions. Navigation reuses `useListNavAction`. |
| `views/workspace-team-bar.tsx` | The bar above the workspace: teammates (team roster without agents and the viewer), and the digital team pill (team agents) whose menu opens a conversation with an agent. |
| `views/workspace-home.tsx` | Home's idle pane on desktop: greeting, Home's agent composer, today and the top priorities. |

## Entry points

- `components/app/Layout.tsx`: `WorkspaceShellLook` in `RootFrame`; `WorkspaceSidebar`
  in place of the rail or single sidebar on desktop; `WorkspaceTeamBar` above the
  page content inside `[data-workspace-content]` (the panes become glass there).
- `features/home/home-view.tsx`: `WorkspaceHomeStart` replaces Home's list and
  outlet while nothing is open; opening anything brings Home's own layout back.
- Demo: `demo/handlers/auth/workspace-agents.ts`, a load hook, adds the digital
  team to the viewer's team while the shell is on and removes it while it is
  off. It is not a seed: a seed would change the seed version and reseed every
  saved world.

Touch devices keep the app's own navigation and Home; they get the look only.

## Checks

From `apps/web`:

- `bun run test -- src/lib/i18n`
- In a browser, with and without `?workspace-shell`: desktop 1440×900 light and
  dark, phone 390×844; the plain URL must show no shell surface.
