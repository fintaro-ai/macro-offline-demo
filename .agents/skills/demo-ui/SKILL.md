---
name: demo-ui
description: Change, rebuild or add UI in the offline Macro demo (apps/web with VITE_DEMO_MODE, the demo layer in apps/web/src/demo). Use for any UI change, rebuild, new screen, demo feature or visual fix in the demo, and whenever you are tempted to build a custom component, panel, overlay or lookalike screen instead of using the original Macro UI.
---

# Demo UI: reuse the original Macro UI

The plain demo URL (no query parameters, fresh browser profile) must look and
behave exactly like macro main. As little custom UI as possible; nothing custom
where Macro already has a surface. Demo-only tools exist only behind `?demo-tools`.

Read `apps/web/src/demo/README.md` (the demo layer's contract) and
`docs/demo/README.md` before you touch anything.

## The core rule

Pick the first option that works, in this order:

1. **The real screen, fed by demo data.** Make the original route work offline by
   adding or fixing a handler in `apps/web/src/demo/handlers/<domain>` and seed in
   `apps/web/src/demo/seed/<domain>.ts` (picked up by glob; see "Adding a domain"
   in the demo README). No app code changes.
2. **The real component with a small `DEMO_MODE` patch** at the narrowest point
   (one guarded line, see App patches below).
3. **A real `@ui` component** from `apps/web/src/components/ui`, composed the way
   existing Macro screens compose it (view shell, settings rows, switches, Tour,
   Button, Tabs, Popover, Calendar, CopyButton, skeleton-shimmer, semantic tokens).
4. **Only then something new**, and only behind `?demo-tools` (`DEMO_TOOLS`).

Never restyle, rebrand or add chrome to the plain demo. Never replace an original
screen with a "nicer" one on the plain URL.

Check whether an original UI exists before writing any component:

- Search `apps/web/src/features/**`, `apps/web/src/routes`, the split views in
  `components/app/split-layout/componentRegistry.tsx` and the Launcher entries.
- Open the component gallery at `/app/component/ui` on the dev server.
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
  Studio entry or route, booking simulator, OpenUI preview, demo help-menu items.
- Gate demo-owned UI on `DEMO_MODE && DEMO_TOOLS` (`apps/web/src/demo/tools.ts`),
  never on `DEMO_MODE` alone. Gate what only makes the offline app work on `DEMO_MODE`.
- Known open gap: `demoShellVisible()` in `src/demo/ui/visibility.ts` checks only
  `?demo-clean`, `?demo-shell` and `navigator.webdriver`, not `DEMO_TOOLS`, so real
  visitors still see the shell (`ui/mount.tsx`, `ui/more-menu-item.tsx`). Check it
  first; if still open, fixing it (plus `agent/e2e/gate.ts` and the docs) comes first.
- Gate routes too: `#/branding-studio`, `#/booking-simulator`, `#/openui-preview`
  are registered for every demo build (`componentRegistry.tsx`,
  `app-router-view.tsx`). Only `#/demo-sign-in` (part of the real Settings >
  Calendar connect flow) stays ungated. Gate the studio's "open" button in the
  demo controls too, not only the sidebar entry.
- After any gating change check every `DEMO_TOOLS` entry point together:
  `grep -rn DEMO_TOOLS apps/web/src`, plus sections with no tools gate
  (`demo/ai/ui/panel.tsx`, `demo/webmcp/section.tsx`). Gates were added one by one
  and leaks remained.
- Reset and language on the plain URL go only through `?demo-reset`,
  `?demo-locale=de|en` and Settings > Appearance. Add no visible control for them.
- `?demo-clean` and copied tailored links (`?demo-preset`, `?demo-hide`,
  `?demo-show`) are screenshot and share helpers; parity must hold on the bare URL.
- A tailored link opens the original app minus hidden parts, with no demo controls
  and without `?demo-tools`. Untouched demo settings mean the original app.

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
  resets); decide explicitly whether it may apply while tools are off.
- `brandText` swaps the name only when a kit is applied; keep "Macro" in labels.

## Feature flags

- Product UI changes that main lacks go behind one `defineFlag` flag with no
  production default, tied to the tools switch in `DEMO_FLAG_OVERRIDES`
  (`src/demo/flags.ts`), e.g. `'enable-booking-quick-wins': DEMO_TOOLS`. Flag off
  means the exact original markup and original English text.
