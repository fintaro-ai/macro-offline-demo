# Workspace gateway

The backend of the workspace shell's `/workspace` API, as a separate service
next to Macro. Macro's backend stays unchanged: the gateway checks the caller's
Macro session, keeps its own small store and calls Macro's existing APIs
(team, direct messages, messages) as the caller. The contract is
[`docs/design/workspace-api.md`](../../docs/design/workspace-api.md).

## What is built

| Group (spec) | Routes | State |
| --- | --- | --- |
| A: own store + Macro | 19 | Implemented with access rules, ported from the demo backend |
| B: brain | 8 | Routes, access checks, per-route schemas; `BrainPort` answers 503 |
| C: SyncLogin | 3 | Routes, IT check, rights-state schema; `SyncLoginPort` answers 503 |
| D: Paperclip | 19 | Routes, access checks, per-route schemas and island rules; `PaperclipPort` answers 503 (team bar and island answer without agents) |
| E: sandbox control | 2 | Routes, access checks incl. approval right, schema; `SandboxPort` answers 503 |
| F: demo-only | 4 | Not implemented (404): personas, switch, demo fill and reset |

Without an adapter a B–E route answers `503 { "error": "<system> ist nicht
angebunden" }` after its access check, except the frame's two reads: without
Paperclip, `GET /team` answers the caller's Macro team (people the directory
knows) with `agenten: []` and `firmaEingerichtet: false`, and `GET /insel` an
island at rest (`firma: false`, nothing running or waiting); the same while
the Paperclip adapter answers 501 for them. Their spans
(`workspace.team`, `workspace.island`) record `workspace.paperclip`. Agent
teammates are ordinary `macro|…` users and `/auth/team` has no agent flag:
only the directory keeps them out of the team bar, so it holds people only. With `<SYSTEM>_API_URL` set, the HTTP
adapter skeleton is used; its methods answer 501 until they are written.

Every route resolves the person first: 401 without a valid human Macro
session, 403 `{ "error": "Kein Arbeitsplatz-Profil" }` for a Macro user the
directory does not know (the shell then stays on Macro Home).

Group B–E bodies are parsed with one zod schema per route
(`src/domain/commands.ts`): unknown keys are stripped, the spec's limits
are enforced, and the ports receive the parsed types. The gateway decides
what it can before asking a system: `POST /insel` answers 403 for approving
without `darfSandboxFreigeben` or closing a request when not IT, 400 for an
unknown action or empty text; `POST /sandbox` answers 400 for approving
without `darfSandboxFreigeben`.

Differences from the demo backend, as the spec asks: malformed or non-object
JSON answers 400 on every route; an unknown dashboard tool answers 404; an
unknown proposal action answers 400.

Limits: request bodies up to 256 KB (4 MB for `POST /lieferscheine`), 413
above; Macro and the external systems get 5 s, then the route answers 502.
Span fields carry the directory's opaque person id, never the Macro user id
(an email).

Group A specifics:

- `POST /team/aufgabe` checks the colleague against the caller's Macro team
  (`GET /auth/team`), then posts `📌 Aufgabe für Sie: …` with
  `POST /dss/channels/get_or_create_dm` and `POST /dss/messages/channel/<id>`
  using the caller's own session.
- Dashboards use the shell's program language (`core/dashboard/program.ts`);
  building is rule-based (`ki: false`, `quelle: 'demo'`).
- `POST /it/bestellung` with `{ weiter: true }` (advance the order by hand)
  works only with `ENVIRONMENT=local`; elsewhere it answers 400.
- Delivery notes: entry by hand, correction and booking with the shell's match
  rule. Purchase orders come from the tenant store key
  `lieferscheine-bestellungen` until an ERP is connected; there are no example
  notes; a photo answers 422 (no vision model).
- `GET /manufaktur/seite` answers `firma: false` while Paperclip is not
  connected.

Running it next to a self-hosted instance (image, compose, Kubernetes,
seeding, web build, smoke test): [docs/self-hosted.md](docs/self-hosted.md).

## Run it locally

From this directory (dependencies resolve from the repository root's
`node_modules`; run `bun install` at the root once):

```sh
ENVIRONMENT=local PORT=8093 MACRO_API_URL=https://localhost:8090 DATABASE_PATH=./workspace.sqlite bun run start
curl http://localhost:8093/health
```

Port 8093 is the web app's local entry for the gateway (8080 is the auth
service's locally).

`MACRO_API_URL` is the origin that serves Macro's auth service under `/auth`
and the document storage service under `/dss` (the local proxy, or the
gateway host remotely).

| Variable | Required | Meaning |
| --- | --- | --- |
| `ENVIRONMENT` | yes | `local`, `dev` or `prod`; outside `local` every URL must be https |
| `PORT` | no (8080) | Listen port |
| `MACRO_API_URL` | yes | Macro gateway origin |
| `DATABASE_PATH` | yes | SQLite file of the store |
| `BRAIN_API_URL`, `BRAIN_API_TOKEN` | no; token required with the URL | Brain adapter |
| `SYNCLOGIN_API_URL`, `SYNCLOGIN_API_TOKEN` | no; token required with the URL | SyncLogin adapter |
| `PAPERCLIP_API_URL`, `PAPERCLIP_API_TOKEN` | no; token required with the URL | Paperclip adapter |
| `SANDBOX_API_URL`, `SANDBOX_API_TOKEN` | no; token required with the URL | Sandbox control adapter |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | no | Trace export; without it spans stay local |
| `OTEL_DEPLOYMENT_ENVIRONMENT` | outside `local` | Trace resource environment (`local` only defaults locally) |

