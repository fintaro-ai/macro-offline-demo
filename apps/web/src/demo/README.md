# Offline demo (`src/demo`)

A build of the web app that needs no backend: every request the app makes is
answered inside the page from a seeded, persisted world (Alpenblick Software
GmbH in Vienna, signed in as Lena Hofer), in German and English. Nothing
leaves the browser. Demo builds set `VITE_DEMO_MODE=true`; other builds
import an empty module instead and carry no demo code.

This file is the contract for everyone who adds a domain (documents, mail,
channels, tasks, CRM, calendar, AI, …) to the demo.

## Run it

```sh
cd apps/web
# Dev server (http, port 3005). Open http://localhost:3005/ (routes are in the hash: #/home).
VITE_DEMO_MODE=true VITE_DISABLE_BROWSER_TURSO_CACHE=true MACRO_DEV_HTTPS=false \
  bunx vite -c vite.config.ts --port 3005 --strictPort

# Production demo build (reads .env.demo) into dist/ (about 1.5 min, 385 MB
# with source maps). Its base is /app: serve a folder whose app/ is the build.
bunx vite build -c vite.config.ts --mode demo
mkdir -p /tmp/demo-serve && ln -sfn "$PWD/dist" /tmp/demo-serve/app
python3 -m http.server 3006 -d /tmp/demo-serve   # http://localhost:3006/app/

# Static host build (GitHub Pages, any folder of any web server): relative
# base, no source maps, then .nojekyll, 404.html and the size checks.
# docs/demo/HOSTING.md has the hosting side.
bun run demo:pages                       # dist/ and ../../site (275 MB)
node ../../scripts/demo-pages/serve.mjs ../../site --base=/macro-offline-demo/ --port=4173

# Smoke check: JSON report on stdout, screenshots in --out
bun src/demo/scripts/smoke.ts http://localhost:3005/ \
  --routes=/home,/settings/account --viewport=desktop --locale=de \
  --out=/tmp/demo-shots --json=/tmp/demo-report.json [--start=onboarding] [--reset] [--strict]

# Regenerate the OpenAPI index after a service spec changes
bun run demo:openapi
```

The demo needs what `bun run dev` needs (dependencies, WASM packages).
`smoke.ts` uses the first Playwright whose Chromium is installed
(`PLAYWRIGHT_MODULE` picks one). For the full offline file, build the production demo with a relative base
after its WASM packages are present, then run the packager from the repository
root. It uses the checkout's installed `esbuild`, `acorn` and `es-module-lexer`.

```sh
(cd apps/web && bunx vite build --mode demo --base ./)
MACRO_DEPS="$PWD" node scripts/offline-html/pack.cjs apps/web/dist Macro-Offline.html
```

Double-click `Macro-Offline.html` to use the full client with the synthetic
demo workspace. The adjacent `.report.json` records the bundled entry,
module, worker and asset counts.

### OpenUI preview

In a demo build, open **OpenUI** in the sidebar or visit `#/openui-preview`.
The official OpenUI renderer uses Macro's `macro-openui-v1` catalog, validation
and lifecycle controller. The Alpenblick project overview, editable note and review
button use only in-memory state. Reopening the preview starts with the seeded
data. The normal demo route uses the selected demo language.

Run `bun run demo:openui:file` from `apps/web` to produce
`dist-openui/openui-preview.html`. Double-click the file for the same preview
in German; `?demo-locale=en` selects English. The HTML embeds its JavaScript and
CSS and applies a policy that forbids all network connections. This build covers
the OpenUI preview. For the full client, use the production build and packaging command above.

The Workshop chat opens KO-PILOT-01, a labeled synthetic conversation from Kira
CoWork (source document 01a22935-dd25-7575-984c-55a24a470446). Its prepared
proposal is a fixture. Save it explicitly to store the OpenUI definition,
document ID and version 1 in this browser for the current demo language.
Open it again from Saved artifacts. In the downloaded file the artifact also
has a local hash link for reload and a second tab. Use the same browser profile
and the same file path. Browser storage restrictions are reported on screen.
The separate Alpenblick form remains transient and resets on reload.

### URL parameters (read before the hash, removed once applied)