- The demo's name rule turns every `enable-*`/`ENABLE_*`/`USE_*`/`SHOW_*`/`UNIFIED_*`
  flag on, unlike production. Production overrides (`ENABLE_NAVIGATION_UNREAD_COUNTS`,
  `ENABLE_CRM_LISTS`, `enable-crm-lists`, `SHOW_DATABASE_SQL`,
  `enable-microsoft-signup` off) live in commit a001f42172 on another branch, not
  here. Check flags first when someone says the UX "looks different".
- Flag the existing by-design differences to the user (forced flags, integrated
  unreleased upstream PRs, presets); add no more without asking.
- Flags and other once-per-page parts need a reload to switch; say so in the
  demo settings row.

## App patches

- One guarded line per hook: `!DEMO_MODE || demoShows('<part>')`, or
  `DEMO_MODE && DEMO_TOOLS && …` for tool entry points. Import only
  `@app/demo/mode`, `@app/demo/tools`, `@app/demo/settings/access` or
  `@app/demo/ui/visibility` (kept import-free; Root, the More menu and
  `featureFlags.ts` load them early).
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
  opens them as the product does unless tools are on, under `navigator.webdriver`,
  or `view-tours` is hidden.

## Hiding parts

- Hide through `settings/parts.ts` and the `access.ts` accessors, reaching every
  entry point: desktop and phone nav, route middleware, create menu with commands
  and hotkeys, Settings tabs, WebMCP tools, agent chapters. Never hide with CSS: a
  covered control still takes focus and shows in the command menu.
- Every part defaults to what the original app does.

## Demo backend and data

- Make missing data appear with handlers and seed, not component changes;
  server-provided names (status, priority) come per language from the seed.
- Answer every route a screen calls; check `window.__MACRO_DEMO__.unhandled`
  instead of relying on the OpenAPI sample fallback. Known fallbacks: GET
  `/auth/user/hotkey-profiles` (no handler) and GET `/dss/external-chats`
  (`handlers/channels-calls-notifications/external.ts` is never imported).
- When one surface changes data (a guest books on the public page), mark the
  affected app queries stale so the original host lists update without reload.
