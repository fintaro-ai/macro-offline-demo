# workspace-gateway

Status: reference implementation, not registered for deployment (see README,
"Not done yet").

## What it is

Workspace shell: the separate Bun + Hono service that serves the shell's
`/workspace` API ([spec](../../docs/design/workspace-api.md)) next to Macro,
without touching Macro's backend. It keeps a small SQLite store and calls
Macro's existing APIs with the caller's own session.

## How it works

Request → `app.ts` session middleware (forwards cookie / `Authorization` to
Macro's `GET /auth/user/legacy_user_permissions`; agents and unknown sessions
get 401) → person from the `PersonDirectory` (SQLite now, SyncLogin later;
no entry: 403 `Kein Arbeitsplatz-Profil`) →
rights from the tenant's rights state → route checks its access rule → own
store, Macro, or an external system's port.

## Start here

- `src/app.ts`: middleware, route registration, error mapping.
- `src/identity/caller.ts`: person resolution and `requireScreens` / `requireIt` / `requireRight`.
- `src/routes/connected.ts`: every group B–E route; `src/ports/*`: one port per external system.
- `test/harness.ts`: fake Macro (real HTTP) and seeded directory used by all tests.
- `docs/self-hosted.md`: operator guide for running it next to a self-hosted instance.

## Scope

- Owns: the spec's group A (19 routes) on its own store and Macro APIs;
  access checks and a zod schema per route (spec limits, unknown keys
  stripped; `src/domain/commands.ts` for B–E) for all 51 non-demo routes.
- Not here: brain, SyncLogin, Paperclip, sandbox control (their teams; ports
  answer 503 until an adapter exists, except `GET /team` and `GET /insel`,
  which answer without agents); group F demo routes (deliberately absent).
- `GET /team` composes: colleagues from Macro's team and the directory here,
  agents from `PaperclipPort.teamAgents`.

## Recipes

- Connect a system: implement its `Http*` adapter in `src/ports/<system>.ts`
  (each method has a TODO naming the spec's open question), set `<SYSTEM>_API_URL`.
- Add a route: access rule from the spec → zod body via `parseBody` /
  `jsonObject` → register in the module of its group → happy, 401 and 403 tests.
- Add a store table: append to `MIGRATIONS` in `src/store/database.ts`; never edit a shipped one.

## Checks

- From this directory: `bun test`, `bun run check` (tsc on `src`).
- Biome as CI runs it: `(\cd apps/web && bunx --bun @biomejs/biome ci --error-on-warnings <files>)`.

## Gotchas

- Pure logic is imported from the shell by relative path when it has no app
  imports (`core/dashboard/program.ts`, `components/work/model/*`, the
  `queries/*/types.ts` wire types); demo-backend logic is copied with a note,
  because it reads the demo store. Keep both sides in step.
- Not in the root `package.json` workspaces yet: `hono`, `zod`, `ts-pattern`
  and `@macro-inc/observability` resolve from the root `node_modules`.
- `tsconfig.json` checks `src` only, like `lexical-service` (`Response.json()`
  is `unknown` in tests).
- Register `/workspace/brain/vorschlaege` before `/workspace/brain/:tool`.
- The web app reaches it as `SERVER_HOSTS['workspace-gateway']`
  (`<origin>/workspace`); proxies must keep the `/workspace` prefix, and it
  must share the app's origin (no CORS).
- Span fields hold the directory's opaque `personId`, never the Macro user id
  (an email); `test/telemetry.test.ts` checks it.
- Never deploy; registration is a person's job (`docs/guides/new-service.md`).

## Related

- Rules: `.agents/rules/config-and-service-urls.md`, `.agents/rules/observability.md` · Docs: `docs/design/workspace-api.md`
