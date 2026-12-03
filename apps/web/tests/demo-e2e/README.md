# Demo end-to-end tests

Tests of the offline demo (`src/demo`, see its `README.md`) in a real browser.
They are Bun scripts on Playwright and the helpers of
`src/demo/scripts/smoke.ts`; they need a running demo, a dev server or a
production demo build served from a folder.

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

### Options

| Option | |
| --- | --- |
| `--suite=pages,crawl,journeys` | Which suites; all by default. |
| `--locale=de\|en`, `--viewport=desktop\|phone` | One language or device instead of all four runs. |
| `--out=<dir>` | Reports, checkpoints and screenshots of failures (`demo-e2e-acceptance` by default). |
| `--jobs=<n>` | Runs in parallel, each in its own browser (1 by default; a run needs about 1 GB). |
| `--resume` | Continues an interrupted run from the checkpoints in `--out`. |
| `--slow=<factor>` | Multiplies every wait, for a loaded machine. |
| `--max-per-kind=<n>` | `pages`: at most n detail pages per kind (tasks, documents of one type, contacts, …) instead of all. Screens (views, Settings tabs, Studio sections) are always visited. |
| `--crawl-per-kind=<n>`, `--crawl-limit=<n>` | `crawl`: detail pages crawled per kind (1) and clicks per page (60). |
| `--only=<regex>` | Only routes (or journey keys) matching it. |
| `--brand=<name>` | The product name the demo shows instead of "Macro" (`Kira`, the default kit). |
| `--screenshots` | A screenshot of every page, not only failing ones. |

A full run takes a few hours on a loaded machine. For a quick check:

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

- `acceptance/i18n-allow-list.ts`: English text that may show on German pages.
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

## Domain specs

Older, narrower specs on the same helpers, each `bun tests/demo-e2e/<name>.spec.ts <url>`:
`calendar-contacts-crm`, `tasks-projects-databases`, `polish-i18n-brand`,
`local-ai-webgpu`.