- Keep seeded history relative to today, so default ranges (Insights' last 7 days)
  are not empty. Bump `demoSeedVersion` when seed shape changes.
- Seeds are fictional DACH data in DE and EN with IDs identical across locales;
  addresses use `.example`, links `demo.invalid`, never a real provider domain.
- Zero network: answer `https://demo.invalid/<service>` in handlers, keep third-party
  hosts in `defineExternalRoutes`, keep navigation in the page with
  `demoAppUrl`/`toDemoAppUrl`, give workers blob URLs (`demoFileObjectUrl`).
- No cloud speech or AI (no Chrome Web Speech API); local WASM/WebGPU only, and
  say the GPU path is untested in headless runs.
- Same-origin app iframes share history with the parent: load frames once, pass
  changes by postMessage, use history.replace inside the frame.
- When upstream PRs come in: `git cherry-pick -x` their non-merge commits in order
  (no common ancestor, merges impossible), skip a root snapshot commit, carry each
  `DEMO_MODE` patch to moved code, answer new routes with handlers, keep nav and
  gates where upstream puts them, regenerate generated files with codegen.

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
- Simulated mistakes are cosmetic: a miss lands about 25 px off and corrects, a typo
  is deleted; verify the field value after typing; never click a wrong target.
  Mistakes are off in tests, above 2x speed and with reduced motion.
- Agent responsiveness at 1x: first reaction under 100 ms, first movement under
  300 ms, no still stretch over 400 ms except reading pauses.
- Look for debug-looking artefacts on the plain URL (an "OFFLINE" chip in a
  contracts row, English test labels) and remove them unless main shows them.

## i18n

- Every visible string goes through `t()`: English in `locales/en/<namespace>.ts`,
  German (formal Sie, `src/lib/i18n/glossary.md`) in `locales/de.ts`; demo strings
  under `t('demo.…')`. Translate a whole surface or none.
- English in the German world: translate the original component through `t()`
  (English output stays identical). Never a German overlay or demo copy of a screen.
- Translate data names (a seeded view "All records") in the German seed, not code.
- After German changes: `bun run i18n:status --accept de`, commit
  `locales/translated-from.json` (only your keys' hashes), confirm "de: up to date",
  run `bun run test -- src/lib/i18n`.
- When upstream drops English keys, delete the same keys in `de.ts` (orphans break
  the i18n test and tsc). After merges check `locales/en.ts`/`de.ts` for duplicate
  imports and namespaces.
- Format dates and numbers with `formatLocale()`; widen menus for German. `en`
  resolves to the US region (Sunday-first, 12h): not your bug. Verify Monday-first,
  Vienna/Berlin time zones and DE/AT holidays in `de`.

## Phone

- Phone differs: mail at `/email/<id>` not `/mail/<id>`; sheets instead of
  popovers; long-press menus, no hover toolbars; collapsed composer; a waiting draft
  opens a reply sheet; no Notifications, For You, Contracts, Activity or Branding
  Studio entry (`NO_ENTRY` in `tests/demo-e2e/demo-settings.spec.ts`); no "Invite
  team" in the settings sheet; a page load closes the settings sheet.
- A flow that cannot honestly work on a phone stays `touch: false`, reason in README.
- Fix phone crashes at the cause. "RangeError: Maximum call stack size exceeded"
  means two components fight over focus (fixed once in `components/app/PreviewPanel.tsx`).
- Demo controls in the phone sheet must be reachable by tap; controls must return
  after hiding a part.

## Agent targets and replays

- Controls agent chapters drive (`agent/scripts/*`, `*-steps.ts`) stay findable by
  role plus translated name or a stable attribute; never a hard-coded English label.
- Match list rows allowing glued metadata ("vertriebnow"); unit-test the pattern.
- Scroll database rows into view first (off-screen rows are previews without cell
  buttons); assert calendar events in the live grid's day column.
- Lost presses (calendar "today"): wait for the effect, press at most three times,
  record as mitigated.
- Do not script global hotkeys, file pickers, clipboard, drag and drop or a
  language switch (reload ends the run).
- Creating flows survive a second and third run and a run after `?demo-reset`:
  reuse the earlier item and say so, or vary visibly; never write stores directly;
  document it in the README Replays table.

## Machine and shared worktree

- Work only in `/home/user/wt/integ`. `$S` is the orchestrator's scratchpad named in
  your brief (holds `memgate.sh`, `briefs-integ/`, `integ/`).
- One shared dev server: http://localhost:3071/. Start only if it does not answer,
  from `apps/web`: `flock -n /tmp/macro-dev-3071.lock env VITE_DEMO_MODE=true
  VITE_DISABLE_BROWSER_TURSO_CACHE=true MACRO_DEV_HTTPS=false nohup setsid
  ../../node_modules/.bin/vite -c vite.config.ts --port 3071 --strictPort >
  $S/integ/vite-3071.log 2>&1 &`. Never kill it, never start a second. First load
  takes 1-2 minutes; heavy reloads 60-100 s.
- Every browser command and `biome check`:
  `bash $S/memgate.sh && flock /tmp/macro-integ-browser.lock <command>`. One page at
  a time (`--workers=1`), close the browser. 4 cores, about 13.6 GB.
- Scratch scripts are CommonJS `.cjs` (`require('playwright')`, `chromium.launch()`),
  kept outside `apps/web`. Never `playwright install`, `bun install`, `dev:prepare`
  or a new npm dependency (node_modules are symlinks).
- Never run tsc yourself: write paths to `$S/integ/tsc-request.txt`, read
  `$S/integ-tsc.txt`. "exit 137" means killed. Baseline: 13 errors in
  `src/features/openui/runtime`; any other error in your files is yours.
- The booking simulator holds four app copies (1.6-3 GB): one viewport and locale
  at a time, page-crash retries (up to 3). Never call a crash under load a bug until
  a calm rerun reproduces it.
- Dev-only behaviour (`import.meta.env.DEV`: sign-in fills the code, onboarding
  shows Bypass) is not drift; judge parity on the production demo build.

## Coordination with parallel agents

- Stay in your brief's area. Small edits to shared files (`locales/*`,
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
- Treat inventories, reports and `OPEN-FOR-VERIFY.md` as leads; confirm at HEAD.
  Check other branches for an existing fix (`git merge-base --is-ancestor <sha> HEAD`).
- Do not exceed about two agents per workflow, four in total.

## Known gaps (do not chase or cover)

Check `src/demo/README.md` Known gaps first. Known: CRM pipeline table empty after
board-and-back; discussion composer errors at the 101st character; database block
TypeError reading `rowId`; split router drops the first hash change after a
redirect; Routines from a conversation changes only the address; rail Agents entry
inert on Routines pages; 9 deals show "Unknown company"; under Original Macro a
database row in Drive > Shared with me does not open (re-test with
`agent-e2e --only=switch-brand,add-database-row`; it now hits every plain visitor).

## Verification checklist

Run on your final code; anything not rerun after your last edit is "not rerun".

- [ ] Start each run with `?demo-reset` (wait about 8 s for the reload).
- [ ] Desktop 1440x900 in DE, phone 390x844 (touch) in EN at minimum; all four
      combinations for UI changes; light and dark; reduced motion if motion changed.
- [ ] Plain URL as a real visitor: `navigator.webdriver` hides the shell, so a
      default Playwright shot proves nothing. Launch so `navigator.webdriver` is
      false (init script) or use `?demo-shell` without `?demo-tools`; state which.
- [ ] Plain checks in a fresh context or with `?demo-tools=off` (`DEMO_TOOLS`
      persists in localStorage `macro-demo-tools`, across tabs).
- [ ] Plain URL shows Original Macro, the product help menu, no demo surface.
      Tools mode checked separately (`?demo-shell&demo-tools` for agent suites).
- [ ] `bun src/demo/agent/e2e/agent-e2e.ts http://localhost:3071/ --gate`.
- [ ] `bun tests/demo-e2e/polish-i18n-brand.spec.ts http://localhost:3071/`.
- [ ] `bun src/demo/scripts/smoke.ts http://localhost:3071/ --routes=… --viewport=desktop|phone --locale=de|en --strict`.
- [ ] 0 page errors, 0 external requests, `window.__MACRO_DEMO__.unhandled` empty
      except the two known fallbacks; any new unhandled request is a defect.
- [ ] Screenshots saved to `$S/integ/shots/<label>/` and opened with Read; for motion,
      video frames described. Compare against macro main or the demo layer off.
- [ ] Changed agent targets: chapters rerun in DE and EN, desktop and phone, twice.
- [ ] Phone sheet changes: `tests/demo-e2e/demo-settings.spec.ts` on the phone.
- [ ] `bun run i18n:status` prints "de: up to date"; `bun run test -- src/lib/i18n`.
- [ ] `bunx vitest run --project demo <paths>` (baseline failures: `webmcp/read-tools.test`,
      2 of 5 in `tools-step.test`; app suites failing "Denied ID" count as not run).
- [ ] tsc requested via `$S/integ/tsc-request.txt`; no errors beyond the 13.
- [ ] Boot, frame or asset changes: Pages build under `/macro-offline-demo/`
      (`static-hosting.spec.ts`) and the single-file HTML (`scripts/offline-html/pack.cjs`)
      checked with 0 external requests, or reported unverified.

## When you finish

- Update in the same commit: `apps/web/src/demo/README.md` (URL parameters, Demo
  shell, App patches, Storage keys, Replays, Known gaps), `docs/demo/README.md`,
  `docs/demo/STATUS.md`; make sure every test file they name exists.
- Commit: Conventional Commit title, Why/What body, no names of real people or
  companies, the session's attribution lines, explicit paths.
- Push only when your brief or the user says so, and only to the `standalone`
  remote, never `origin` or `upstream`. Confirm
  `git rev-list --count standalone/integration/demo-next..HEAD` is 0. The Stop
  hook's "unpushed commits" warning compares with origin and is a false alarm.
- Report (at most 350 words) to `$S/integ/reports/<label>.md`: commit and checkpoint
  SHAs, what ran with numbers per layout and locale on final code, visitor vs
  automation mode used, what was not run and why, that you did not run tsc yourself,
  failures and gaps stated plainly. New app defects go to README Known gaps.
- To the user: German, plain, brief, with screenshots; say where each feature lives
  (plain, `?demo-tools` only, URL parameter only, agent only).
