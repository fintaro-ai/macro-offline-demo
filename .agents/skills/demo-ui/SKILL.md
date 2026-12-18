---
name: demo-ui
description: Change, rebuild or add UI in the offline Macro demo (apps/web with VITE_DEMO_MODE, the demo layer in apps/web/src/demo). Use for any UI change, rebuild, new screen, demo feature or visual fix in the demo, and whenever you are tempted to build a custom component, panel, overlay or lookalike screen instead of using the original Macro UI.
---

# Demo UI: reuse the original Macro UI

The plain demo URL (no query parameters, fresh browser profile) must look and
behave exactly like macro main. As little custom UI as possible; nothing custom
where Macro already has a surface. Demo-only tools exist only behind `?demo-tools`.

Read `apps/web/src/demo/README.md` (the demo layer's contract) and
`docs/demo/README.md` before you touch anything. One README row is stale: the App
patches row for `ViewTour.tsx` (line ~982) says view tours never open by
themselves; the code (see App patches below) opens them as the product does.
Correct that row in the next change that touches tours.

## The core rule

Pick the first option that works, in this order:

1. **The real screen, fed by demo data.** Make the original route work offline by
   adding or fixing a handler in `apps/web/src/demo/handlers/<domain>` and seed in
   `apps/web/src/demo/seed/<domain>.ts`. Seeds are picked up by glob
   (`seed/*.ts`); a new handler domain needs `handlers/<domain>/index.ts`, and
   each module in it must be imported from that `index.ts` (the glob picks up only
   `index.ts`). See "Adding a domain" in the demo README. No app code changes.
2. **The real component with a small `DEMO_MODE` patch** at the narrowest point
   (one guarded line, see App patches below). A `DEMO_MODE` patch may only make
   the original work offline, or hide a part through its existing switch. It must
   not change what the screen looks like or says. Any visible change goes behind a
   `defineFlag` flag tied to `DEMO_TOOLS` in `flags.ts`, and with the flag off the
   exact original markup and English text render (see Feature flags).
3. **Only when no original surface exists: something new**, built from `@ui`
   components (`apps/web/src/components/ui`), the view shell, settings rows, Tour
   and tokens, and always behind `DEMO_MODE && DEMO_TOOLS`. Composing `@ui` parts
   never makes UI acceptable on the plain URL: a screen composed from `@ui` parts
   is still custom UI.

Never restyle, rebrand or add chrome to the plain demo. Never replace an original
screen with a "nicer" one on the plain URL.

Check whether an original UI exists before writing any component:

- Search `apps/web/src/features/**`, `apps/web/src/routes`, the split views in
  `components/app/split-layout/componentRegistry.tsx` and the Launcher entries.
- Open the component gallery at http://localhost:3071/#/component/ui (the demo uses
  hash routes; the product's `/app/component/ui` does not apply here).
- Search open upstream PRs (`upstream` remote, `macro-inc/macro`); the demo
  already carries many of them, and one may add the surface you need.
- Search the app for the real flow: real login, onboarding, Settings tabs, the
  Settings > Appearance language switch, the Tour primitive via `requestViewTour`,
  the public booking page, real toasts, the agent-navigation cursor.

If the original surface is broken offline, fix the fake backend, not the UI.
If it is an app defect, record it under Known gaps; do not cover it with custom UI.

## Plain URL versus `?demo-tools`

- Without `?demo-tools` show none of: Demo button or island, phone More "Demo"
  row, start dialog, guide, live-event toasts, About this demo, Customize demo /
  demo settings, WebMCP panel or tools, local-AI panel, live agent, Branding
  Studio entry or route, booking simulator, demo help-menu items.
- Exception by the user's decision: the GitHub Pages build (`VITE_DEMO_PAGES=true`) shows the hot corner's Demo button at rest and the phone More "Demo controls" row without `?demo-tools`; other builds keep the hover-only hot corner.
- Gate demo-owned UI on `DEMO_MODE && DEMO_TOOLS` (`apps/web/src/demo/tools.ts`),
  never on `DEMO_MODE` alone. Gate what only makes the offline app work on `DEMO_MODE`.
- Look for debug-looking artefacts on the plain URL (an "OFFLINE" chip in a
  contracts row, English test labels, "Vorschlag – nicht freigegeben" marks) and
  remove them unless main shows them.
- The shell gate: `demoShellVisible()` (`src/demo/ui/visibility.ts`) returns false
  without `DEMO_TOOLS`, whatever the URL says; with the tools `?demo-clean` hides
  it and under `navigator.webdriver` only `?demo-shell` shows it. Keep it that way;
  the agent e2e builds its URL with `demo-shell` plus `demo-tools`, and its `--gate`
  check (`src/demo/agent/e2e/gate.ts`) asserts that a plain page (with
  `?demo-shell`, without `?demo-tools`) has no Demo button, controls, start dialog,
  phone More "Demo" row, agent, or demo help-menu items.
- Gate routes too: `#/branding-studio` and `#/booking-simulator` are registered for every demo build (`componentRegistry.tsx`,
  `app-router-view.tsx`). Only `#/demo-sign-in` (part of the real Settings >
  Calendar connect flow) stays ungated. Gate the studio's "open" button in the
  demo controls too, not only the sidebar entry: the `demo-studio` part is shown
  by default (`ui/panel.tsx:228-237`), which is why the studio is reachable.
- After any gating change check every `DEMO_TOOLS` entry point together:
  `grep -rn DEMO_TOOLS apps/web/src` (includes `features/settings/Appearance.tsx`
  :436, where the studio link also changes control width, and :674, and
  `demo/install.ts:90`, where WebMCP read tools went ungated until 00f8d1763a).
  Panel sections (`demo/ai/ui/panel.tsx`, `demo/webmcp/section.tsx`) live in the
  shell and follow its gate. Gates were added one by one and leaks remained.
- Reset and language on the plain URL go only through `?demo-reset`,
  `?demo-locale=de|en` and Settings > Appearance. Add no visible control for them.
- `?demo-clean` and copied tailored links (`?demo-preset`, `?demo-hide`,
  `?demo-show`) are screenshot and share helpers; parity must hold on the bare URL.
- A tailored link opens the original app minus hidden parts, with no demo controls
  and without `?demo-tools`. Untouched demo settings mean the original app. Check
  what a copied link actually carries: one carried unexpectedly many hidden parts.

## Brand

- The default brand is Original Macro (`originalMacroKit`,
  `studio/engine/original.ts`; `bootBrand` in `studio/engine/boot.ts`) on every
  landing: desktop, phone, every locale, after `?demo-reset`, fresh profile, static
  and single-HTML builds. Other kits exist only in the Branding Studio.
- Never assert another kit's names, colours or logos in tests or screenshots of
  the plain URL. When a plain default changes, grep `tests/demo-e2e`, the studio
  verify suite, seeds and handlers for the old default and update them together.
- Seed or generated text that names a demo kit as the product (Drive titles,
  onboarding headline, contracts certificate footer) must read as macro main.
  Text naming the fictional customer company stays.
- Do not "fix" Original Macro's colours or contrast, even when the studio's
  contrast check fails them. The original look wins over demo metrics.
- A kit picked in the studio persists (`macro-demo:world:brand-boot-2`, kept by
  resets), and `bootBrand` applies it regardless of `DEMO_TOOLS`, so after one
  studio visit a non-Macro brand shows on the plain URL. Default: on the plain URL
  without tools, Original Macro shows. Ask the user before letting a stored kit
  apply with tools off, and record the answer in the README.
- `brandText` swaps the name only when a kit is applied; keep "Macro" in labels.
- A brand may bring its own cast, a world pack (`seed/world/`, README "World
  packs"): the Kira kits open the Kira team, every other kit and Original Macro
  keep the Alpenblick cast, whose seed output must stay byte-identical
  (`seed/world/default-world.test.ts`). Seeds ask for people by their seed key
  (`demoPerson(key)`, `ctx.person(key)`), never `DEMO_PEOPLE.find` or an
  index, and read `DEMO_*` only inside functions. A pack uses first names and
  public role text only, no photos, no surnames, `.example` mailboxes.
- A probe for the brand switch and the database row exists in the orchestrator
  scratchpad (`polish/brand-db2.cjs`, if present).

## Variants / UI kits

A UI kit variant (`apps/web/src/demo/variants/`, first one `warmthunder/`) is the
one place where a whole different interface is allowed, because it is a demo
tool: demo builds only, opened from the demo controls,
`?demo-tools#/variants/<id>` or a `?demo-ui=<id>` link (`variants/access.ts`),
never on the plain URL (the `--gate` check covers its route).

- Show the real app inside it (same-origin frames at an app route, joined to the
  variant bridge) or draw your own views over Macro's API (the endpoints the app
  calls, answered by the demo handlers). Never re-create a Macro screen as a
  lookalike inside a variant.
- Keep it self-contained: styles scoped under the variant's root attribute,
  text in the `demoVariants` namespace (DE and EN), inline SVG only, no request
  that leaves the page, a compact phone layout, and no third-party names or
  marks in the interface.
- Load a live frame with `?demo-chrome=none` (`demoFrameChromeless`): Macro
  then draws no sidebar, rail or dock inside it, and `variants/frame-nav.tsx`
  reports the sidebar's modules and presses them for the variant. Drive the
  app only through the messages in `variants/frame-messages.ts`, never by
  reaching into the frame's DOM; keep the core guards (`Layout.tsx`,
  `SplitLayout.tsx`) inert outside a framed page with that parameter.