### Seed people

Until SyncLogin is connected, an admin maps Macro users to workspace people:

```sh
DATABASE_PATH=./workspace.sqlite bun run seed-people people.json
```

```json
{
  "people": [
    {
      "macroUserId": "macro|someone@example.com",
      "tenant": "acme",
      "personId": "someone",
      "name": null,
      "vorname": null,
      "titel": "Einkauf",
      "abteilung": "Office / Verwaltung",
      "rolle": "mitarbeiter",
      "gruppen": ["office", "alle"],
      "rechtegruppen": ["mitarbeitende", "einkauf"],
      "farbe": "#2f6db3"
    }
  ],
  "dataAreas": { "acme": [{ "id": "projekt-x", "label": "Projekt X", "art": "projekt" }] }
}
```

A Macro user without an entry gets 403 `Kein Arbeitsplatz-Profil` on every
route. `personId` is opaque: store keys and span fields use it, so the
directory refuses an email or a Macro user id there.

### Tests

```sh
bun test           # fake Macro over real HTTP, in-memory SQLite
bun run check      # tsc on src
```

## Not done yet / for the owners

**Deployment and infrastructure are done by people** (agents never deploy),
following [`docs/guides/new-service.md`](../../docs/guides/new-service.md):

- Gateway route (`GatewayService` + priority, `ServiceTargetGroup`), a Pulumi
  stack or the Kubernetes platform definition, `.github/services-config.json`,
  Doppler project and secrets (`*_API_TOKEN`), local compose entry.
- Persistent storage: SQLite needs a durable volume; an ephemeral task loses
  the store. Decide between a volume and moving the store to Postgres.
- Config: the base URLs (`MACRO_API_URL`, `*_API_URL`) are plain env vars in
  this reference. Once registered, stable URLs follow
  `.agents/rules/config-and-service-urls.md` (typed URLs, `OVERRIDE_*` only),
  and every key goes into Doppler.
- Agent templates: the setup suggestion's keywords
  (`src/domain/it-setup.ts`) are a copy of the demo's templates; share one
  template catalogue once setup runs against Paperclip.
- Dockerfile: it writes the package token into `.bunfig.toml` in a layer,
  the same pattern as `lexical-service`; move to a build secret together.
- Root `package.json` workspaces and `bun.lock`: add the service when it is
  registered. `docker/workspace-gateway.Dockerfile` assumes the root install.

**Frontend base URL.** The shell calls `SERVER_HOSTS['workspace-gateway']`
(`apps/web/src/lib/core/constant/servers.ts`): `<gateway host>/workspace`
hosted, `<origin>/workspace` in `same-origin` bundles (self-hosted, local
stack), `http://localhost:8093/workspace` for `VITE_LOCAL_SERVERS`, and
`/dss/workspace` in the demo. The server keeps its `/workspace` prefix, so
proxies forward the path unstripped. The gateway answers no CORS, so it must
share the app's origin: the localhost entry (`VITE_LOCAL_SERVERS=workspace-gateway`)
is cross-origin from the dev server and fails in the browser; only a
same-origin proxy route works. At registration, per
`.agents/rules/config-and-service-urls.md`: a typed URL crate in
`crates/platform/service_urls/` with these values, the same URL in
`infra/packages/shared/src/service_urls.ts` (no Rust or infra code calls the
gateway yet, so neither exists), the hosted `GatewayService` route, and a
`/workspace` route in the local stack's proxy inventory.

**Live updates.** None are pushed. The shell polls the island every 12 s, the
sandbox wall every 5 s and the cockpit every 15 s while visible (spec
question 9).

**Open questions from the spec** (each adapter TODO names its number):

1. Base URL: own host or an existing one.
2. Agents: Paperclip or Macro agent teammates as source of truth; id linking.
3. Posting into Macro rooms as the person and as an agent (the gateway uses
   the forwarded user session for the person today).
4. Which id is `Persona.id` (SyncLogin subject or Macro user id); store keys
   use it.
5. SyncLogin write access for data-area groups; conflict rules.
6. Brain filtering by person; withdrawing own proposals.
7. Which systems answer the business dashboard tools (`pipeline`,
   `rechnungen_offen`, …); they answer 503 here.
8. Sandbox views (live, screenshot, Macro's agent screen viewer).
9. Polling or push.
10. Language model for assistant, dashboard building, CEO agent, setup
    suggestion.
11. Server-side verification of the hardware-key confirmation.
12. Server order: real vendor order or a record in the gateway.
13. ERP for purchase orders and goods receipt; vision model for photos.
14. Whether `DELETE /it/einrichten` exists outside the demo.

Also open here: `/auth/team` lists members without an agent flag, so a task
can be sent to an agent teammate on the team.
