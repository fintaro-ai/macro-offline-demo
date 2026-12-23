# Aufgaben · Releases – grounding table

Profile: Fintaro fork feature in the offline demo (`fintaro-ai/macro-offline-demo`, `apps/web`), behind `DEMO_MODE && DEMO_TOOLS` (demo-ui skill: product changes not in main go behind one `defineFlag` tied to `DEMO_TOOLS`).
Names and data are examples from the seeded demo world.

| Planned element | Closest existing thing (path) | Status |
| --- | --- | --- |
| Tasks shell: rail, task nav panel, list header islands (filter, layout, sort/group, Neu, search) | `features/tasks-view/tasks-view.tsx`, `components/TasksHeader.tsx`, `components/TasksSidebar.tsx`; live demo screenshot the live demo | existing |
| Filter menu with AI field, Status … Projekt, Tags, Filter zurücksetzen | `features/tasks-view/filters/task-facets.ts` (`TASK_FACETS`), screenshot the live demo | existing |
| Filter entry „Release“ with OR submenu | modeled on Project facet (`task-facets.ts` id `project`, `task-project-options.tsx`) | new |
| „Nächste Version“ relative token | modeled on `TASK_VIEWER` `@viewer` token („Ich“, resolved at execution) in `task-facets.ts` | proposal |
| „Kein Release“ option | Jira backlog asks for “no version” (research); name avoids collision with hotkey `goToBacklog` „Zum Backlog (meine nicht begonnenen Aufgaben)“ (`features/hotkey-profiles/core/profiles.ts:477`, `locales/de.ts:10080`) | new |
| Group by „Release“ | `TaskGroupBy` in `features/tasks-view/types.ts`, `TASK_GROUP_OPTIONS` in `constants.ts` | new (option), existing (menu) |
| Group header with count | existing group header (`tasks-view/AGENTS.md` gotchas: pinned desktop header, 44px touch) | existing |
| Group header progress ring „9/16 erledigt“ + release date | none | new |
| Group header ⋯ menu (move open tasks, edit, mark released, PRs) | none in tasks; PR list exists in Reviews (`features/block-pr`, `features/reviews-view`); seed PR label `release-4.3` (`demo/seed/tasks-projects-databases/extras.ts:95`) | new / proposal (PR link) |
| Move dialog | `Dialog` from `@ui` (FE-67), solid neutral primary, ghost Cancel (G4) | new (content), existing (component) |
| Sidebar section „Releases“ | collapsible sections `projects` and `time` in TasksSidebar (`tasks-view/AGENTS.md`) | new |
| Version page as Board grouped by Status | `tasks-board.tsx`, existing saved view „Release 4.3 – Kanban“ (`demo/seed/tasks-projects-databases/views.ts:51`) | existing layout, new scope |
| Task detail property „Release“ + picker | `TaskPropertyControl` / property panel (`features/property`), Project picker pattern | new |
| Empty state | `EmptyStatePanel`, task illustration (tasks-view AGENTS) | existing |
| Loading | `Skeleton` at loaded height (FE-68) | existing |
| View-only | view-only badge (`TopBar`), shared saved views | existing |
| Error toast with retry | toasts, `docs/agent-guide/toasts.md` | existing |
| Phone filter drawer section | `TasksFilterDrawer.tsx`, `MobileListLayout`; footer: Clear all left, Save changes right (tasks-view AGENTS) | existing drawer, new section |
| Seed: versions 4.2.3 / 4.3 / 4.4 | release checklist DB select `RELEASES` (`demo/seed/tasks-projects-databases/databases.ts:507`), project „Release 4.3 „Gletscher““ (`work.ts:90`) | existing data, new property |

Boards (`mockups/png/`): d1-filter, d2-group, d3a-version-menu, d3b-move-dialog, d4-sidebar, d5-detail, d6-states, d7-dark, p1-filter, p2-group, n1-notes.
