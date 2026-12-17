# Demo end-to-end tests

Tests of the offline demo (`src/demo`, see its `README.md`) in a real browser.
They are Bun scripts on Playwright and the helpers of
`src/demo/scripts/smoke.ts`; they need a running demo, a dev server or a
production demo build served from a folder. A build is what visitors get, but
it needs every package of the app installed; where one is missing the dev
server does. In a git worktree whose
`node_modules` is linked to another checkout the dev server answers 403 for
the font files, which every page logs as a console error; start it with the
worktree config instead:

```sh
cd apps/web
VITE_DEMO_MODE=true VITE_DISABLE_BROWSER_TURSO_CACHE=true MACRO_DEV_HTTPS=false \
  bunx vite -c tests/demo-e2e/vite.worktree.config.ts --port 3005 --strictPort
```

```sh
cd apps/web
# One command for the whole acceptance suite: every page, every control and
# the core journeys, in German and English, on a desktop and a phone.
bun run demo:e2e http://localhost:3005/ --out=/tmp/demo-e2e
```

`demo:e2e` runs `tests/demo-e2e/acceptance.spec.ts`. It prints the totals,
writes `summary.json`, `REPORT.md` and one JSON file per run into `--out`,
and exits 1 when anything failed.

## The acceptance suite

| Suite | What it does |
| --- | --- |
| `pages` | Visits every page of the route table: each route of `routes/routes.ts` and the demo's own routes, with the ids of the seeded documents, folders, tasks, projects, channels, mail threads, events, companies, contacts, databases, calls, agent sessions and routines, every Settings tab and every Branding Studio section. |
| `crawl` | On every screen (and one detail page per kind) clicks every visible, enabled button, tab, switch, menu item and in-demo link once, then the items of each menu or dialog that opened. |
| `journeys` | Sign-in with a code, onboarding to the end, create/rename/delete of a task and a document, send/edit/delete of a channel message, a mail reply that lands in Sent, create/rename/delete of an event, a CRM deal moved to another stage, language switch, brand switch, reset. Each is checked again after a reload. |

Each runs for German and English at 1440×900 and 390×844 (a phone with
touch), four runs per suite.

A page passes when it

- shows what the seeded world says it holds (a task's page shows the task's
  name, a list shows names of seeded rows), no failure view, and no loading
  placeholder left,
- threw no error and logged none to the console,
- sent no request outside the page (the suite aborts and counts them),
- left no demo request unanswered (`window.__MACRO_DEMO__.unhandled`),
- and, in German, shows no English interface text outside the allow-list.

A control passes when its click caused none of these and whatever it opened
closes again (Escape, its close button, a click outside). A control whose
click changes nothing (no request, no new content, no state, no navigation)
is listed as "without effect", which is a finding to read, not a failure.

A journey passes when every step did what it should and the result is still
there, in the store and on screen, after the page was reloaded.

The journeys use the release's own controls. The plain demo has no demo
controls in the shell (they need `?demo-tools`), so the reset journey resets
through the `?demo-reset` link, and the brand switch opens the Branding Studio
by its route. The sign-in code is filled in by a dev server;
a build shows the code step, where the journey first enters a wrong code and
then a valid one.

### Options

| Option | |
| --- | --- |
| `--suite=pages,crawl,journeys` | Which suites; all by default. |
| `--locale=de\|en`, `--viewport=desktop\|phone` | One language or device instead of all four runs. |
| `--out=<dir>` | Reports, checkpoints and screenshots of failures (`demo-e2e-acceptance` by default). |
| `--jobs=<n>` | Runs in parallel, each in its own browser (1 by default; a run needs about 1 GB). |
| `--resume` | Continues an interrupted run from the checkpoints in `--out`. |
| `--retry-failed` | With `--resume`: runs the pages, crawls and journeys that failed last time again and keeps the rest. For the round after a fix. |
| `--slow=<factor>` | Multiplies every wait, for a loaded machine. |
| `--max-per-kind=<n>` | `pages`: at most n detail pages per kind (tasks, documents of one type, contacts, …) instead of all. Screens (views, Settings tabs, Studio sections) are always visited. |
| `--crawl-per-kind=<n>`, `--crawl-limit=<n>` | `crawl`: detail pages crawled per kind (1) and clicks per page (60). |
| `--only=<regex>` | Only routes (or journey keys) matching it. |
| `--brand=<name>` | The product name the demo shows instead of "Macro" (`Macro`, the default: the plain demo is Original Macro). |
| `--screenshots` | A screenshot of every page, not only failing ones. |

The page suite takes about 20 minutes per language and device with one
browser, the journeys about 5; the crawl is the long one (two to three seconds
per click, up to `--crawl-limit` clicks on each of about 110 pages). For a
quick check:

