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
| `look.css` | The look (glass, colour ground, Inter, orange), every class `ws-`, every property `--ws-`, scoped to `html[data-workspace-shell]`; strips the pane card around workspace pages. |
| `core/pages.ts` | Page ids (`#/workspace/<page>`), level 1 and level 2. |
| `core/nav.ts` | Screens (original ids `chat`, `wissen` … → page ids), the sidebar's entries per role (`navFor`), active entry. |
| `core/shell-types.ts` | The backend's shapes the frame reads (`/me`, `/team`, `/insel`, `/personas`). |
| `queries/shell/` | The frame's reads and actions (`/workspace/me`, `personas`, `switch`, `team`, `insel`, `team/aufgabe`, `team/delegieren`). |
| `primitives/navigation.ts` | `useOpenWorkspacePage()`, `useCurrentWorkspacePage()` (from the active pane). |
| `primitives/insel-bus.ts` | `inselMelden()`: a short message in the island from anywhere. |
| `primitives/preview.ts` | `useIsWorkspacePreview()` / `useShouldRefresh()`: pages do not poll as miniatures. |
| `primitives/workplace.ts` | The workplace layout (`useWorkplaceLayout`, `setWorkspaceLayout('duo', 'chat')`). |
| `components/` | Shared presentation: `kugel.tsx` (sphere, `Marke` wordmark), `avatar.tsx`, `page-header.tsx` (`PageHeader`, `Kurztext`), `nav-icon.tsx`, `screen-sketch.tsx`; area folders belong to the pages. |
| `views/frame/` | The frame, loaded lazily by `Layout.tsx`: `sidebar.tsx` (wordmark, level, mini desktops `stage-leiste.tsx` or `nav-links.tsx`, person footer), `index.tsx` (`WorkspaceMain`: phone header, team bar, workplace, intro; `WorkspaceMobileTabs`; `WorkspaceStartRedirect`), `team-leiste.tsx`, `insel.tsx`, `screen-wechsler.tsx` (⌘K), `arbeitsplatz.tsx` (Focus/Duo/Free), `intro.tsx`, `mobil-nav.tsx`, `person-switch.tsx`, `more-areas.tsx` (the app's own views), `page-preview.tsx` (a page as an inert miniature). |
| `views/pages/` | One module per page, found by file name. |
| `route-views.tsx` | `workspace/:page`: the page in its scroll container (`data-workspace-page`), a note for a missing page. |

## Entry points

- `components/app/Layout.tsx`: `WorkspaceShellLook` in `RootFrame`;
  `WorkspaceSidebar` in place of the rail on desktop; `WorkspaceMain` around the
  page content inside `[data-workspace-content]`; on touch devices
  `WorkspaceMobileTabs` in the dock's float region in place of the app's dock.
- `components/app/split-layout/componentRegistry.tsx`: the `workspace` component
  (route `view-workspace`).
- `features/home/home-view.tsx`: `WorkspaceStartRedirect` sends the first Home of
  a page load to the person's start page; later visits show Home.
- The app's own views stay reachable: the sidebar's ⊞ menu, on phones the
  person menu.
- Demo: `demo/handlers/workspace/` answers the routes;
  `demo/handlers/auth/workspace-agents.ts` adds the digital team to the
  viewer's team while the shell is on.

## Gotchas

- ⌘K / Ctrl+K opens the screen switcher while the shell's workplace is shown;
  it is captured on `window` before the app's command menu.
- Miniatures render real pages, inert and scaled; keep pages free of
  pane-only hooks or behind an error boundary, and skip polling with
  `useShouldRefresh()`.

## Checks

From `apps/web`:

- `bun run test -- src/lib/i18n`
- In a browser, with and without `?workspace-shell`: desktop 1440×900 light and
  dark, phone 390×844; the plain URL must show no shell surface.