| Parameter | Effect |
| --- | --- |
| `?demo-reset` | Reseeds every world, clears the app's storage, signs in as Lena. |
| `?demo-start=signed-in` | Clean app, signed in as Lena (the default). |
| `?demo-start=onboarding` | Clean app, signed in as the new hire Clara Neumann (`tutorialComplete: false`): the real onboarding runs. |
| `?demo-start=signed-out` | Clean app, signed out: the real welcome and login pages. Any six-digit code signs in (`000000` shows the wrong-code error); Google/Microsoft sign in Lena, sign-up starts Clara's onboarding. |
| `?demo-locale=de\|en` | Loads that locale's world and interface language. |
| `?demo-fast` | No simulated latency or scripted delays (stays in the URL). Tests use it. |
| `?demo-frame=phone\|tablet` | Only inside an iframe: the app answers pointer and hover media queries as a touch device, so it takes the phone or tablet layout (the Branding Studio's device frames, `studio/frame.ts`; stays in the URL). |
| `?demo-shell` | Shows the demo shell (start dialog, demo controls, guide) under automation, where it is hidden so other suites see the plain app (stays in the URL). |
| `?demo-clean` | Hides the demo shell, for screenshots (stays in the URL). |
| `?demo-sim` | Only inside an iframe: marks a booking simulator frame, which joins the simulator's store bridge (`booking/bridge.ts`; stays in the URL). |
| `?demo-scheme=light\|dark`, `?demo-tz=<zone>` | Only inside an iframe: the frame's color scheme and default time zone, independent of the parent page (`booking/frame-env.ts`; stay in the URL). |

## How it works

`src/index.tsx` imports `@app/demo-install` first. `vite.base.ts` aliases it
to `install.ts` in demo builds and `noop.ts` otherwise. The installer, before
any app module runs: applies URL parameters and pending wipes, sets the login
and language hints from `localStorage['macro-demo:meta']`, replaces `fetch`,
`XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `window.open`
(and the `location` of windows it opens empty), media `src` setters, link
clicks, form posts and script navigations (`location.href = …`, through the
Navigation API) (`runtime/network.ts`, `runtime/media.ts`),
and exposes `window.__MACRO_DEMO__`. It then loads every domain
(`handlers/*/index.ts`) and seed (`seed/*.ts`) with `import.meta.glob` and
loads the world. Every route waits for that (`store.ready`).

Every service resolves to `https://demo.invalid/<prefix>` (`servers.ts`):
`auth`, `dss`, `email`, `calendar`, `cognition`, `notification`, `contacts`,
`scheduled-action`, `agent-harness`, `preview`, `agent-git`, `unfurl`,
`image-proxy`, `static-file`, `pdf-service`, `sync`; sockets are
`wss://demo.invalid/connection-gateway`, `/websocket-service`, `/sync` and
`/dss/items/soup/graphql/ws`. A request to `demo.invalid` is answered by the
router: a file source, else a registered route, else a sample of its OpenAPI
response schema, else `404 {error: 'demo_unhandled'}`. Same-origin, `data:`
and `blob:` URLs go to the network as usual; any other host gets a stub
(`defineExternalRoutes`) or a 404, never the network. A Content-Security-Policy
in demo HTML (`vite-plugin.ts`) blocks whatever would slip past.

Everything the demo could not answer properly is recorded in
`window.__MACRO_DEMO__.unhandled` (kinds `openapi-fallback`, `not-found`,
`external`, `socket`, `graphql-default`, `graphql-error`, `blocked-navigation`,
`handler-error`) and logged once as `[demo] unhandled`. That list is a domain's
to-do list.

## Adding a domain

Create `src/demo/handlers/<domain>/index.ts` (and `src/demo/seed/<domain>.ts`).
Nothing shared needs editing: both folders are loaded by glob. A domain module
may import app modules (types, mappers); keep it free of side effects beyond
registering.

### Routes

```ts
import { defineRoutes } from '../../runtime/router';
import { json, noContent, status } from '../../runtime/reply';

defineRoutes('dss', (r) => {
  r.get('/documents/:id', (ctx) => {
    const doc = ctx.store.table<DocumentRow>('documents').get(ctx.params.id ?? '');
    return doc ? toApi(doc) : status(404, { error: 'not found' });
  });
  r.post('/documents', async (ctx) => {
    const body = await ctx.json<CreateDocumentRequest>();
    const id = ctx.ids.fresh();
    ctx.store.table<DocumentRow>('documents').insert({ id, ...fromApi(body) });
    return { id };                      // plain values are JSON 200
  });
  r.delete('/documents/:id', () => noContent());
}, 'documents');                         // owner, shown when two domains collide
```

- Templates are relative to the service prefix: `/documents/:id`,
  `/items/:type/:id/*rest`. Static segments beat parameters.
- `ctx`: `service`, `method`, `url`, `path`, `params`, `query`, `headers`,
  `text()`, `json<T>()`, `formData()`, `arrayBuffer()`, `store`, `locale`,
  `now()`, `ids` (`ids.uuid('<domain>:<key>')`, `ids.fresh()`).
- Return a value (JSON 200), `undefined` (204), or a helper from
  `runtime/reply.ts`: `json(body, status?, headers?)`, `noContent()`,
  `status(code, body?)`, `text(body)`, `bytes(blob, contentType)`,
  `sse(iterable)` (strings, objects, `sseEvent(name, data)`), `ndjson(iterable)`,
  `redirect(location)`. Streams stop when the app aborts the request or
  closes its `EventSource`.
  Use `delay(ms)` from `runtime/timing.ts` for realism; `?demo-fast` skips it.
- A thrown error answers 500 and is recorded as `handler-error`.
- Two domains defining the same route throw at load. The boot placeholders
  (`handlers/boot`, `definePlaceholderRoutes`) are replaced silently by a
  domain's own route: take them over.
- `answerFromOpenApi(ctx.service, ctx.method, ctx.path)` (`runtime/openapi.ts`)
  returns the schema sample on purpose, unrecorded.
- Navigations the app takes from a response (checkout, OAuth
  `authorization_url`, connector `openUrl`) must stay in the page: answer with
  `demoAppUrl('/onboarding?step=plan')` or `toDemoAppUrl(successUrl)`
  (`runtime/app-url.ts`); the demo routes in the hash. A demo URL the app
  navigates to itself (`location.href = …/auth/login/sso?…`) is fetched from
  the router: answer it with `redirect(demoAppUrl(…))` and the page follows;
  a file answer opens beside the app; anything else, and every third-party
  destination, is blocked with a toast and recorded as `blocked-navigation`.

### Seeds and the store

```ts
import { registerSeed } from './registry';

registerSeed('documents', (world, ctx) => {
  const owner = ctx.people[0]!;                       // Lena
  world.tables.documents = {
    [ctx.ids.uuid('doc:okr-q1')]: {
      id: ctx.ids.uuid('doc:okr-q1'),
      name: ctx.text({ de: 'Q1-2027-OKRs', en: 'Q1 2027 OKRs' }),
      ownerId: owner.userId,
      updatedAt: ctx.at({ days: -1, hours: -3 }),
    },
  };
}, { version: 1 });
```

- Seeds run per locale in order `world` (0), `auth` (10), then the rest (100)
  by name. Ids come from `ctx.ids.uuid(key)` and are the same in both locales;
  text from `ctx.text({ de, en })`; times from `ctx.at(…)` as ISO strings
  (loading a world older than an hour shifts every ISO timestamp to now).
- Bump `version` when your seed's output changes; worlds made by another
  version are reseeded (visitors' changes are lost).
- The people, the team and the companies are in `seed/world.ts`
  (`DEMO_PEOPLE`, `DEMO_VIEWER` = Lena, `DEMO_NEW_HIRE` = Clara,
  `DEMO_TEAM`, `DEMO_COMPANIES`, `findDemoPerson`); user ids are
  `macro|<email>`, pictures are `data:` SVG initials. Shared tables: `users`,
  `teams`, `team_members`, `team_invites` (`handlers/auth/model.ts`), `people`,
  `companies`, `email_links`.
- In handlers: `ctx.store.table<Row>(name)` (`get`, `list(filter?)`, `insert`,
  `upsert`, `update(id, patch)`, `remove`, `count`) and `ctx.store.kv`
  (`get/set/delete`, keys `<domain>:<name>`). Every write emits a change event
  (`store.on(listener)`) and is saved (IndexedDB `macro-demo`, else
  localStorage, else memory) 300 ms later. Treat returned rows as read-only.
- `ctx.store.session` (`{ signedIn, userId }`); `currentUser(ctx)` in
  `handlers/auth/model.ts`.
- `registerLoadHook(store => …)` (`store/hooks.ts`) runs after every load.

### GraphQL

`POST /dss/items/soup/graphql` and the graphql-transport-ws socket run the
real schema (`static_assets/schema.graphql` + `graphql-client-schema.graphql`)
with graphql-js.

```ts
import { registerResolvers } from '../../graphql/resolvers';

registerResolvers({
  User: { favorites: (_source, args, ctx) => favoritesOf(ctx.store, ctx.viewerId) },
  Mutation: { setFavorite: (_source, args, ctx) => setFavorite(ctx, args) },
  GraphqlSoupDocument: { notifications: (source, args, ctx) => … },
}, 'favorites');
```

- `Query`, `Mutation`, `Subscription` and `User` stand for the schema's
  `SoupQueryRoot`, `CompleteMutationRoot`, `CompleteSubscriptionRoot` and
  `GraphqlUser`; other types use their schema names.
- Return plain objects; abstract types need `__typename`. A field without a
  resolver reads the source's property (a function property is called with
  `(args, ctx, info)`); a field the source lacks answers an empty valid value
  (`null`, `[]`, `{}` with defaulted fields, first enum value) and is recorded
  as `graphql-default` when on a root or `GraphqlUser`.
- Resolvers for fields the schema does not have are reported as
  `graphql-error` (typos).
- Subscriptions: `publish(field, payload, matches?)` (`graphql/pubsub.ts`)
  reaches every open subscription of `field`;
  `registerSubscriptionSource(field, (args, ctx) => asyncIterable)` replaces it.
- `executeDemoDocument({ document, variables, operationName })` runs one of
  the app's generated documents (typed by it).

### Soup

`user.soup`, `user.groupSoup`, `user.soupEntity` and the REST endpoints
`POST /dss/items/soup`, `/items/soup/ast`, `/items/soup/ast/grouped` share one
engine (`graphql/soup/*`). REST requests are converted with the app's
`makeGraphqlSoupInput` and answered through its `Soup` document and
`mapGraphqlSoupPage`, so both paths always agree. A domain makes its
entities visible with:

```ts
import { registerSoupEntity } from '../../graphql/soup/entities';

registerSoupEntity('DOCUMENT', {
  filterKey: 'documentFilter',
  list: (ctx) => documentsVisibleTo(ctx.store, ctx.viewerId),  // GraphqlSoupDocument objects, trashed included
  literals: { fileType: (entity, value) => entity.fileType === value },
  sortValue: (entity, method) => (method === 'PROPERTY' ? … : undefined),
  groupKeys: (entity, groupBy) => (groupBy.field === 'PROJECT' ? [entity.projectId ?? ''] : []),
});
```

Entities are objects shaped like the schema's `GraphqlSoup*` type with
`__typename`, `id` and `entityType`. Shared literals (`id`, `owner`,
`projectId`, `nameContains`, dates, `notificationState`, …) work on the common
fields; unknown literals pass and are recorded. Opt-in types (`optIn: true`:
initiatives, CRM contacts, agent sessions, database rows) are excluded unless
their filter is present. Trashed entities (`deletedAt`) never match. Sorts:
`VIEWED_AT`, `CREATED_AT`, `UPDATED_AT`, `VIEWED_UPDATED`, `NAME`, and
`PROPERTY`/`NOTIFIED_AT` through `sortValue`; REST-only `touched_by_me` and
`frecency` read as `VIEWED_UPDATED`. Cursors are opaque and carry the input.

Every literal of the filter AST has a default evaluator per filter key
(`graphql/soup/literals.ts`, read from the `GraphqlSoup*` fields: email
senders and labels, channel types, call status, PR metadata, …); a mapper's
own `literals` win. Drive storage (`handlers/storage-drive-projects`) owns
the shared `documents` table's Drive fields, folders (`drive_folders`),
favorites and history: `favoritesOnly` and `isFavorited` read its favorites
for every type. The generic entity mutations (`renameEntities`,
`moveEntities`, `trashEntities`, `restoreEntities`,
`deleteEntitiesPermanently`, `duplicateEntities`,
`updateEntitySharePolicies`) dispatch by entity type: a domain answers them
for its own type with `registerEntityActions('CHAT', { rename, trash, … })`
(`handlers/storage-drive-projects/entity-actions.ts`); a type without
handlers answers unchanged and is recorded.

### Realtime

- `emitGateway({ type, data })` (`runtime/ws/gateway.ts`): a
  connection-gateway frame to every open socket (`system_status`,
  `user_picture_changed`, domain frames). The gateway answers `ping` with
  `pong` itself.
- `registerSocket(pathPrefix, (socket) => …)` (`runtime/realtime.ts`) serves
  another socket (e.g. `/sync`): `socket.onMessage`, `socket.send`,
  `socket.close`. Sockets without a handler open and stay silent (recorded).
- `scheduleDemoEvent(ms, fn)` (`runtime/timing.ts`) for scripted moments ("a
  colleague replied"); immediate under `?demo-fast`.

### Third-party hosts

```ts
defineExternalRoutes('api.github.com', (r) => {
  r.get('/repos/macro-inc/macro', () => ({ stargazers_count: 12_345 }));
});
```

### Large local files (AI models, media)

A page opened from a file cannot fetch the files next to it, so a domain
serves them under `https://demo.invalid/<prefix>/…` (`runtime/files.ts`):

- `registerFileSource(prefix, source)` with `directoryFileSource(handle)`,
  `fileListFileSource(files)` (`<input webkitdirectory>`) or
  `indexedDbFileSource(bucket)` (database `macro-demo-files`, kept by resets;
  `put`/`remove`), or any `{ get(path): Promise<Blob | undefined> }`.
- `pickDirectorySource(prefix)` asks for a folder (call it from a click) and
  remembers it; `restoreDirectorySource(prefix)` serves it again after a reload
  (`'granted' | 'prompt' | 'missing'`), `reconnectDirectorySource(prefix)`
  re-asks permission from a click.
- `hostedFileSource(folderUrl)` serves a folder a static host keeps beside the
  page (same origin only; it cannot be listed).
- `fetch(demoFileUrl(prefix, path))` then works with `Range` (206). Workers do
  not see the page's fetch: pass them `await demoFileObjectUrl(prefix, path)`.

The optional local AI (WebLLM on WebGPU, prefix `models`) uses these: see
`ai/README.md` for the model folder (`ai/scripts/fetch-model.ts`), the demo
controls section and how its answers reach the AI chat.

### Language and session

The content locale follows the interface language: German shows the German
world, every other language the English one. `PUT /auth/user/language` and a
team language change switch worlds (`switchDemoLocale`, a toast, a reload with
the same session); each world keeps its own changes. Sign-out stays in the
page (`/login`), as does SSO.

### Storage keys

Demo localStorage keys start with `macro-demo:` and IndexedDB databases with
`macro-demo`; resets and starts keep them and clear everything else.

## `window.__MACRO_DEMO__` (API version 1)

The e2e suite depends on these; add members freely, never change one
incompatibly without bumping `version` (`runtime/api.ts`).

| Member | |
| --- | --- |
| `version` | `1` |
| `ready`, `isReady` | Store loaded and every domain registered. |
| `store`, `locale`, `session` | The loaded world, its locale (`de`/`en`), `{ signedIn, userId }`. |
| `unhandled`, `clearUnhandled()` | Recorded gaps: `{ kind, method, key, example, count, detail? }`. |
| `activity()`, `idle(quietMs?, timeoutMs?)` | Demo requests in flight / answered; resolves `true` once quiet. |
| `reset(locale?)`, `start(flow)`, `switchLocale(locale)` | Reload into a fresh world, a start flow, the other world. |
| `emit(frame)`, `publish(field, payload)` | Push a gateway frame / a GraphQL subscription payload. |
| `routes()`, `fileSources()`, `flush()` | Registered routes, file prefixes; save now. |

## Demo shell

`ui/` and `guide/` draw the demo's own controls over every page, loaded
lazily beside the router's root frame (`ui/mount.tsx`):

- **Start dialog** (`ui/start-dialog.tsx`): language, how to start (the
  workspace as Lena, the onboarding as Clara, the sign-in page) and the brand
  (the Branding Studio's Kira proposals and Original Macro, through
  `studio/engine`). It greets a visitor's first load once
  (`localStorage['macro-demo:shell']`); a page opened with `?demo-start`,
  `?demo-reset` or `?demo-locale` counts as started. „Demo-Daten
  zurücksetzen“ clears it again.
- **Demo controls** (`ui/panel.tsx`): an island at the bottom left on desktop
  (clear of the rail), a row in the More menu on phones: language, brand,
  guided tour, live events, restart, onboarding, sign-in page, reset, „Über
  diese Demo“.
- **Demo-Leitfaden** (`guide/`): twelve chapters (`guide/chapters.ts`).
  „Zeigen“ navigates and points at the chapter's controls with the app's
  Tour primitive and the targets the view tours register; the view's own
  tour waits meanwhile. A chapter opens its item (the #vertrieb channel, the
  Donautal email) when a domain lists it in Soup (`guide/focus.ts`).
- **Über diese Demo** (`ui/about-dialog.tsx`): app version, upstream commit
  and integrated pull requests from `assets/demo-shell/about.json`
  (regenerate with `bun src/demo/ui/scripts/build-about.ts --inventory=<dir>`;
  without the inventory it shows them as pending), every feature flag with
  its demo value, the backend's routes and gaps.

Domains extend it through `ui/extensions.ts`, which imports no UI and is safe
to import from handler modules:

```ts
import { registerDemoLiveEvent, registerDemoPanelSection } from '../../ui/extensions';

// A section of the demo controls (desktop popover and phone sheet alike).
registerDemoPanelSection({ id: 'local-ai', order: 600, render: () => <LocalAiSection compact /> });

// A live event. `message`, `email` and `task` take over the built-in slots (a
// colleague writes, an email arrives, a task is assigned); a slot no domain
// fills shows as unavailable. Resolve with a route to offer the result.
registerDemoLiveEvent({
  id: 'channels:sophie-posts',
  kind: 'message',
  label: () => t('demo.liveMessage'),
  run: async () => ({ route: `/channels/${channelId}` }),
});
```

`requestDemoShell('panel' | 'guide' | 'about' | 'start')` (`ui/visibility.ts`)
opens a surface from anywhere. The shell is hidden under automation
(`navigator.webdriver`) unless the page has `?demo-shell`, and always with
`?demo-clean`.

## Booking links (`handlers/calendar-contacts-crm/scheduling/`)

- `routes.ts` answers `/calendar/scheduling/…` for the host (settings,
  bookings, approve, cancel, attendance) and the public page (slots, book,
  receipt, reschedule, cancel). `availability.ts` is the pure slot
  calculation: weekly windows and dated exceptions, buffers, notice, booking
  window, the daily limit counted from bookings, collective links needing
  every host and round robin one (the least-booked free host gets the
  booking). `holidays.ts` adds Austrian and German (Berlin) public holidays
  to schedules by their zone.
- A guest's booking, move or cancellation lands on the signed-in host's
  calendar and marks the scheduling and calendar queries stale
  (`booking/refresh.ts`), so open host views show it without a reload.
- The seed (`seed/calendar-contacts-crm/scheduling.ts`) has personal and
  team links, Vienna and Berlin schedules, hand-written bookings in every
  state and a deterministic history of twelve weeks plus the running week up
  to yesterday (`scheduling-history.ts`), so Insights' last seven days are
  never nearly empty.

## Booking simulator and calendar connections (`booking/`)

- **Calendar connections** (`booking/connections/`): Settings → Calendar's
  own Connect account flow for Google and Microsoft Outlook. `POST
  /auth/link/*` (`handlers/auth/integrations.ts`) answers with
  `#/demo-sign-in?link_id=…`, a simulated sign-in marked as a demo, with
  neutral icons and provider names only. Allow completes the link through
  `/inbox-link-callback`; `POST /email/init`
  (`handlers/calendar-connections`) then imports the account's calendars and
  events (`connections/accounts.ts`), whose busy times leave the booking
  slots. Sync now applies the provider's scripted later changes. Turning the
  calendar off (`DELETE /email/links/:id/calendar`) or removing the link
  removes what the account brought. A turned-off calendar keeps its inbox row
  with Connect calendar; the app names that account in the sign-in address
  (`login_hint`), which loads the page anew, so the sign-in page waits for
  the world and `POST /auth/link/*` saves the pending link before it answers.
- **Sync log**: a demo controls section (`connections/sync-log-section.tsx`)
  lists connected accounts with Sync now, and the log (connected, N
  imported, changes synced, conflicts, disconnected), kept in kv
  `booking:sync-log`.
- **Booking page simulator** (`booking/simulator/`, `#/booking-simulator`,
  linked from the sync log when `?demo-tools` is set): the real public
  booking page in phone, tablet and desktop iframes, with variants
  (individual, team round robin, customer portal with a company's brand
  kit), event type, language, light/dark, brand kit and guest time zone.
  Frames have their own store; `booking/bridge.ts` mirrors writes between
  them and the page over a `BroadcastChannel`, so a booking made in a frame
  shows in the host panel and the calendar at once.
- **Simulator frames**: they load one after the other, each once the one
  before has posted that it is loaded (`booking/frame-ready.ts`); three
  copies of the app at once ask for more files than a browser gives one
  page. A loaded frame keeps its address: another variant or event type
  reaches it as a message, which it follows through the app's router
  (`booking/frame-path.ts`); only the color scheme, the time zone and Reload
  frames load them again. A frame never adds a history entry
  (`booking/frame-env.ts`): frames share the page's history, and the app's
  router goes back by a count of entries that is only right for one
  document.

## Smoke check and e2e suite

`scripts/smoke.ts` prints `{ baseUrl, viewport, locale, start, boot, routes[],
externalRequests, strayRequests, failedRequests, unhandled, consoleErrors,
pageErrors, finalUrl, screenshot }`; `boot` and each `routes[]` entry carry
the same fields for that step plus `settled` and `durationMs`. Every request
that would leave the page is aborted and listed; `strayRequests` are
same-origin requests outside the folder of the base URL (another site, on a
shared static host), `failedRequests` same-origin answers of 400 and above. The suite imports `loadPlaywright`, `openDemoContext`,
`demoUrl`, `waitForDemo`, `waitForQuiet`, `visitRoute` and `runSmoke`.
`bun src/demo/studio/e2e/studio-e2e.ts <url>` drives every Branding Studio
section and control on the same helpers, on desktop and phone, in DE and EN.
Domain specs live in `tests/demo-e2e/<domain>.spec.ts`, Bun scripts on the
same helpers: `bun tests/demo-e2e/demo-shell.spec.ts <url>` drives the demo
shell, `bun tests/demo-e2e/static-hosting.spec.ts <site URL> [--models]` a
packed static site (every route as a deep link and after a reload, the host's
`404.html`, navigations to `/app/…`, the hosted model folder), and
`bun tests/demo-e2e/booking-flows.spec.ts <url>` the booking links as host and
guest (desktop and phone, DE and EN).
`bun tests/demo-e2e/booking-simulator-sync.spec.ts <url> [--viewport=desktop|phone]
[--locale=de|en]` connects, syncs, disconnects and reconnects the calendar
accounts and drives the booking simulator; it opens four copies of the app,
so run one viewport and language at a time. A step whose page runs out of
memory starts again on a new page, up to three times; the report lists those
steps under `pageCrashes`.

## App patches (each guarded by `DEMO_MODE`)

| File | Change |
| --- | --- |
| `src/index.tsx` | First import `@app/demo-install`. |
| `vite.base.ts`, `tsconfig.json` | `@app/demo-install` alias (`install.ts` / `noop.ts`); demo HTML plugin (CSP, no gateway preconnect). |
| `vite.base.ts`, `src/vite-env.d.ts` | Demo builds only: `VITE_DEMO_BASE` (the base, `./` for static hosts; default `/app`), `VITE_DEMO_SOURCEMAP=false`, `VITE_DEMO_MODELS_URL`. |
| `src/vite-env.d.ts`, `.env.demo` | `VITE_DEMO_MODE`; the demo build's env. |
| `src/lib/core/constant/servers.ts` | Demo hosts for every service and the sync service. |
| `src/lib/core/constant/featureFlags.ts` | `defineFlag` takes its value from `flags.ts`. |
| `src/lib/analytics/analytics.ts`, `src/observability/browser.ts` | No analytics providers, no telemetry export. |
| `src/lib/constants/routerBase.ts`, `src/routes/Root.tsx`, `src/routes/app-router-view.tsx`, `src/components/app/SessionExpiredRedirect.tsx` | Hash routing with base `/`, as in the desktop app. |
| `src/lib/core/auth/logout.ts` | Sign-out stays in the page, as in the desktop app. |
| `src/features/auth/useSsoLogin.ts` | SSO returns in the page with a demo session code. |
| `package.json` | `demo:openapi` regenerates `generated/openapi-index.json`. |
| `src/lib/i18n/i18n.ts`, `src/lib/core/signal/tabTitle.ts`, `src/lib/utils/favicon.ts` | The applied Branding Studio kit's name and mark instead of "Macro" (`studio/engine/identity.ts`); every `t()` message, the sign-in page's included. |
| `vite.base.ts` | `demoBrandAssets()` (`studio/vite-plugin.ts`) points `@icon/macro-logo.svg` and the sign-in `MacroMarkIcon` at the studio's brand marks. |
| `vitest.config.ts` | Project `demo` runs `src/demo/**/*.test.ts(x)`: `bunx vitest run --project demo src/demo`. |
| `src/routes/Root.tsx` | `DemoBrandRoot` (`studio/brand-root.tsx`): one Branding Studio state above the app, the studio and the demo shell. |
| `src/routes/Root.tsx` | `DemoShellMount` (`ui/mount.tsx`) beside the router's root frame: the start dialog, demo controls and guide. |
| `src/components/app/mobile/MobileDockRow.tsx` | The phone's More menu opens the demo controls (`ui/more-menu-item.tsx`). |
| `src/routes/app-router-view.tsx`, `src/components/app/split-layout/componentRegistry.tsx` | The Branding Studio's route `#/branding-studio/:section?` and its split view (`studio/route.ts`). |
| `src/routes/app-router-view.tsx`, `src/components/app/split-layout/componentRegistry.tsx` | The simulated calendar sign-in `#/demo-sign-in` (`booking/connections/sign-in-route.ts`) and the booking page simulator `#/booking-simulator` with its split view (`booking/simulator/route.ts`). |
| `src/demo/install.ts` | Simulator frames apply their own color scheme and time zone (`booking/frame-env.ts`). |
| `src/components/app/sidebar-next/nav-items.ts` | The Branding Studio's rail entry after Home (`studio/nav.ts`). |
| `src/components/app/sidebar-next/single-sidebar-pins.ts` | The single sidebar (`enable-single-sidebar`) pins Home and the Branding Studio first. |
| `src/features/settings/Appearance.tsx` | Settings → Appearance links to the Branding Studio (`studio/settings-link.tsx`); its theme pickers are wide enough for kit theme names. |
| `src/features/tours/ViewTour.tsx`, `src/features/tours/open-tour.ts`, `src/components/app/sidebar-next/help-menu.tsx` | View tours never open by themselves and show no video: the help menu's "Tour this view" and the demo guide open them with `requestViewTour({ tourId? })` (no id: the active split's tour). |