```sh
bun run demo:e2e http://localhost:3005/ --suite=pages --max-per-kind=2 --jobs=2
bun run demo:e2e http://localhost:3005/ --suite=journeys --locale=de --viewport=desktop --only=task
```

### How the page list is made

`acceptance/route-table.ts` reads the route definitions and their nesting from
the source (`routes/routes.ts`, `routes/app-router-view.tsx`, the demo's own
routes). `acceptance/bindings.ts` gives each route its concrete pages from the
world a freshly reset demo holds (`store.world.tables` and
`window.__MACRO_DEMO__.entities()`), or a reason why the route is not opened.
A route with neither is reported as unbound and fails the run, so a new route
cannot be missed silently. The report lists the routes not visited and the
pages checked leniently (auth pages, internal tools), with the reasons.

### Allow-lists

Each entry carries its reason, and `REPORT.md` prints all of them:

- `acceptance/production-english.json`: English text the release itself
  hardcodes. The demo's main interface is the release build unchanged, and
  that build passes only part of its text through the message catalog; the
  rest is written in English in the components. Each entry names the file
  that hardcodes it and is allowed only while that file still contains the
  text. The list is generated, never edited by hand:
  `bun tests/demo-e2e/acceptance/production-english.ts <out dir> [more…]`
  reads the findings of German page and crawl runs, keeps those found in the
  release's source and prints the rest.
- `acceptance/i18n-allow-list.ts`: what that list cannot hold, entry by entry:
  English frames the release fills in at run time (`Type @ to share with
  <name>`), and English words inside German text of the seeded world.
- `CONSOLE_ALLOW_LIST` in `acceptance/harness.ts`: console errors that are the
  test browser's, not the app's.
- `CRAWL_SKIP` in `acceptance/crawl.ts`: controls the crawl does not click.

English text is found two ways (`acceptance/i18n-check.ts`): the text is an
English message of the catalog that German words differently, or it is a
sentence of English function words. Text a person wrote (editors) is not
checked.

### A machine under load

A browser killed for memory is not a test failure: the session starts a new
one and repeats the step (`browserRestarts` in the totals). A page that stops
answering for a minute fails as `hung`. Results are written per page, so
`--resume` continues an interrupted run.

## State of the last runs

Run against the dev server of this branch (5 December 2026), `--max-per-kind=2`
for the pages, `--crawl-limit=12` for the crawl:

| Run | Result |
| --- | --- |
| Desktop, German: pages | 183 pages, 181 pass. Open: `/openui-preview` (removed since, with the OpenUI preview) and `/search`, where a hardcoded “Press” was missing from the English list (added). |
| Desktop, German: journeys | 11 of 11 after the sender-domain route was added. |
| Desktop, German: crawl | Partial, 47 of 116 pages (25 minutes), 536 controls clicked. Four failed on unanswered routes; all four are answered now and a re-run of those three pages passes. |
| Desktop, English: journeys, pages | Journeys 11 of 11; pages 181 of 183, open: `/openui-preview` and `/calendar/month` (see below). |
| Phone, German: journeys | 11 of 11. |
| Phone, German: pages | Partial, 45 of 183 pages. Every Drive document page fails, see the finding below. |
| Phone, English | Not run. |

Findings that are not the suite's:

- Phone: every Drive document page (`/drive/md/…`, `/drive/pdf/…`, folders
  that open a document) logs `ViewBreadcrumbs items must be inside
  <ViewBreadcrumbs.Root>` (`FileDetailBreadcrumbItem` is rendered without its
  `Root` on a phone) and the page then shows no content.
- A page that opens a Markdown document can log `Failed to receive initial
  sync {timeout, 10000}` (`/calendar/month`, `/calendar/settings`). It did not
  repeat on its own; it appeared while the machine was busy with a type check.
- German pages show English text the app writes into its components (about
  370 texts, listed in `production-english.json` with their source file) and
  frames like “… · All day” or “Import from …” (`i18n-allow-list.ts`).
- The mail REST surface in `handlers/email/rest.ts` is not registered (its
  routes would collide with `routes.ts`); the routes the suite reached were
  moved to `routes.ts` one by one.

## Domain specs

Narrower specs on the same helpers, each `bun tests/demo-e2e/<name>.spec.ts <url>`:
`calendar-contacts-crm`, `tasks-projects-databases`, `polish-i18n-brand`,
`local-ai-webgpu`, `booking-flows`, `booking-simulator-sync`, `demo-settings`,
`rooms` and `static-hosting`. `rooms` is the one that runs the plain URL and
`?demo-tools` against each other (`--mode=plain|tools`), because the faces it
checks are a flagged change; its Live section is the desktop sidebar's, so
`--viewport=phone` only boots Chat. `src/demo/README.md` lists what each checks. The
acceptance suite does not replace them: it reaches every page and control
once, they walk one domain's flows in depth (booking links, the simulator,
every demo switch, a packed static site).
