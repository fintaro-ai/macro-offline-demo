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
| `request.ts` | The demo's URL switch and wordmark name, remembered in localStorage (forgotten by a plain-app link: `?demo-reset` or `?demo-brand=macro`); the build's name; reads the URL and storage only in demo builds; imports only `demo/mode` and the import-free `demo/url-state/params`. It also writes the choice (`writeWorkspaceShellChoice`, `dropWorkspaceShellParam`, `normalizeWorkspaceShellName`) for the demo's "Demo anpassen" switch (`src/demo/workspace-theme/`, which reloads the page); the URL parameter wins over storage on every load, so the switch drops it first. |
| `look.css` | The look (glass, colour ground, Inter, orange), every class `ws-`, every property `--ws-`, scoped to `html[data-workspace-shell]`; strips the pane card around workspace pages. With a brand (`html[data-brand-kit]`) `--ws-accent` follows the brand's accent, `--ws-slate` (filled buttons) its primary and `--ws-focus` its focus colour; without one the orange stays. The demo's trigger (`[data-demo-shell-trigger]`) is restyled there (near-opaque, solid) so it reads on the glass. |
| `core/pages.ts` | Page ids (`#/workspace/<page>`), level 1 and level 2. |
| `core/nav.ts` | Screens (original ids `chat`, `wissen` … → page ids), the sidebar's entries per role (`navFor`), active entry. |
| `core/shell-types.ts` | The backend's shapes the frame reads (`/me`, `/team`, `/insel`, `/personas`). |
| `queries/shell/` | The frame's reads and actions (`/workspace/me`, `personas`, `switch`, `team`, `insel`, `team/aufgabe`, `team/delegieren`). |
| `primitives/navigation.ts` | `useOpenWorkspacePage()`, `useCurrentWorkspacePage()` (from the active pane). |
| `primitives/insel-bus.ts` | `inselMelden()`: a short message in the island from anywhere. |
| `primitives/preview.ts` | `useIsWorkspacePreview()` / `useShouldRefresh()`: pages do not poll as miniatures. |
| `primitives/workplace.ts` | The workplace layout (`useWorkplaceLayout`, `setWorkspaceLayout('duo', 'chat')`), saved per person on this device. |
| `components/` | Shared presentation: `kugel.tsx` (sphere, `Marke` wordmark: in demo builds it follows the Branding Studio's app name and mark, so a brand shows its own name, not "Workspace"), `avatar.tsx`, `page-header.tsx` (`PageHeader`, `Kurztext`), `nav-icon.tsx`, `screen-sketch.tsx`; area folders belong to the pages. |
| `views/frame/` | The frame, loaded lazily by `Layout.tsx`: `sidebar.tsx` (wordmark on the left, the app's areas and the fold toggle on the right; folded, a thin rail with the logo and the way back, remembered in `macro:pref:workspace-sidebar:collapsed:v1`; level, mini desktops `stage-leiste.tsx` or `nav-links.tsx`, person footer), `index.tsx` (`WorkspaceMain`: phone header, team bar, workplace, intro; `WorkspaceMobileTabs`; `WorkspaceStartRedirect`), `team-leiste.tsx` (faces that do not fit as whole faces fold into a "+N" chip with an opaque list; beside the island the team's name gives way before any face does, so a wider window never shows fewer faces; takes `withIsland`, a plain boolean, because reading the `insel` prop builds a new island each time), `insel.tsx`, `screen-wechsler.tsx` (⌘K; it mounts into `[data-ws-frame]`, not `<body>`, so the demo button stays above it), `arbeitsplatz.tsx` (Focus/Duo/Free), `intro.tsx`, `mobil-nav.tsx`, `person-switch.tsx`, `more-areas.tsx` (the app's own views), `page-preview.tsx` (a page as an inert miniature). |
| `views/pages/` | One module per page, found by file name. |
| `route-views.tsx` | `workspace/:page`: the page in its scroll container (`data-workspace-page`), a note for a missing page, a `workspace.page` flow with the page id. The route and the `workspace` component are registered only while the flag is on (off, the path is not found). |
| `core/dashboard/` | The dashboard's program language (parser, evaluator, building blocks), shared with the demo backend. |
| `queries/<area>/` | Each area's reads and writes over `@service-storage/workspace`: `dashboard`, `brain`, `chat`, `work` (sandbox, cockpit, workshop, delivery notes), `it`. |
| `components/<area>/`, `views/<area>/` | Each area's presentation and composition: `dashboard`, `brain` (search, knowledge net, note preview, approvals), `chat` (rooms over the app's channels, assistant room), `work`, `it` (level 2). |
| `../../lib/service-clients/service-storage/workspace.ts` | The `/workspace` client over `SERVER_HOSTS['workspace-gateway']` (the gateway in `services/workspace-gateway`, the demo backend under `/dss/workspace` in demo builds); only query modules use it. |
| `../../demo/handlers/workspace/` | The demo backend: `core.ts` (profile, people, team, island, tools, demo fill and reset), one module per area, `lib/` (profiles and rights, the digital team, the brain with its bundled notes, sandbox scenes, workshop, delivery notes, dashboards, IT order and prices, `store.ts`). The first read fills a finished company once (`lib/demo-start.ts`); a reset leaves it empty. |
| `../../lib/i18n/locales/{en,de}/workspace-*.ts` | Texts per area; German addresses the user with the formal "Sie" (also the demo backend's German messages), and says "Ansicht", not "Screen". |

The demo person `max` is the IT admin (level 2 plus their own workplace); the
others are employees by their department. In demo builds, switch person from
the sidebar footer.

## Entry points

- `index.html`: while the shell is on (the same rules as `request.ts`, from
  `%VITE_*%` values and, in demo builds, the link or stored choice), the boot
  shell draws the shell's ground and sidebar instead of the app frame, so a
  load or a person switch never shows the plain frame. Keep its colours in
  step with `look.css`.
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
- `routes/shells.tsx`: while the shell is on, `AppPage` leaves index.html's
  boot shell up and `WorkspaceShellLook` dismisses it once the look applies.
- Demo: `demo/handlers/workspace/` answers the routes, its areas loaded only
  while the shell is on (`loadParts`);
  `demo/handlers/auth/workspace-agents.ts` adds the digital team to the
  viewer's team while the shell is on, and while it is off takes the team out
  and hides its direct messages and notifications. The world retains those
  conversations for the next switch back on the same team.

## Gotchas

- ⌘K / Ctrl+K opens the screen switcher wherever the workplace frame is
  shown with two or more screens (level-1 pages and the app's own views; the
  IT level has no workplace, so it keeps the app's command menu). It is
  captured on `window` before the app's command menu, but only while focus is
  not in a field (input, textarea, select, contenteditable, `role=textbox`) or
  an open dialog or menu; there the command menu keeps it.
- On phones `mobil-nav.tsx` marks the tab bar `data-mobile-dock-island`; the demo's trigger placement (`demo/ui/trigger-placement.ts`) sits above it. Keep the attribute.
- The demo backend's German is formal "Sie"; the dashboard texts, status lines and block labels also have an English layer (`handlers/workspace/lib/sprache.ts`, `lib/dashboard/englisch.ts`) chosen by the world language. Persona titles, island text and the company description are still German in the English world.
- The workplace layout is remembered per person on this device
  (`primitives/workplace.ts`); the frame and the sidebar each run
  `createWorkplace` and stay in step through `ANORDNUNG_EVENT`. A screen shown
  in a window keeps no miniature in the sidebar.
- Miniatures render real pages, inert and scaled; keep pages free of
  pane-only hooks or behind an error boundary, and skip polling with
  `useShouldRefresh()`. A query that reads on every mount (`staleTime: 0`)
  gives miniatures a staleTime (`PREVIEW_STALE_MS` in `queries/work`). The ⌘K
  carousel mounts real pages only for the front card and its neighbours.
- Chrome blurs (`ws-glass`: sidebar, team bar, tab bar, island); `ws-card` does
  not, so it is a dense fill. A popover inside the chrome's glass cannot blur
  the page (a second blur sees only its glass parent): give it a solid fill
  (`--ws-card-solid`) and `--ws-shadow-pop`, as `.ws-team-liste` does. Windows in the Free layout are opaque on purpose:
  they overlap and nothing blurs the one behind. Do not put `backdrop-filter`
  on a large surface.
- The island sits under every dimmed dialog, so an action taken in a dialog
  shows its result in the dialog too, not only through `inselMelden()`.
- Panels dropped below the island are centred on it; `stayInWindow` in
  `views/frame/insel.tsx` shifts them back inside the window through
  `--ws-insel-shift` (on phones the island sits off centre). Keep the variable
  in `.ws-insel-fallen`'s transform and in its keyframes.
- On phones `look.css` sets `--dock-inset-bottom` so the demo's corner button
  sits above the tab bar (`#ws-mobil-leiste`); keep it in step with the bar's
  height.
- "Switch person" (sidebar footer, phone person menu) is the demo's sign-in:
  it exists only in demo builds (`DEMO_MODE`).

## Checks

From `apps/web`:

- `bun run test -- src/lib/i18n src/demo/handlers/workspace src/features/workspace-shell`
- In a browser, with and without `?workspace-shell`: desktop 1440×900 light and
  dark, phone 390×844; the plain URL must show no shell surface.