## Feature flags

`flags.ts`: an explicit `VITE_<ENV>` wins, then `DEMO_FLAG_OVERRIDES`, then
the name (`enable-*`, `ENABLE_*`, `USE_*`, `SHOW_*`, `UNIFIED_*` on,
`disable-*`, `DISABLE_*` off). Overrides: browser cache off, one sync
transport, cookie auth, no pdf.js scripting, no vestigial AI generate hint,
no parked mobile dock views (a performance experiment).

## Known gaps

- Workers do not see the page's network patches. The app's own workers only
  fetch same-origin assets; a domain that starts a worker passes it blob URLs.
- The browser GraphQL cache is off in demo builds (no SharedWorker or OPFS
  under file://), so `SoupUpdates` is never subscribed: lists refresh after
  the app's own writes and on gateway frames.
- Under the dev server the app runs with `import.meta.env.DEV`: the email
  sign-in fills the demo code itself and the onboarding shows Bypass. The
  production demo build behaves like production.
- File-mode checkout and onboarding return URLs keep the current HTML file,
  its query and the demo hash route. This also handles callers that build
  return URLs from a file origin, such as `null/app` or Chromium's
  `file:///app/settings/billing`. Other absolute file paths are preserved.
- Script navigations are caught through the Navigation API (Chromium, recent
  Safari and Firefox); elsewhere only links, forms, popups and the CSP stop
  them. A window opened with a URL and navigated later by script, and
  classes that extend `WebSocket`, are not covered.
- The CSP is a `<meta>` tag: it does not bind workers started from URLs.
- The app links to itself with web paths (`/app/settings/billing`). Served
  over http(s), a navigation, link or popup to a same-origin path that is not
  the page or a file of its folder becomes the hash route in the page
  (`strayAppUrl`, `runtime/app-url.ts`); a same-origin `fetch` of such a path
  still goes to the host and is counted as a stray request by the smoke check.
- Storage is per origin, not per folder: on a host that serves several sites
  from one origin, a demo reset clears their storage too
  (docs/demo/HOSTING.md).