- Lift a frame's poster on `VARIANT_PAINTED`, and treat `FRAME_READY`
  (`variants/frame-readiness.ts`) as settled. Use one app frame for the whole
  variant and switch modules in it (`VARIANT_VIEW`, preloaded at idle), not a
  frame per view: two app copies loading at once get requests refused and a
  frame can stay empty. Recover one that stays blank. The booking simulator
  keeps its own readiness rule (`booking/frame-ready.ts`).
- Never let the frame move in the DOM: moving an iframe reloads it. Keep it in
  one static element, place it with grid areas and hide it with `visibility`
  and `inert`, never re-parent, filter or transform it, and treat its
  `pagehide` as not ready.
- Take the variant's module list from the frame's `VARIANT_NAV` (Macro's pins,
  grouped by `DEMO_NAV_GROUPS`), not from a list of its own, and each row's
  marks from it too (unread, Chat's ongoing call, Calendar's next meeting), so
  they match Macro's sidebar.
- A variant page runs outside `AppProviders`, so Macro's account language
  sync never reaches it: keep `variants/page-language.ts` (stored language on
  open, then the frame's changes). In production builds `i18n.ts` reads the
  stored language before the installer applies `?demo-locale`.
- On a phone, load the frame with `demo-frame=phone` (Macro's phone layout)
  and draw the variant's own navigation outside it (Warmthunder: a tab bar
  and a Windows sheet, no header of its own over Macro's); load a new frame once
  when the window crosses the phone width, never on every resize.
- Leave the demo controls island its bottom-left corner, or hide it with
  `data-demo-trigger-hidden` where the variant fills the screen and has an exit.
- Register a variant in `variants/registry.ts` and its shell, kit and layout
  in `variants/shells.ts`; `variant-shell.tsx` draws it with `<Dynamic>`, so
  never add a `<Match>` there. Build the shell on `variants/kit/`: `KitRoot`
  as its root, one `LiveFrame` driven by `createFrameEngine`. Several variants
  may share a kit (`warmthunder`, `warmthunder-tabs`).
- For windows, keep Macro's panes in the one frame and float them
  (`liveFrameUrl(..., { float: true })`, `variants/kit/float/`): drive them
  only through `engine.window(op)` (`VARIANT_WINDOW`) and read
  `engine.windows()` (`VARIANT_WINDOWS`). The core seam is one guarded
  `<Dynamic>` in `SplitLayout.tsx`; never move a pane into another parent or
  a second iframe, which remounts it. Build the launcher on
  `variants/kit/launcher.ts` (groups, window marks, what a press does) and
  time opens with `createWindowOpenTracker` (`<kit>.window_open`). Move windows only through
  `kit/float/motion.ts` (transform and opacity, at most 420 ms, a 120 ms
  fade under reduced motion); never a CSS transition on a window's box.
- One frame per session, always: windows are Macro panes in float mode
  (`demo-layout=float`), tabs and panes switch modules in that frame; never
  one iframe per window or view.
- Build a new kit with the `demo-ui-kit` skill: scaffold it with
  `demo/scripts/new-ui-kit.ts`, then follow its procedure and checklist.
  `apps/web/src/demo/variants/kit/README.md` is the shared API, rules and
  budgets; Warmthunder's README shows both layouts in use.
  Before handing off, `variants/kits.test.ts` must pass unchanged (README
  sections, texts in DE and EN, CSS under the kit root, nothing remote, no
  imports from another kit), and run `demo/scripts/kit-check.ts --kit=<id>`
  on desktop and phone (`--strict`, and `--budgets` on a static build), then
  look at its screenshots.
- The demo gallery (`?demo-gallery`, `apps/web/src/demo/gallery/cards.ts`)
  lists every registered variant by itself; a new brand, start or logo choice
  goes into `cards.ts`, named explicitly in each card's link. Take the
  screenshots with `demo/scripts/gallery-shots.ts` on a static build.

## Feature flags

- Flag defaults on the plain URL equal macro main's. The demo's name rule
  currently turns every `enable-*`/`ENABLE_*`/`USE_*`/`SHOW_*`/`UNIFIED_*` flag on,
  unlike production; that, plus the custom default kit, caused the "looks
  different from the original" complaint. Check flags first when someone says
  the UX looks different.
- Bring the flags in line with production before claiming "identical to main":
  port the overrides from commit a001f42172 (on `feat/e2e-acceptance-prod`, not on
  HEAD; check with `git merge-base --is-ancestor a001f42172 HEAD`):
  `ENABLE_NAVIGATION_UNREAD_COUNTS` off (on, the rail shows numbers instead of
  dots), `ENABLE_CRM_LISTS`, `enable-crm-lists`, `SHOW_DATABASE_SQL`,
  `enable-microsoft-signup` off.
- Record every remaining demo-forced flag in `src/demo/README.md` with its reason.
- Product UI changes that main lacks go behind one `defineFlag` flag with no
  production default, tied to the tools switch in `DEMO_FLAG_OVERRIDES`
  (`src/demo/flags.ts`), e.g. `'enable-booking-quick-wins': DEMO_TOOLS`. Flag off
  means the exact original markup and original English text.
- Unreleased upstream PRs change the UX (252 of 300 integrated; all flags on with
  six exceptions). Keep them out of the plain demo, or behind a preview variant,
  and ask the user before keeping one visible. Add no more by-design differences
  without asking.
- Flags and other once-per-page parts need a reload to switch; say so in the
  demo settings row.

## App patches

- One guarded line per hook: `!DEMO_MODE || demoShows('<part>')`, or
  `DEMO_MODE && DEMO_TOOLS && …` for tool entry points. Import only
  `@app/demo/mode`, `@app/demo/tools`, `@app/demo/ui/visibility` (import-free) or
  `@app/demo/settings/access` (small and reactive, guarded by `DEMO_MODE`); Root,
  the More menu and `featureFlags.ts` load them early.
- Load demo UI lazily with `lazy()` from `@core/util/lazy`, as `ui/mount.tsx` does.
  Non-demo builds resolve `@app/demo-install` to `src/demo/noop.ts`; keep it that way.
- Reuse existing hook points: nav (`nav-items.ts`, `demoNavShown`), routes
  (`redirectDemoHiddenRoutes` / `demoRouteShown` in `split-router/app-middleware.ts`),
  split views (`componentRegistry.tsx`), create menu (`Launcher.tsx` `withDemoParts`),
  Settings tabs (`settingsTabsConfig.tsx`), flags (`featureFlags.ts` -> `demo/flags.ts`).
- Mount demo UI only via `DemoShellMount` (`ui/mount.tsx`, in `Root.tsx`),
  `registerDemoPanelSection` / `registerDemoLiveEvent` (`ui/extensions.ts`) and
  `requestDemoShell(...)`. Add no mount points in app components.
- Add a row to the App patches table in `src/demo/README.md` in the same commit.
- Do not change when view tours open on the plain URL: `features/tours/ViewTour.tsx`
  (`demoHoldsTours`) opens them as the product does unless tools are on, under
  `navigator.webdriver`, or `view-tours` is hidden.

## Hiding parts

- Hide through `settings/parts.ts` and the `access.ts` accessors, reaching every
  entry point: desktop and phone nav, route middleware, create menu with commands
  and hotkeys, Settings tabs, WebMCP tools, agent chapters. Never hide with CSS: a
  covered control still takes focus and shows in the command menu.
- Every part defaults to what the original app does.

## Demo backend and data

- Make missing data appear with handlers and seed, not component changes;
  server-provided names (status, priority) come per language from the seed.
- Examples of making original screens work: the routines handler emits
  `scheduled_action_update` and stores readable results so the original "Run now"
  history shows; calendar connections are answered through the app's own
  Settings > Calendar > Connect account flow.
- Answer every route a screen calls; check `window.__MACRO_DEMO__.unhandled`
  instead of relying on the OpenAPI sample fallback.
- When one surface changes data (a guest books on the public page), mark the
  affected app queries stale so the original host lists update without reload;
  invalidate the scheduling and calendar queries, which otherwise stay cached
  for five minutes.
- Keep seeded history relative to today, so default ranges (Insights' last 7 days)
  are not empty. Bump `demoSeedVersion` when seed shape changes.
- Seeds are fictional German-speaking business data in DE and EN with IDs
  identical across locales; addresses use `.example`, links `demo.invalid`, never a
  real provider domain.
- Zero network: answer `https://demo.invalid/<service>` in handlers, keep third-party
  hosts in `defineExternalRoutes`, keep navigation in the page with
  `demoAppUrl`/`toDemoAppUrl`, give workers blob URLs (`demoFileObjectUrl`).
- No cloud speech or AI (no Chrome Web Speech API); local WASM/WebGPU only, and
  say the GPU path is untested in headless runs. The one exception is the live
  agent's opt-in model backends (`agent/backend/`): Chrome's on-device Prompt API,
  or Claude with a presenter's key through `fetchModelProvider` only; never add
  another remote host to the CSP.
- Same-origin app iframes share history with the parent: load frames once, pass
  changes by postMessage, use history.replace inside the frame.
- When upstream PRs come in: `git cherry-pick -x` their non-merge commits in order
  (no common ancestor, merges impossible), skip a root snapshot commit, carry each
  `DEMO_MODE` patch to moved code, answer new routes with handlers, keep nav and
  gates where upstream puts them. Take the PR's generated files unless the demo
  changed them; after a union or conflict merge, regenerate `graphql.ts`, `zod.ts`
  and API clients with codegen instead of patching them (a union merge once gave
  duplicate exports in `graphql.ts`, a syntax error in `zod.ts` and renumbered
  notification clients).

## Design rules for demo-owned UI (tools only)

- Use `@ui` components, the view shell, settings rows, the Tour primitive
  (`components/ui/components/Tour`), theme tokens, radii, shadows and easings.
  Cursors and presence copy the app's collaborative cursors and
  `src/features/agent-navigation`. Nothing may look like a pasted foreign widget.
- Take only ideas from other products; never their code, CSS, text, icons or
  logos. Show third-party providers with neutral icons and their names. A simulated
  provider sign-in is labelled visibly as a demo.
- Fix colour defects with semantic tokens; check light and dark. Text on brand
  colour uses the accent-button ink so it holds under every kit.
- Overlays (finish bar, caption, bubble, tap ring) never cover the control just
  used, the composer, the primary action or the phone dock; dock at the bottom and
  move to the top when needed. Remove every spotlight, ring, caret and dimming when
  a run ends, stops or is taken over.
- Animate only `transform` and `opacity`; under `prefers-reduced-motion` states
  appear at once and no mistake plays. Target 60 fps at 1440x900 with the calendar open.
- The live agent persona is always labelled AI ("· KI" / "· AI"), never doubled
  ("KI · KI-..." was fixed with `declaredRole`), never reading as human.
- The agent cursor is round; its AI tag is always visible and flips left at the
  right edge. It moves like a hand: an arc, accelerate, slight overshoot and
  settle, a short hesitation before important clicks. Idle, it breathes instead of
  freezing.
- Simulated mistakes are cosmetic: a miss lands about 25 px off and corrects, a typo
  is deleted; verify the field value after typing; never click a wrong target.
  Mistakes are off in tests, above 2x speed and with reduced motion. A phone typo
  once stayed in a sent reply: verify Backspace worked, with a fallback to the
  browser's delete. Acceptance: identical data across runs with mistakes on and off
  (29 runs were compared).
- Agent responsiveness at 1x: first reaction under 100 ms, first movement under
  300 ms, no still stretch over 400 ms except reading pauses. Measure at 1x and put
  the figures in the report.

## i18n

- Every visible string goes through `t()`: English in
  `src/lib/i18n/locales/en/<namespace>.ts`, German (formal Sie,
  `src/lib/i18n/glossary.md`) in `src/lib/i18n/locales/de.ts`; demo strings under
  `t('demo.…')`. Translate a whole surface or none, and only after the branches
  touching it are merged.
- English in the German world: translate the original component through `t()`
  (English output stays identical). Never a German overlay or demo copy of a screen.
- Translate data names (a seeded view "All records") in the German seed, not code.
- After German changes: `bun run i18n:status --accept de`, commit
  `src/lib/i18n/locales/translated-from.json` (only your keys' hashes), confirm
  "de: up to date", run `bun run test -- src/lib/i18n` (39 tests).
- Expect format errors in shared locale files from other agents' lines; leave
  them to their owners.
- When upstream drops English keys, delete the same keys in `de.ts` (orphans break
  the i18n test and tsc). After merges check `src/lib/i18n/locales/en.ts`/`de.ts`
  for duplicate imports and namespaces.
- Format dates and numbers with `formatLocale()`; widen menus for German. `en`
  resolves to the US region (Sunday-first, 12h): not your bug. Verify Monday-first,
  `Europe/Vienna`/`Europe/Berlin` time zones and `de-DE`/`de-AT` holidays in `de`.

## Phone

- Phone differs: mail at `/email/<id>` not `/mail/<id>`; sheets instead of
  popovers; long-press menus, no hover toolbars; collapsed composer; a waiting draft
  opens a reply sheet; no Notifications, For You, Contracts, Activity or Branding
  Studio entry (`NO_ENTRY` in `tests/demo-e2e/demo-settings.spec.ts`); no "Invite
  team" in the settings sheet; a page load closes the settings sheet.
- A flow that cannot honestly work on a phone stays `touch: false`, reason in README.
- Fix phone crashes at the cause. "RangeError: Maximum call stack size exceeded"
  means two components fight over focus: `components/app/PreviewPanel.tsx`'s focus
  containment fought a dialog's focus trap; it now ignores focus inside dialogs its
  content portals out. Reproduce at 390x844 on `/companies/email/<id>` (open an
  email with a draft from a CRM activity or a company's emails). It was rated
  broken and never re-checked on integ: after any change near PreviewPanel,
  dialogs or focus handling, run a phone page-error sweep including that route.
- Demo controls in the phone sheet must be reachable by tap; controls must return
  after hiding a part.

## Agent targets and replays

- Controls agent chapters drive (`agent/scripts/*`, `*-steps.ts`) stay findable by
  role plus translated name or a stable attribute; never a hard-coded English label.
- Live-agent fixes also go into the matching check in `agent/e2e/checks/`.
- Match list rows allowing glued metadata ("vertriebnow"); unit-test the pattern.
- Scroll database rows into view first (off-screen rows are previews without cell
  buttons); retry a database cell whose list does not open, up to 3 times.
- Assert calendar events in the live grid's day column. The week grid has no
  column headers for about 1 s while it slides and keeps off-screen weeks
  rendered; a calendar chapter once "passed" while the grid had paged ten weeks
  ahead, and only the screenshot showed it. Open the screenshots of passing checks
  too.
- Lost presses (calendar "today"): wait for the effect, press at most three times,
  record as mitigated.
- Do not script global hotkeys, file pickers, clipboard, drag and drop or a
  language switch (reload ends the run). For undrivable actions point at the
  control or use the dedicated command instead.
- Creating flows survive a second and third run and a run after `?demo-reset`:
  reuse the earlier item and say so, or vary visibly; never write stores directly;
  document it in the **Replays** bullet of the Live agent section of
  `src/demo/README.md`.

## Machine and shared worktree

- Work only in `/home/user/wt/integ`. `$S` is the orchestrator's scratchpad named in
  your brief (holds `memgate.sh`, `briefs-integ/`, `integ/`).
- One shared dev server: http://localhost:3071/. Several worktrees run demo
  servers and another worktree's server serves different code: before trusting
  3071 confirm its listener's cwd is `/home/user/wt/integ/apps/web`
  (`lsof -nP -iTCP:3071 -sTCP:LISTEN -t`, then `readlink /proc/<pid>/cwd`); never
  kill another worktree's server. Start only if it does not answer, from
  `apps/web`: `flock -n /tmp/macro-dev-3071.lock env VITE_DEMO_MODE=true
  VITE_DISABLE_BROWSER_TURSO_CACHE=true MACRO_DEV_HTTPS=false nohup setsid
  ../../node_modules/.bin/vite -c vite.config.ts --port 3071 --strictPort >
  $S/integ/vite-3071.log 2>&1 &`. Never kill it, never start a second. First load
  takes 1-2 minutes; heavy reloads 60-100 s. Usage comments in the demo scripts
  show port 3005; use 3071.
- Every browser command and `biome check`:
  `bash $S/memgate.sh && flock /tmp/macro-integ-browser.lock <command>`. The lock
  matters: the tsc wrapper stops the 3071 server while it holds the lock, so a
  browser run outside the lock loses its server. One page at a time
  (`--workers=1`), close the browser. 4 cores, about 13.6 GB.
- Every browser spec retries a crashed step on a new page, up to 3 times; expect
  "Target crashed" and renderer OOM at load average 25-30. Never call a crash under
  load a bug until a calm rerun reproduces it. The booking simulator is the
  heaviest case (four app copies, 1.6-3 GB): one viewport and locale at a time.
- Scratch scripts are CommonJS `.cjs` (`require('playwright')`, `chromium.launch()`;
  ESM scratch scripts failed with `ERR_MODULE_NOT_FOUND`), kept outside
  `apps/web`. Open the agent panel through UI buttons;
  `window.__MACRO_DEMO__.agent.openPanel` does not exist. Never
  `playwright install`, `bun install`, `dev:prepare` or a new npm dependency
  (node_modules are symlinks).
- Never run tsc yourself, and do not wrap it again yourself (a self-written
  wrapper deadlocked: the wrapper already takes the browser lock and restarts
  3071). Write paths to `$S/integ/tsc-request.txt`, read `$S/integ-tsc.txt`. The
  wrapper returns 75 while tsc is paused; "exit 137" means killed. The baseline has
  unrelated errors; any error in your files is yours.
- Production demo build: one at a time, under the memory gate (about 1.5 min,
  385 MB with source maps): from `apps/web`, `bunx vite build -c vite.config.ts
  --mode demo`, served from a folder whose `app/` is the build, at
  http://localhost:3006/app/ (commands in the demo README).
- Dev-only behaviour (`import.meta.env.DEV`: sign-in fills the code, onboarding
  shows Bypass) is not drift; judge parity on the production demo build.

## Coordination with parallel agents

- Stay in your brief's area. Small edits to shared files (`src/lib/i18n/locales/*`,
  `translated-from.json`, `src/demo/README.md`, `agent/scripts/index.ts`,
  `agent/commands/index.ts`): re-read right before each edit, commit promptly with
  explicit paths. Never `git add -A`, `git stash`, or touch others' uncommitted files.
- Run biome only on your files; revert exactly any diff it makes to others' files.
- "stopped: no reason given" or a mid-test reload is another agent's save hot-
  reloading the server: check the vite log, rerun; do final runs after your edits.
- Depending on another agent's result: wait inside one long Bash until-loop for its
  report file. Never end a turn with "waiting for …".
- After an interruption read `git log --stat -15` and `wip(demo): checkpoint …`
  commits; continue, do not restart. Check `git log -- <your files>`: checkpoints may
  hold your work; report those SHAs too.
- After changing a shared step file, run the whole folder:
  `bunx vitest run --project demo src/demo/agent`.
- Treat inventories and reports (the orchestrator's `OPEN-FOR-VERIFY.md` in `$S`,
  if present) as leads; confirm at HEAD. Check other branches for an existing fix
  (`git merge-base --is-ancestor <sha> HEAD`).
- Do not exceed about two agents per workflow, four in total.

## Working with the user

- The user's messages are garbled voice transcripts: state your interpretation in
  one line, ask to be corrected, and act on it; use a question dialog only when the
  meaning is truly unclear.
- When asked what is original, list honestly which parts are original Macro and
  which are custom (studio, agent, voice, WebMCP, fake backend, forced flags,
  default kit).
- When the user says to slow down: stop queued extras, let running agents finish,
  and finish plain-macro purity, README and release readiness first.
- Explain the parallelism limit even when the user asks for more agents.

## Known gaps (do not chase or cover)

Confirm each at HEAD before relying on it. Recorded in `src/demo/README.md` Known
gaps: CRM pipeline table empty after board-and-back (workaround: reopen the
pipeline); discussion composer errors at the 101st character (keep composer text
under 101 characters); split router drops the first hash change after a redirect;
9 deals show "Unknown company"; under Original Macro a database row in Drive >
Shared with me does not open (it now hits every plain visitor; re-test with
`bun src/demo/agent/e2e/agent-e2e.ts http://localhost:3071/ --chapters=
--only=switch-brand,add-database-row --viewport=desktop`). Recorded in the README
Live agent section: Routines from a conversation changes only the address; rail
Agents entry inert on Routines pages. Recorded only in `docs/demo/STATUS.md`:
database block TypeError reading `rowId`; the two unhandled fallbacks above. Add
those to the README Known gaps when you next touch it.

## Verification checklist

Run on your final code; anything not rerun after your last edit is "not rerun".
If the user asked to do browser checks or screenshots themselves, hand over the
URLs and parameters instead of running them.

- [ ] Start each run with `?demo-reset` (wait about 8 s for the reload).
- [ ] Every UI change: desktop 1440x900 and phone 390x844 (touch), each in DE and
      EN, light and dark, starting from `?demo-reset`; plain mode and tools mode
      separately; reduced motion if motion changed. Agent-driven suites run each
      chapter twice per session.
- [ ] Plain URL as a real visitor: `navigator.webdriver` hides the shell and also
      holds view tours, so a default Playwright shot proves nothing about either.
      Launch so `navigator.webdriver` is false (init script) and check shell and
      tour behaviour there; state which mode you used. After the gate fix,
      `?demo-shell` without `?demo-tools` must show no shell.
- [ ] Plain checks in a fresh context or with `?demo-tools=off` (`DEMO_TOOLS`
      persists in localStorage `macro-demo-tools`, across tabs).
- [ ] Plain URL shows Original Macro, the product help menu, no demo surface.
      Tools mode checked separately (`?demo-shell&demo-tools` for agent suites).
- [ ] Assert outcomes as the UI renders them (DOM, screenshot), never the runner's
      or store's state alone: passing runner states hid wrong UI.
- [ ] Gate only: `bun src/demo/agent/e2e/agent-e2e.ts http://localhost:3071/
      --chapters= --commands= --gate` (add `--viewport=desktop --locale=de` to
      narrow it). A bare `--gate` runs the whole suite in all four combinations.
- [ ] `bun tests/demo-e2e/polish-i18n-brand.spec.ts http://localhost:3071/`.
- [ ] `bun src/demo/scripts/smoke.ts http://localhost:3071/ --routes=… --viewport=desktop|phone --locale=de|en --strict`.
- [ ] 0 page errors, 0 external requests, `window.__MACRO_DEMO__.unhandled` empty
      except the two known fallbacks; any new unhandled request is a defect.
- [ ] Screenshots saved to `$S/integ/shots/<label>/` and opened with Read; for motion,
      video frames described. Compare against macro main or the demo layer off.
      Screenshots for docs show German texts, the tour closed, the brand applied on
      login and onboarding, and no empty home; review each image yourself.
- [ ] Changed agent targets: chapters rerun in DE and EN, desktop and phone, twice.
- [ ] Phone sheet changes: `tests/demo-e2e/demo-settings.spec.ts` on the phone.
- [ ] Any change under `src/demo`: `bunx vitest run --project demo src/demo`
      (baseline failure: `src/demo/webmcp/read-tools.test.ts`), plus the domain
      spec under `tests/demo-e2e` for the touched surface.
- [ ] App suites: compare against the baseline, do not chase it: 95 failures in 15
      untouched files (settings/Agents 52, soup-entity 12, AgentComposer 6,
      Billing 5) and `src/features/onboarding/views/tools-step.test.tsx` 2 of 5
      (`bun run test -- src/features/onboarding/views/tools-step.test.tsx`; not in
      the demo project). Suites failing "Denied ID" count as not run. Scheduling:
      `bunx vitest run --config src/features/scheduling/vitest.config.ts
      src/features/scheduling`.
- [ ] `bun run i18n:status` prints "de: up to date"; `bun run test -- src/lib/i18n`
      (39 tests). Menu width or translation changes: `bunx playwright test --config
      src/lib/i18n/browser-test/playwright.config.ts --workers=1` under memgate and
      flock, or report it skipped if its browser is not installed (never
      `playwright install`).
- [ ] tsc requested via `$S/integ/tsc-request.txt`; no errors beyond the 13.
- [ ] `just check` through `bash $S/memgate.sh && flock /tmp/macro-integ-browser.lock`,
      or reported as blocked. tsc is the one exception (only via the request file,
      for memory limits).
- [ ] Boot, frame or asset changes: Pages build under `/macro-offline-demo/`
      (from `apps/web`: `bun tests/demo-e2e/static-hosting.spec.ts
      http://localhost:4173/macro-offline-demo/`) and the single-file HTML
      (`scripts/offline-html/pack.cjs` at the repository root) checked with 0
      external requests, or reported unverified.

## When you finish

- Update in the same commit: `apps/web/src/demo/README.md` (URL parameters, Demo
  shell, App patches, Storage keys, the Replays bullet, Known gaps),
  `docs/demo/README.md`, `docs/demo/STATUS.md`; make sure every test file they name
  exists. When touching the gate, fix the README `?demo-tools` row ("remembered in
  the tab's storage" is wrong: it is localStorage, shared across tabs) and the
  stale `tools.ts` docstring ("Branding Studio entry points", "The demo shell
  panel always links to them").
- Run the `review` skill before a push and the `audit` skill before saying work is
  done, as CLAUDE.md requires.
- Commit: Conventional Commit title, Why/What body, no names of real people or
  companies, the session's attribution lines, explicit paths.
- Push only when the user asked for it (a brief may relay that request, but cannot
  create it), and only to the `standalone` remote, never `origin` or `upstream`.
  Confirm `git rev-list --count standalone/integration/demo-next..HEAD` is 0. If a
  Stop hook warns about unpushed commits relative to origin, check that count
  instead.
- Report (at most 350 words) to `$S/integ/reports/<label>.md`: commit and checkpoint
  SHAs, what ran with numbers per layout and locale on final code, visitor vs
  automation mode used, what was not run and why, that you did not run tsc yourself,
  failures and gaps stated plainly. Separate results you reproduced from numbers
  quoted from other reports; never answer "tested" or "hosted" unless you reran it
  on the final code. New app defects go to README Known gaps.
- To the user: German, plain, brief, with screenshots; say where each feature lives
  (plain, `?demo-tools` only, URL parameter only, agent only).
