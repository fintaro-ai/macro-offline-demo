# Offline demo on the production base

Branch `demo/production-base`. Base: tag `v2026.11.25.1`, commit `37a040e044`
(apps/web 2.5.0, what macro.com served when this was made). The tree is the
production tag plus the demo layer; nothing from unreleased main or open pull
requests.

Why: the showcase branch (`demo/offline-showcase`) sits on upstream main
(`1fd1528be`, 28.11.2026, more than 50 unreleased commits past the tag) plus
252 open pull requests, so its UX differed from the original product.

## What was ported

- `apps/web/src/demo/**` from `origin/demo/offline-showcase` (runtime, router,
  store, GraphQL executor, Soup engine, handlers and seeds for every domain,
  Branding Studio, demo shell and guide, local AI), minus the OpenUI preview.
- The DEMO_MODE-guarded app patches of `src/demo/README.md`, applied by 3-way
  patch onto the production files (all applied cleanly), plus `ViewTour`
  (tours open on request only), the help menu's "Tour this view" and the demo
  controls in the phone's More menu.
- `.env.demo`, the `vite.base.ts`, `vitest.config.ts`, `tsconfig.json` and
  `vite-env.d.ts` demo hunks, the `demo` and `brandingStudio` English
  namespaces, `demo:openapi`, `tests/demo-e2e`, `scripts/flows.ts`.
- `generated/openapi-index.json` regenerated from production's service
  clients: 979 operations (the showcase had 1100). The GraphQL executor reads
  production's `static_assets/schema.graphql`.
- German: `de.ts` keeps our translations for every message that exists in the
  production English and drops the rest; 41 missing and 33 changed messages
  were translated (formal Sie); `bun run i18n:status` reports German up to date.
  Other languages are as in production, plus the two new English namespaces.

## Adapted to production

- Seat plans are Premium and Max (no Business tier, no annual prices).
- Model id `gemini38Flash`, MCP scope `owner_connections`, no
  `session-id-taken` module, local menu frames in the studio's components
  board, a local copy of the rocket icon (not in production's icon set).
- Task dependency fields, Drive share provenance, prepared email bodies,
  initiatives and tag sets do not exist in production's schema. Their demo
  handlers stay in place but answer nothing; the resolver check skips them
  (`graphql/newer-schema.ts`). Two tests that queried those fields use
  production fields instead.
- The `channels-calls-notifications` domain now also loads `settings`,
  `external` and `live`, which the showcase left unregistered.
- The default brand is "Original Macro", as on macro main: `bootBrand()`
  applies a kit only when one was picked in the Branding Studio, which, like
  the start dialog and the demo controls, needs `?demo-tools`.

## Not ported yet (on `origin/demo/offline-showcase`)

- Standalone offline HTML packaging: `scripts/offline-html/pack.cjs`, `boot.js`,
  `docs/demo/offline-document-file-acceptance.json`, the file-origin return
  URL handling, the `vite build --base ./` flow.
- OpenUI preview and Kira workshop artifacts: `apps/web/src/demo/openui/**`
  (needs `features/openui`, not in production).
- Synthetic mail changes in the app (`features/email-*`, prepared bodies) and
  the localized Home (`features/home/home-view.tsx`, `login-card` copy beyond
  the brand mark). The mail handlers are in `src/demo/handlers/email`.
- Studio and accessibility refinements that touch app files outside
  `src/demo` (theme labels, destructive action contrast, mobile top fade).
- `agent-fold` metadata defaults (needs a fold wasm older than production's).
- The single-sidebar pins patch (the single sidebar is not in production).
- Dependency additions (`react`, `@openuidev/*`) and the lexical patch.
- Screenshots in `docs/demo/screenshots` (they show the newer UI).

## Known gaps

- `GET /dss/slack/imports` is answered from its OpenAPI sample.
- German is incomplete where production hard-codes English (for example
  "All mail", "Add tags", the Home prompt heading).
- The other 19 languages lack the demo namespaces and fall back to English.
- Home and mail were not compared against the showcase pixel for pixel; the
  point of this branch is that they now are production's.
- Not re-verified here: `studio-e2e.ts`, `tests/demo-e2e/*` and the local AI
  (WebGPU) path.

## Checks run

- `tsc` (typescript-native): 0 errors.
- `bunx vitest run --project demo src/demo`: 18 files, 147 tests pass.
- `bunx vite build -c vite.config.ts --mode demo`: builds (about 70 s).
- `bun src/demo/scripts/flows.ts`: 72 steps (home, mail, documents, tasks,
  channels, agents, calendar, drive, companies, recent, search, settings,
  Branding Studio, an email thread, a document, a channel, onboarding) in
  de/en on desktop and phone: 0 external requests, 0 page errors, 0 console
  errors.

## Fidelity to macro.com (2.5.0+37a040e0)

Checked against the public welcome page and production's feature-flag code
(logged-in production was not visited).

- The demo forces on every `enable-*`, `USE_*` and `SHOW_*` flag by name
  (`src/demo/flags.ts`). Flags production declares off everywhere
  (`ENABLE_NAVIGATION_UNREAD_COUNTS`, `ENABLE_CRM_LISTS`, `SHOW_DATABASE_SQL`)
  and `enable-microsoft-signup` (production's login offers Google and email
  only) are now overridden to off, so the rail shows unread dots, not numbers.
- Without `?demo-tools` the brand, rail and help menu are production's: no
  kit, no Branding Studio entry and no demo item (`DEMO_TOOLS` in
  `src/demo/tools.ts`). What still differs is listed under "Plain demo versus
  macro main" in the README's Known gaps.
- Unknown without a login: which other unreleased flags (`onInDev`,
  `LOCAL_ONLY`) production has rolled out in PostHog; the demo shows them all.
