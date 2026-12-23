# Offline demo (`src/demo`)

A build of the web app that needs no backend: every request the app makes is
answered inside the page from a seeded, persisted world (Alpenblick Software
GmbH in Vienna, signed in as Lena Hofer), in German and English. Nothing
leaves the browser, unless a presenter gives the live agent a Claude API key
([model backends](#live-agent)). Demo builds set `VITE_DEMO_MODE=true`; other builds
import an empty module instead and carry no demo code.

This file is the contract for everyone who adds a domain (documents, mail,
channels, tasks, CRM, calendar, AI, …) to the demo.

## Personal dashboards in the native UI

[Visual guide and offline build](../../../../docs/demo/dashboard-builder/README.md)

The builder is a demo tool: its entries (the sidebar's **Meine Dashboards**,
**Dashboard erstellen** under the Agents composer, the phone composer's grid
button, the artifact header's publish button and the records overlay) show
only with `?demo-tools`; the plain URL keeps Macro's sidebar, composer and
artifact header unchanged.

Open `?demo-dashboard-builder=1&demo-locale=de&workspace-shell=off&demo-tools&demo-clean&demo-hide=view-tours#/agents`
to start with the **Mein Tag** picker. The link applies only to the initial
Agents composer. It consumes its own parameter once, ignores deep links,
keeps existing drafts and never sends. On touch the sheet waits for the
signed-in profile and requires confirmation before replacing a draft.

Open `?demo-locale=de&workspace-shell=off&demo-tools&demo-clean#/agents` in the
offline demo. In the single sidebar choose **Meine Dashboards → +**. Select
**Standortvergleich**, adjust the name or blocks, then press
**Dashboard erstellen · N Bausteine**, which sends the prompt through the
composer's own send path (`send` prop from `NewChatPage.tsx`). **Im Chat
anpassen** only stages the prompt in the composer instead and never
overwrites a draft the viewer typed. No template sends automatically. On a
wide desktop the agent opens the regular HTML artifact beside the chat.
Narrow views can open the same artifact from the reply. The sidebar lists
only this viewer's personal dashboards. Its speech bubble targets a saved
artifact in a new chat. Existing unsent new-chat drafts are protected.

Each tile names its source and data time (`E-Mail · Stand 17.12., 22:40`);
a module without a value shows `–` and **Nicht verfügbar**, never 0. The
artifact header reads `N Bausteine · Stand … · Version N`; search and filter
appear only from eight blocks up. A saved version marks blocks added since the
previous version with **Neu** and scrolls to the first one, the chat answer
lists the change (`Version 2: + Netto-Cashflow (neuer Tab Liquidität)`) and
ends with **Als Nächstes zum Beispiel: …**, and the diff icon (**Änderungen**) in the
artifact header opens the version comparison against the previous version.
An unknown chat command answers with the closest blocks (**Meinen Sie …?**)
instead of failing silently; without a dashboard, module commands fall
through to the other providers.

The globe in the artifact header or the dashboard row's ellipsis opens
the publish dialog. Pick a revision, an audience (**Nur ich** by default,
**Mein Team**, **Mit Anmeldung**) and a subdomain label for a local
snapshot under `dashboards.example`, then confirm the release explicitly.
The audience is a stored label shown as a badge (**Privat**/**Team**) in the
artifact header and the sidebar; it does not change Drive access. Every
change of address, version or audience is kept in the release history
(`releases` on `GET /my-dashboards/:id`). Its version stays fixed while new
drafts are saved or restored. Click the address to open the published
snapshot, or download a standalone HTML copy of any selected revision.
Unpublishing removes the local pointer. It cannot revoke exported files.
Pin a dedicated sidebar entry to open the current working version. These
actions never provision DNS, host a public page, or change sharing rights.

Examples for the offline command provider in German and English

- `Erstelle das Dashboard „Standortvergleich“ mit Stornos pro Monat, Montagsvergleich.`
- `Ergänze Cashflow`, `Cashflow nach oben`, `Entferne Cashflow`
- `Create dashboard “Finance” with Cashflow, ROI.`, `Add Support tickets`

The six templates use the same 30 blocks. **Alle Module** includes 26 native
destinations, including Finance, four Drive filters, Agent pages and the Tasks
project view. Native gates determine navigation availability. Twenty views supply
aggregates from the signed-in demo world. Home, Finance, For you, Passwords,
Activity and Integrations only open their original view. The catalog is defined in
`handlers/documents-editors/generate/artifacts/dashboard-catalog.ts`.
`dss/module-metrics.ts` reduces requested rows to fixed labels and counts.
No message content, contact names, vault entries or connection credentials
enter the charts. Ten separately labelled sample blocks cover static scenarios.
On touch devices open the grid icon on the Agents composer. Review the
staged prompt before sending it with the native arrow. The same sheet also
lists previously saved boards. On desktop choose the launch arrow in the
catalog to inspect a module next to the generator.

Compare two revisions in **Versionen und Freigabe**. Choosing a previous
revision as a template creates an independent private artifact, re-reads
current module values and does not inherit the published address or pin.
Restoring a revision uses its saved values. A stale version or conflicting
publication and pin settings require a refresh before retrying.

The editing dialog can explicitly refresh values or change the selection
and order. Each write creates a new revision without moving a published
pointer. The demo has no background refresh. Each revision saves its ordered
block IDs, self-contained overview and applicable native detail scenes. The
seven original HTML pages use their own demo controls and local calculations.
Opening a page is independent of the model. The HTML export contains just
the overview. All data is synthetic. The native
artifact viewer, versions and restore actions use the existing document
endpoints. Restore creates a new revision. Reloading preserves the data
in the same browser profile and origin until a demo reset or data wipe.
The offline provider accepts a limited set of commands. No live model,
third-party dashboard service, customer database or production ACL is
required or tested by this demo.

## Finance pane

Offline builds include `#/finance` by default, independently of `?demo-tools`. Set `VITE_DEMO_FINANCE=false` to omit the entry. Both the route and the component registry use the same gate as the rail, mobile dock and demo panel. The Kira brand's world leaves the page out ([World packs](#world-packs-seedworld)). The page uses the split router's `finance` namespace for the quarter, section, filter and detail. The receipt ledger is scoped by team, viewer and quarter. The separate Wise and Erste Bank examples are scoped by viewer in the same local store. A full demo reset removes it. Fetching a source only proposes matching sample receipts. Confirming a follow-up creates a regular task in the demo's task table. See [flow and coverage](../../../../docs/demo/finance-review.md).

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
# base, no source maps, the Demo button at rest (VITE_DEMO_PAGES=true, see
# "Hot corner on the plain page"), then .nojekyll, 404.html and the size checks.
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
A worktree whose `node_modules` link into another checkout works too: the dev
server also allows the folders those links point to (`linkedDependencyRoots`
in `vite.base.ts`), so fonts and WASM from linked packages don't answer 403.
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

### URL parameters (read before the hash)

The address always names what the page shows (`url-state/`): copy it, reload
it or open it elsewhere and the same page opens, in the same brand, colour
mode, themes, language, parts, focus mode, logo, UI kit, desktop tabs and
workspace theme, on the same view (the view and its splits live in the hash,
`#/<route>?layout=…`, which the split router keeps). Two kinds of parameters:

- **State** (`url-state/params.ts`, `OWNED_KEYS`): `demo-preset`, `demo-hide`,
  `demo-show`, `demo-brand`, `demo-locale`, `demo-theme`, `demo-light-theme`,
  `demo-dark-theme`, `demo-mono`, `demo-tools`, `demo-focus`, `demo-ui`,
  `demo-logo`, `demo-desktop-tabs`, `workspace-shell`. Each feature reads its
  key on every load and stores it only when it differs from what is stored;
  the key stays. While the page runs, `url-state/sync.ts` (started by the
  installer) rewrites these keys, in that order, whenever the state changes:
  every value equal to its default is left out, so the plain page keeps the
  plain URL (macro main) and a branded page names only its kit. A key the
  address leaves out keeps what this browser stored. The sync only calls
  `history.replaceState(history.state, …)`: never a new history entry, never a
  different hash, and the router's history state stays; after Back or Forward
  it writes the live state over the restored entry. Device frames (studio,
  booking simulator, UI kit live frames) and the onboarding preview never
  write an address, and `frameAddress` (`studio/frame.ts`) leaves state and
  actions out of a frame's own address (`stripUrlState`). State without a
  signal (the boot snapshot's kit, `DemoMeta.language`) reports changes
  through `url-state/notify.ts`; code that reloads calls `flushUrlState()`
  first, so the reload carries the new state. The live agent's API key is
  never in the URL.
- **State code** (`?s=<code>`, `url-state/code.ts`): the sync does not
  write the keys above one by one but packs them into one value, like a
  packed cookie, so a copied address (`?s=…#/tasks`) opens the same page
  1:1 in a fresh browser. Only `demo-tools` and `workspace-shell` stay
  readable beside it (`READABLE_KEYS`; the shell's flag reads its key while
  the startup modules load, before the installer runs). The code is a
  versioned JSON payload (`{v: 1, p: {<key without "demo-">: value}, kit,
  themes, sidebarCollapsed, tabs}`), packed with
  `CompressionStream('deflate-raw')` and written base64url behind `z`, or
  uncompressed behind `j` where that is shorter, where the browser cannot
  compress, and for a write before a reload (`flushUrlState`); the first
  write after such a load compresses it. Typical lengths: about 40
  characters for one changed setting, about 165 for Kira, dark and two
  desktop tabs, 1–2 KB with a custom kit. Beside the readable state it
  carries what no key can name (`url-state/carry.ts`): the applied kit's
  definition when it is not a bundled preset as bundled (a custom or edited
  kit, without generated scales, importer extras, logos beyond 8 KB for all
  of them together and uploaded font files, which fall back to their family
  name), custom app
  themes picked per mode (`macro-user-themes`), the single sidebar's
  collapsed rail and the desktop tab list. Never the session, the person,
  uploaded files, studio drafts or keys. On load the installer first writes
  the code's state into the address as readable keys (`url-state/boot.ts`,
  `expandStateCode`; a readable key the address already names wins over the
  code, so a key typed or appended beside `?s=` applies, and it takes with
  it what only the code carried for the replaced value: the coded brand's
  custom kit, or the custom theme of that mode), so every feature applies
  it as it applies a hand-written link and as idempotently: a reload with
  the same code wipes and reloads nothing. After the boot wipe `applyCarriedState`
  stores what only the code carries: a carried kit becomes the boot kit and
  the studio's store imports it through the brand.json path and applies it
  (an equal kit already there is reused, a taken id gets a new one); a
  carried theme is added and picked; carried tabs are written for the
  person once the world has loaded. A code that cannot be read (cut off,
  edited, unknown format) is dropped, the rest of the address applies, and
  one toast says so (`demoSettings.stateCodeUnreadable`). A code is input
  from whoever made the link: codes over 32 KB are not read, at most 20
  tabs of 8 panes apply, a carried theme applies only when its tokens are
  plain colour values (no `url(`, `;` or braces), and a kit's font family
  and fallback are cleaned where they enter the stylesheet
  (`studio/engine/kit-style.ts`); logos render through the studio's SVG
  sanitizer as they do for an imported brand.json. Readers accept a
  later version's code for the fields they know and ignore the rest.
  Hand-written readable links keep working; the sync turns them into a
  code once the page runs. The plain page writes no code, and a reset
  strips it with the rest of the state (`stripUrlState`). Not carried:
  sidebar widths and list filters or sorts, which have no stored key a link
  could restore cleanly.
- **Actions** (`ONE_SHOT_KEYS`): `demo-reset`, `demo-start`, `demo-return`,
  `demo-tour`, `demo-tour-mode`, `demo-tour-act`, `demo-tour-speed`,
  `demo-live*`, `demo-dashboard-builder`, `demo-connect`, `wt-intro`. Applied
  once and removed; never written back, but for an open tutorial's
  (`demo-tour-mode`, below).

The presenter's copied link (`settings/link.ts`, `demoLink`) writes the same
state keys with the same encoders (`serialize(…, 'link')`), plus the actions
it carries; the link card copies it packed into a state code (`packedLink`,
with the kit's definition when the kit is custom or edited), and „Aktuelle
Ansicht teilen“ copies the page's own address with its code
(`currentViewLink`), without `?demo-tools`, actions and frame keys.

| Parameter | Effect |
| --- | --- |
| `?s=<code>` | The state code: the whole demo state in one value (see **State code** above). Written by the sync instead of the readable state keys; read on load before them, winning over a readable key of the same name. An unreadable code is dropped with one toast. Never written by a frame, the onboarding preview or the plain page; removed by a reset. |
| `?demo-reset` | Reseeds every world, clears the app's storage, signs in as Lena. |
| `?demo-start=signed-in` | Clean app, signed in as Lena (the default). |
| `?demo-start=onboarding` | Clean app, signed in as the new hire Clara Neumann (`tutorialComplete: false`): the real onboarding runs. |
| `?demo-start=signed-out` | Clean app, signed out: the real welcome and login pages. Continue on the email step signs in at once: the backend hands over the code and the app verifies it, so no code is asked for (`email-login.ts`, `auth-requests.ts`); the code step appears only if that fails; Google/Microsoft sign in Lena, sign-up starts Clara's onboarding. |
| `?demo-locale=<language>` | Loads that locale's world (`de` or `en`, by language) and interface language. State: kept in the address while the person has chosen a language (`DemoMeta.language`); a language that follows the browser writes none. On load (`lifecycle.ts`, `applyBootParams`) a value equal to the stored locale and language changes nothing; another language of the same world only sets the interface language; another world is a switch as at runtime (`pendingWipe` with `scope: 'caches'`, worlds and preferences kept). With `?demo-reset` or `?demo-start` it is applied with their full wipe and removed with them. |
| `?demo-brand=<kit>` | Opens the demo in that Branding Studio kit (`kira`, `fintaro-workspace`, `macro` for Original Macro; `studio/engine/brand-request.ts`). A branded demo (this link, or a kit picked in the studio) opens in German and in light mode unless the visitor chose a language or a mode (`studio/engine/brand-defaults.ts`): a branded boot without `?demo-locale`, for a visitor without a chosen language outside the German world, boots as if the link carried `?demo-locale=de`; with no stored theme mode it stores `light`, and gives the system's mode back once the app is Original Macro again and the mode is still that `light`. Picking a branded kit switches the mode at once; the language it only offers, once per page, in a toast (`studio/engine/kit-language.ts`), since a reload would end a live agent run or the booking simulator's kit swap: **Switch to German** saves the studio and reloads into the German world, **Keep language** records the current language as chosen, and without an answer the next boot opens in German. Original Macro keeps macro main's defaults. State: stays in the address while that kit is applied (Original Macro writes none); a link's kit is applied only when it differs from the applied one, so a reload changes nothing. A custom or edited kit travels inside the state code (`?s=`, below), so another browser imports and applies it. Applying a kit keeps a theme the person picked (a built-in one other than Macro's default for that mode, `keepsPickedTheme` in `studio/engine/app-theme.ts`). |
| `?demo-theme=light\|dark\|system` | Opens the demo in that colour mode (`studio/engine/theme-request.ts`; also `hell`, `dunkel`, `auto`): written to the app's theme setting (`macro-theme-mode`, Settings > Appearance), which also picks the applied kit's light or dark theme. Read after the boot wipe, before the branded light default, and counts as the visitor's choice: a branded boot keeps it and an Original Macro boot does not give it back. State: written only when it differs from the default (`system` for Original Macro, `light` for a kit), so a branded page in `system` writes `demo-theme=system`; an unknown value changes nothing. |
| `?demo-light-theme=<id>`, `?demo-dark-theme=<id>` | The built-in theme for light and dark mode (Settings > Appearance), by id or its slug (`macro-light`, `macro-dark`, …; `themeIdFromParam`), read in `studio/engine/theme-request.ts` (`applyAppearanceParams`) into `macro-light-theme` and `macro-dark-theme`. State: written for a built-in theme other than Macro's default; a kit's or a custom theme writes none. |
| `?demo-mono=1\|0` | Monochrome icons (`enable-monochrome-icons`, Settings > Appearance; `switchParam` words). State: written while they are on. |
| `?demo-tour[=<chapter>]` | `?demo-tour` or `?demo-tour=tour` starts the full tour on load. A known chapter ID starts that chapter. A tour enables tools for this page only. An invalid or repeated tour parameter, or a tour paired with `demo-tools=off`, cancels pending tours and ignores the accompanying speed. A valid link waits up to five minutes for the agent to load (`agent/runtime/tour-link.ts`). `?demo-tour-speed=slow\|normal\|fast\|turbo` also works alone. |
| `?demo-tour-mode=lernen` | With `?demo-tour=<chapter>`: a show as a tutorial, to see and then to do (*Make a tutorial* under [Live agent](#live-agent)). Any other value, or a chapter that is no show, plays the chapter. While the tutorial is open, however it was started, the address keeps `demo-tour`, `demo-tour-mode` and `demo-tour-act=auswahl` (the tiles to choose from), so a reload opens it again; they go once it is left, or the demo restarts (`openLesson` in `agent/runtime/tour-link.ts`). |
| `?demo-tour-act=<act>` | With `?demo-tour=<chapter>&demo-tour-mode=lernen`: begins the tutorial with that act, on the act's own example. Without the mode the show begins there, too, on the same example, and everything is taken back at the end. |
| `?demo-ui=<kit>` | Opens a [UI kit variant](#ui-kit-variants-variants) (`warmthunder`, `warmthunder-tabs`) without the demo's tools (`variants/ui-request.ts`): read after the boot wipe and remembered under the world prefix (`macro-demo:world:ui-kit`). Only the kit the link named opens; the panel list stays a tool. `macro` (also `original`, `off`) forgets it; `?demo-reset` does too. State (`variants/ui-request.ts`): read on every load and kept in the address; a page without a route is put on the kit's route, one that shows a route keeps it, so a reload or a copied address stays on its view. `macro` and an unknown value go from the address. The kit's theme from `?demo-theme` is handed over only when the link names another kit than the remembered one. Warmthunder keeps its own arrangement in its route's hash query (`#/variants/warmthunder?wt-tab=…&wt-split=…&wt-windows=…&wt-layout=…&wt-reveal=…&wt-focus=…&wt-theme=…`, `variants/warmthunder/intro.ts`), each written only when it differs from the kit's default; parameters before the hash move there once read, and `wt-intro` is one-shot. Combines with `?demo-brand`, `?demo-locale`, `?demo-theme`; with `?demo-theme` the kit's own theme setting opens in that mode too (`system` is the kit's Auto), kept under `macro-demo:world:ui-kit-theme` until the kit takes it (`takeUiKitTheme`). |
| `?demo-focus=classic\|reveal\|focus\|stage\|quiet` | How the demo presents itself, in the tour and while it is used ([Focus modes](#focus-modes-focus); also `aufbauen`, `fokus`, `bühne`, `ruhig`, `klassisch`). Stored for this viewer (`macro-demo:focus-mode`), read after the boot wipe so a reset link can carry it; an unknown value changes nothing. State: written when it is not `classic`. Works without `?demo-tools`. |
| `?demo-logo=workspace\|classic` | Where a Branding Studio kit puts its logo in the desktop sidebar (`studio/engine/logo-request.ts`; also `kopfzeile`, `klassisch`). `workspace`, the default: a 56px workspace header with the 22px wordmark at the left edge of the nav icons, level with the pane titles, the collapse button shown on hover or keyboard focus, and the kit's mark on the collapsed rail's expand button, on the same line (the icon comes back on hover). `classic`: the wordmark beside the collapse button and no mark on the rail. Original Macro renders Macro's own header with either. Stored for this viewer (`macro-demo:logo-variant`), read after the boot wipe. State: written while a kit is applied and the variant is not `workspace`; `?demo-reset` brings `workspace` back; an unknown value changes nothing. Works without `?demo-tools`. |
| `?demo-gallery` | Opens the [demo gallery](#demo-gallery-gallery) (`gallery/request.ts`) without the demo's tools: the installer puts a page without a route on `#/demo-gallery` (one that shows a route keeps it, `boot-route.ts`) and the parameter stays in the address, so a reload stays there and the links it opens (new tabs, without it) are the demo plus their own choices. A deliberate demo page like `?demo-ui`; the plain URL never shows it. With `?demo-tools` the route also opens from the demo controls. |
| `?demo-map=1` | Opens the [Netzplan](#netzplan-netzplan) (`netzplan/request.ts`) without the demo's tools, like `?demo-gallery`: the installer puts a page without a route on `#/netzplan` (one that shows a route keeps it, `boot-route.ts`) and the parameter stays in the address (the hash routes never change the query), so a reload or a copied address stays on the view it shows. It counts as a start choice (`START_PARAMS`, `ui/state.ts`), so a link with `?demo-tools` too opens without the start dialog. The plain URL never shows it. With `?demo-tools` the route also opens from the demo overview's card. |
| `?meeting-live=de\|en` | Replaces the whole app with the Meeting Live page (`studio/brand-root.tsx`, `meeting-live/`): `DemoBrandRoot` renders only the meeting, without the router, the app's providers, the demo shell or a tour. The value picks the meeting's language; another value or none takes the interface language's. Works without `?demo-tools` and stays in the address, so a reload opens the meeting again; leaving the meeting removes it. The AI it invites is the brand's house AI, else Fintaro (`meeting-live/ai-name.ts`). With `?demo-tools` the start dialog and the demo overview open it (`meeting-live/entry.tsx`). The plain URL never shows it. |
| `?demo-dashboard-builder=1` | One-shot, only on `#/agents` and only with `?demo-tools`, whose builder entries read it: opens the [dashboard builder](#personal-dashboards-in-the-native-ui) in the new-chat composer with the **Mein Tag** template selected (`my-dashboards/launch.ts`; on touch the phone composer's sheet). Read when `my-dashboards/launch.ts` loads and taken out of the address at boot (`releaseBuilderParam`, the router's history state kept), so a copied or reloaded address never opens the builder again. Another value, another route or a move away before the builder mounts leaves it unused. |
| `?demo-fast` | No simulated latency or scripted delays (stays in the URL). Tests use it. |
| `?demo-frame=desktop\|phone\|tablet` | Only inside an iframe: a Branding Studio device frame (`studio/frame.ts`; stays in the URL). Phone and tablet answer pointer and hover media queries as a touch device, so the app takes their layout; every frame keeps out of the page's history and takes `?demo-scheme=light\|dark` (below) for its own scheme. |
| `?demo-frame-kit=draft\|saved` | Only inside a device frame: show the studio's unapplied draft of the applied kit (else the kit as saved), or the kit as saved, for before/after (`studio/engine/draft.ts`). Such a frame only follows the page: it writes no boot snapshot, saved kits or brand request (stays in the URL). |
| `?demo-shell` | With `?demo-tools`, shows the demo shell under automation (`navigator.webdriver`), where it is hidden so other suites see the plain app. Never shows it without `?demo-tools`; without them it lets the [hot corner](#hot-corner-on-the-plain-page) work under automation (stays in the URL). |
| `?demo-clean` | Hides the demo shell and the hot corner (also the Pages build's pinned Demo button and its phone More row), for screenshots (stays in the URL). Without `?demo-tools` the shell is hidden anyway. |
| `?demo-chrome=none` | Only inside an iframe: the app draws no navigation chrome (no single sidebar, rail or phone dock) and its content card fills the frame; `variants/frame-nav.tsx` reports and drives the navigation for the page around it instead (`mode.ts`, `demoFrameChromeless`; stays in the URL). Warmthunder's live frame loads with it. |
| `?demo-layout=float` | Only with `?demo-chrome=none` inside an iframe: Macro's split panes are floating windows over a transparent desk (`mode.ts`, `demoFrameFloating`; `variants/kit/float/`; stays in the URL). A window desktop's live frame loads with it. |
| `?demo-sim` | Only inside an iframe: marks a booking simulator frame, which joins the simulator's store bridge (`booking/bridge.ts`; stays in the URL). |
| `?demo-scheme=light\|dark`, `?demo-tz=<zone>` | Only inside an iframe: the frame's color scheme and default time zone, independent of the parent page (`booking/frame-env.ts`; stay in the URL). |
| `?demo-preset=<id>` | What the demo shows ([Tailor the demo](#tailor-the-demo)): a built-in preset (`original`, `sales`, `communication`, `minimal`, `dashboards`, `synclogin`) or a saved set of this browser. Applied and stored before the app loads, when it differs from the stored choice. State: written as a built-in preset plus what differs from it (`choiceParams`), and left out when the parts equal the default (none hidden, or a kit's own choice); a saved set travels by its parts. |
| `?demo-hide=<id>,…`, `?demo-show=<id>,…` | Parts (`settings/parts.ts`) hidden or shown on top of the preset (or of the stored choice without one). With `?demo-reset` they apply after the reset. State, with `?demo-preset`; the same parts keep the stored choice and who made it (`computeBootChoice`). `simulation` is an alias of `demo-simulation` (`PART_ALIASES`), so `?demo-show=simulation` starts the [simulation](#simulation-simulation). |
| `?demo-tools` | Turns the demo's tools on (`tools.ts`, `DEMO_TOOLS`): the [demo shell](#demo-shell), the [live agent](#live-agent) with its entry points and test hook, the Branding Studio's entry points, WebMCP and the local-AI panel. Off by default: the plain URL is macro main with the original brand and nothing else, except the [hot corner](#hot-corner-on-the-plain-page), which shows the Demo button only while a mouse is at the bottom right (at rest in the GitHub Pages build, `VITE_DEMO_PAGES=true`), and the [Finance pane](#finance-pane) (`VITE_DEMO_FINANCE=false` leaves it out). Stays in the URL and is remembered in localStorage (`macro-demo-tools`, shared by the origin's tabs); `?demo-tools=off` turns them off again. State: kept in the address only while it already names them and this browser remembers them; the sync never adds it, so a copied address does not turn the presenter's tools on in another browser (a tour turns them on for one page only and writes none). |
| `?workspace-shell` | Turns the workspace shell on (`WORKSPACE_SHELL`, `features/workspace-shell`): its own frame and pages over the app on two levels — the employees' workplace (dashboard, communication over the app's channels, brain, sandbox, cockpit, workshop, delivery notes) and the IT's area (overview, CEO agent, digital team, approvals, rights, order, setup). `?workspace-shell=<name>` names its wordmark. Its backend is `handlers/workspace/` (`/dss/workspace/…`), which fills a finished company once on first read; the demo person `max` is the IT admin, switch person from the sidebar footer. Off by default; remembered in localStorage (`macro-demo:workspace-shell`, kept across language and start switches). `?workspace-shell=off` turns it off, and so do a reset, Original Macro (picked in a brand picker or linked as `?demo-brand=macro`) and every look card. Stays in the URL. Also a selectable theme: the Workspace theme row in „Demo anpassen“, the overview card and the link builder switch it with a reload ([Workspace theme](#workspace-theme-workspace-theme)); State: the sync writes the new choice into the address before that reload (without a running sync the parameter is removed, or it would win again). |
| `?demo-desktop-tabs`, `?demo-desktop-tabs=off` | Shows Macro the way the installed desktop program does ([Desktop tabs](#desktop-tabs-desktop-tabs)): a tab strip in the title area and one split layout per tab. `=off` turns it off. Remembered in localStorage (`macro-demo:desktop-tabs`; `=off` removes only that key), written only when it differs; State: written while it is on; works with the demo tools on or off, inert on touch devices and in demo frames. |
| `?demo-connect=1`, `?demo-connect=host#pair=…`, `?demo-connect=join#pair=…`, `?demo-connect=join#offer=ML2.…` | Opens [Live together](live-together/README.md): the start, a host's invite, a guest connecting to the host at once, or a scanned direct invite that connects only after **Join**. `public/demo-live/client.js` takes them out of the address before the app routes. |
| `?demo-live=<scene>`, `&demo-live-agents=<n>`, `&demo-live-speed=slow\|normal\|fast` | Starts a live editing scene once the app is shown ([Live editing](#live-editing-live-edit)): agents write into a real file while you watch. Removed from the address, so a reload does not play it again; works with the demo tools on or off. An unknown scene id says so in a toast. |

## How it works

`src/index.tsx` imports `@app/demo-install` first. `vite.base.ts` aliases it
to `install.ts` in demo builds and `noop.ts` otherwise. The installer, before
any app module runs: applies URL parameters and pending wipes, sets the login
and language hints from `localStorage['macro-demo:meta']`, replaces `fetch`,
`XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `window.open`
(and the `location` of windows it opens empty), media `src` setters, link
clicks, form posts and script navigations (`location.href = …`, through the
Navigation API) (`runtime/network.ts`, `runtime/media.ts`),
and exposes `window.__MACRO_DEMO__`. A production build cannot keep the
"before any app module" promise for code the app shares with the other HTML
entries: the startup chunks run it first, the theme signals among it, so the
installer re-reads the theme keys it wrote into them
(`studio/engine/theme-resync.ts`). It then loads every domain
(`handlers/*/index.ts`) and seed (`seed/*.ts`) with `import.meta.glob` and
loads the world. Every route waits for that (`store.ready`). Between the
brand and the world, `applyBootWorldPack` (`store/world-pack.ts`) picks the
cast of the boot ([World packs](#world-packs-seedworld)).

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
in demo HTML (`vite-plugin.ts`) blocks whatever would slip past. Its
`connect-src` allows `https://api.anthropic.com`, which only
`fetchModelProvider` (`runtime/network.ts`) calls, for the live agent's
Claude backend; it refuses any URL but `/v1/messages` and `/v1/models` there
and sends no cookies or referrer. It also allows the Branding Studio's
optional font catalog, `https://api.fontsource.org` and
`https://cdn.jsdelivr.net`, which only `fetchFontCatalog` calls, for the
family list and latin font files, and only after a presenter loads the
catalog ([Branding Studio fonts](#branding-studio-fonts)); it refuses every
other address there and sends no cookies or referrer.

Everything the demo could not answer properly is recorded in
`window.__MACRO_DEMO__.unhandled` (kinds `openapi-fallback`, `not-found`,
`external`, `socket`, `graphql-default`, `graphql-error`, `blocked-navigation`,
`handler-error`) and logged once as `[demo] unhandled`. That list is a domain's
to-do list.

### Branding Studio drafts and live preview

Edits in the studio are a draft (`ui/context.tsx`, `engine/draft.ts`): the
page shows it at once (applied with `persist: false`, so the boot snapshot keeps
the saved kit), and the studio's top bar offers **Before** (hold the saved kit on
the page), **Discard** and **Apply** (save it as the kit, for every tab and the
next boot). Closing the studio shows the saved kit again; the draft waits for the
next visit. **Devices** shows the real app in iframes at desktop (1440 × 900),
phone or tablet size: the draft in light and dark side by side, or the saved kit
beside the draft (before and after) in the page's mode. Two frames at most, since
each runs the whole app; frames follow draft changes through storage events.

**Live components** (`#/branding-studio/live`, `ui/sections/live-components.tsx`)
renders the examples of the app's component gallery (`/app/component/ui`, the
`*.docs.tsx` pages of Button, Input, Select, Dropdown, Toggle Switch, Checkbox,
RadioGroup, Tabs, Card, Badge, Toast and Dialog) in the draft kit, light and dark
side by side, usable. Each board scopes the kit with inline variables and
`data-theme-light` (`ui/scoped-kit.ts`, shared with **Components**), so the
studio keeps its own look; menus, selects, dialogs and tooltips a board opens
portal to `<body>` and get the board's look from `ui/portal-scope.ts`. The
examples keep the gallery's English sample text; the section loads lazily.
`live-components.test.tsx` checks that every listed example still exists in the
gallery, that the boards mount and follow kit changes, and the overlay scoping.

### Branding Studio kits

The studio's gallery (`studio/ui/sections/gallery.tsx`) shows every kit and
app theme as cards, or with „Karten / Liste“ in its header as the demo
views' list (`gallery/view-list.tsx`): one row per kit with its light and
dark thumbnails at half size, name, status and note, Apply and its More menu
(`KitRow` in `studio/ui/components/kit-card.tsx`), and one row per app theme.

`studio/presets/*.json` are written by `studio/scripts/build-presets.ts`;
regenerate them rather than editing by hand. The official Kira Secure Suite
(`kira`) and Fintaro (`fintaro-workspace`) kits come from their brand repositories at a
pinned commit, read with `git show`, so pass the checkouts:
`bun apps/web/src/demo/studio/scripts/build-presets.ts --kira-repo <kira-garage> --fintaro-repo <fintaro>`.
Without them the script keeps both files, and only rebuilds Kira's square
marks from its own wordmark (`kiraLogos`): the brand's favicon is the whole
lettering in a square, so the in-app mark is the wordmark's K in
`currentColor`, and favicon and app icons are that K in ink on a gold tile.
Each kit's `source.notes` names the files it took and the few it derived (a
mark in `currentColor`, an inverted logo). A rendered logo leaves out the
file's own `<title>` (`svgParts` in `engine/svg.ts`), which the browser would
show as a second tooltip; a wordmark is named by the app's name instead.
KIRA's fonts (Wix Madefor Display,
Instrument Sans) are the `@fontsource` 5.3.0 files KIRA ships, under
`studio/fonts/<id>/` with their OFL. Both kits set every light and dark
theme colour themselves: Kira Secure Suite's dark mode (KIRA defines none) is
built on KIRA's ink, slate, paper and gold; Fintaro is white with navy and
periwinkle in light mode and black with the blue of navy's scale in dark mode.
`studio/presets/presets.test.ts` checks text, muted text, links and primary
buttons at 4.5:1 in both modes. The four Kira kits also open the Kira brand's team
([World packs](#world-packs-seedworld)). `fintaro-website` is a website import
(`studio/scripts/brand-from-url.ts https://fintaro.ai`); the three
`kira-editorial`/`-sculptural`/`-bento` kits are outdated drafts kept for
comparison. The script also designs the fictional companies: the demo world's
(`COMPANIES`, gallery "Demo companies") and six example brands by industry
(`EXAMPLE_COMPANIES`, gallery "Example brands", `PRESET_GROUPS.examples`): a
law firm (`grauwald`), a clinic (`auenfeld`), a joinery (`fichtenried`), a
payments company (`brueckwerk`), a hotel (`mirensee`) and an architecture
office (`hangweg`). They have no records in the seed; each mark is drawn from
plain shapes in `studio/scripts/company-logos.ts` (brand colours, one colour,
app icon), the wordmark is set in the kit's bundled heading font, and the
engine derives both themes. The script also writes `studio/presets/revisions.ts`, each
preset's `updatedAt`: boot skips a stored snapshot of an older revision of a
preset (the app starts as Macro until the studio applies the current kit),
so a kit change never paints the old colours or name. Bump the kit's
`updatedAt` in the script whenever its colours, name, fonts or logos change.

**Create brand** (Gallery > Create brand, `ui/sections/create-brand.tsx`)
builds a new custom kit from a website address, pasted page source, an
uploaded logo, brand colours and a bundled font, in any mix.
`studio/import/create.ts` runs the pipeline: the site importer
(`import/site.ts`; offline a bare address fails and creation carries on with
the other inputs), logo placement (a white twin by `recolorSvg` or a raster
silhouette only when the logo fades on the dark sidebar, never for white
lettering on its own fills, which keeps the original and warns instead; an
inked or black light-mode copy of a white logo; a square mark also fills the
icon slots), the
brand colour on primary buttons, and `fixAllPairs` on both themes. Its report
lists the recognition checks (logo top left, brand colour on primary, brand
font) and the contrast checks (text 4.5:1, controls 3:1), plus every automatic
fix with the before and after colour; the kit keeps it in
`extras.brandCheck`. `scripts/brand-from-url.ts --check` prints the same
report on the command line. The `demo-brand-kit` skill
(`.agents/skills/demo-brand-kit/SKILL.md`) walks a coding agent through
adding a bundled preset end to end.

## Adding a domain

Create `src/demo/handlers/<domain>/index.ts` (and `src/demo/seed/<domain>.ts`).
Nothing shared needs editing: both folders are loaded by glob. A domain module
may import app modules (types, mappers); keep it free of side effects beyond
registering.

### Branding Studio fonts

The studio bundles two tiers of open-source fonts, all self-hosted:

- **Core faces** (`studio/fonts/<id>/`, `registry-data.ts`, about 30 families
  in latin and latin-ext): what kits, the logo editor and Create brand use
  (`BUNDLED_FONTS`).
- **Library** (`studio/fonts/library/<id>/`, 225 OFL-1.1 or Apache-2.0
  families: 64 sans, 39 serif, 13 slab, 27 mono, 44 display, 38
  handwriting): latin woff2 only, about 6.6 MB of font files, each family
  with its licence file (which holds the copyright notice).
  `library-data.ts` records each family's SPDX licence, `@fontsource`
  package and version, weights and file sizes.
  `bun apps/web/src/demo/studio/scripts/build-font-library.ts` writes it from
  the families named in `library-list.ts` (which also holds the "Popular"
  order), from `@fontsource` / `@fontsource-variable` on jsDelivr; it takes a
  variable file when it is at most 1.4× the static regular and bold pair. A
  family already in the data keeps the package and version its `source`
  names, so a rerun writes the same files; `--update` takes the latest
  versions, and new families always do. `--only id,id` rebuilds some
  families, `--latin-ext` adds that subset (about 11 MB in all). Edit the
  list and rerun it rather than editing the data. The library stays out of
  the startup bundle: `fonts/index.ts` and `font-faces.ts` know only the core
  faces until `fonts/library.ts` loads and registers the library's lookups,
  files and `@font-face` rules. The studio imports it (`ui/route-view.tsx`);
  boot and `applyBrandKit` call `ensureKitFontFaces`, which loads it lazily
  only for a kit naming a library family. A face costs nothing until
  something renders it.

**Font library** (Typography page, `ui/sections/font-library.tsx`,
`font-browser.tsx`): role tabs (headings, body text, monospace), search,
category and sort (popular, A–Z) over every bundled family, uploads and the
system font. Each row shows the family's name and a sample in its own face,
loaded when the row nears the viewport (one `IntersectionObserver`) with a
shimmer until then; rows scrolled past cancel their load. Pointing at a row,
moving to it with the arrow keys, or the row in the middle of the list while
scrolling shows that family for the role over the whole app (`previewFont`
in `ui/context.tsx`, which rewrites only the kit stylesheet with
`showKitStyle`), after a short debounce and once its regular and bold faces
have loaded; leaving the list or Escape shows the kit's font again, and a
click, Enter or **Use** puts it into the draft. Over Original Macro, which
cannot be edited, a preview writes only that role's font variables
(`showOriginalFontPreview`, `fontPreviewStyleSheet`), so the rest of the app
stays as it ships and leaving removes them; a pick there duplicates the kit
first and puts the family into the copy. On touch the first tap
previews and shows **Use**, the second tap commits; phones, where the
studio only switches brands and checks contrast, list the font library
between the two (`ui/views/mobile/studio-view.tsx`). A pairing card shows the
headings over body text in the fonts on screen, and the picked family's
licence and package show under it. `fonts/loader.ts` loads faces through a
queue (four at a time, previews first), keeps each face loaded once, and
records one `studio.font.load` span per family load (`font.family`,
`font.source` bundled or catalog, `font.purpose`, `font.faces`,
`font.bytes`, `font.duration_ms`, `font.outcome`), nothing about the person
or workspace.

**Online catalog** (`fonts/catalog.ts`, opt-in): under the list, "Load the
full open-source catalog — fetches fonts from jsDelivr" adds Fontsource's
catalog (about 1,800 more families) from `https://api.fontsource.org/v1/fonts`,
with latin faces from `https://cdn.jsdelivr.net/fontsource/fonts/`. Nothing
is fetched until a presenter clicks it; the choice is per browser
(`macro-demo:studio-font-catalog`, `'on'`) and **Turn off catalog** removes
it. Requests go through `fetchFontCatalog`, which allows only those exact
addresses, without cookies, referrer, query or anything about the person or
workspace. Picking a catalog family downloads its faces into the person's
uploaded fonts (`studio.font_catalog.add` span), so the kit works offline
from then on; `studio.font_catalog.load` times the list. Each role keeps
its own latest pick: a later pick for the same role cancels a download still
running for it, while picks for other roles go on; a kit switch or leaving
the section cancels every download and takes back the family it previewed. The page keeps the 150 most recently used catalog
faces in `document.fonts` (`CATALOG_FACE_LIMIT` in `browser-backend.ts`),
never evicting the kit's or the previewed family; an evicted row loads again
when it scrolls back into view.

Tests: `fonts/fonts.test.ts` (library contents and licences),
`fonts/loader.test.ts` (queue, priority, cancellation, cache, span),
`fonts/catalog.test.ts` (addresses, parsing, weights, search, category,
sort) and `ui/sections/font-browser.test.tsx` (hover, keyboard and touch
preview, restore and commit).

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
  destination, is blocked with a toast that names no demo (it shows on the
  plain page too) and recorded as `blocked-navigation`.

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
- The people and the team belong to the active world pack, the companies are
  in `seed/world.ts` (`DEMO_PEOPLE`, `DEMO_VIEWER` = the signed-in user,
  `DEMO_NEW_HIRE`, `DEMO_TEAM`, `DEMO_DOMAIN`, `DEMO_COMPANIES`,
  `findDemoPerson`, `demoPerson(key)`); user ids are `macro|<email>`, pictures
  are `data:` SVG initials. Ask for a person by the seed's own key
  (`ctx.person('anna')`, `demoPerson('anna')`), never by `DEMO_PEOPLE.find`
  or an index: a pack with fewer people maps the key onto a stand-in. Read the
  `DEMO_*` exports inside functions, never while a module is evaluated.
  Shared tables: `users`, `teams`, `team_members`, `team_invites`
  (`handlers/auth/model.ts`), `people`, `companies`, `email_links`.
- In handlers: `ctx.store.table<Row>(name)` (`get`, `list(filter?)`, `insert`,
  `upsert`, `update(id, patch)`, `remove`, `count`) and `ctx.store.kv`
  (`get/set/delete`, keys `<domain>:<name>`). Every write emits a change event
  (`store.on(listener)`) and is saved (IndexedDB `macro-demo`, else
  localStorage, else memory) 300 ms later. Treat returned rows as read-only.
- `ctx.store.session` (`{ signedIn, userId }`); `currentUser(ctx)` in
  `handlers/auth/model.ts`.
- `registerLoadHook(store => …)` (`store/hooks.ts`) runs after every load.
- Tasks and Projects start with saved views shared with the team
  (`seed/tasks-projects-databases/views.ts`): a Kanban per active project,
  boards by project, person and priority, "My tasks – Kanban", a roadmap
  timeline, and the project views "Project timeline" and "Active projects",
  with their sidebar order in `tpd:saved-view-order:<viewer>:<kind>`. Their
  configurations are the canonical form the app saves, which
  `views.test.ts` checks with the app's own decoders. Every open task has a
  start date (`withStartDate` in `work.ts`), so the timeline has a bar for it.

### World packs (`seed/world/`)

A world pack is the cast a brand's world is made of: the team, its people,
the newcomer, the keys that stand in for a missing person, who has no CRM
access, the pending invitation, the mail signature footer, short blurbs, the
Branding Studio kits that open it and what it leaves out because it belongs to
another brand (`omits`; `DemoWorldPack`, `seed/world/types.ts`).
There are two:

- **Alpenblick** (`alpenblick.ts`): the fictional Vienna software company all
  seeds were written for. It opens for Original Macro, Fintaro and every kit
  without a pack of its own; its world is never rewritten and its seed output
  is the same as before packs existed (`seed/world/default-world.test.ts`).
- **Kira** (`kira.ts`): the Kira brand's team, as a snapshot of its public
  team page. It opens for the four Kira kits (`KIRA_KIT_IDS`). First names and
  the public role text only: no photos (initials avatars), no surnames except
  the signed-in user's own, mailboxes on the fictional `kira.example`, no
  phone numbers, and no claim about anyone beyond the role text. Nine people
  (the signed-in founder first) play the twelve keys the seeds use
  (`aliases`: three keys stand in for a colleague with the same seat), the
  office dog is only part of the team description, and the house AI stays the
  call agent's account (`<persona>@call-agents.demo.invalid`, see
  [Calling the agent](#calling-the-agent-agentcall-handlerschannels-calls-notificationscall-agentsts)),
  not a `DemoPerson`.
  Only this world has the example day (`seed/kira-day/`): one invented
  customer's case told through the whole workspace. It holds a mail with three
  questions and an unsent, half-open draft, the customer's channel with the
  question handed to a colleague, the house AI's approval for the last question
  (`approval.ts`, [Agent approvals](#agent-approvals-handlerschannels-calls-notificationsagent-approvalsts)),
  its tasks, the For you rows, an invoice by mail, and the customer's
  call. The seeded day stops before the decision: the request is open and the
  call is still to come, so its page opens from the show or by link and no list
  shows it (`unlisted`). Where the day stands is read in `state.ts`; the words
  around the prepared replies and the customers' answers are in `replies.ts`.
  The For you row names its draft
  (`draft` in `assistant.ts`), so the thread shows *Drafted by Kira* under it
  while it is unsent. The call's page (`call-page.ts`, under the Kira kits
  only) says *Phone* instead of the provider, that everyone agreed to the
  written record, and offers *Copy transcript*. `kiraDay(pack)` is
  `undefined` for every other pack; a seed that shows a part of it merges the
  rows with `mergeByKey` (same key replaces the shared row). Asking the
  assistant who is waiting for an answer reads the same For you rows
  (`waiting` in `handlers/ai-agents-routines-search/ai/scripted.ts`).
  Fintaro does not appear in it: `omits` names the finance page (navigation
  and route, so `#/finance` opens Home), the three `fintaro-*` chapters with
  the commands that play them, and the Fintaro kits, which the brand picker,
  the agent's *switch brand*, the booking simulator, the ready-made links, the
  overview and the gallery then leave out. The Branding Studio still lists
  every kit.

How a boot gets its cast:

- `applyBootWorldPack` (`store/world-pack.ts`, called once by the installer
  after the brand is known and before the store loads) activates the pack of
  the boot's kit (`activateWorldPack`). `seed/world.ts` re-exports the active
  cast as live bindings (`export let DEMO_PEOPLE`, …), so about sixty
  importers need no change, and tests activate a pack
  (`activateWorldPackById`) before importing a seed. It also hands the pack's
  `omits` to `settings/access.ts` (`setDemoWorldOmissions`), whose
  `demoNavShown`, `demoRouteShown`, `demoChapterOffered`, `demoCommandOffered`
  and `demoKitOffered` answer with them, whatever "Tailor the demo" shows.
- Each pack has its own saved world: `worldKey(locale, pack)` is `v1:<locale>`
  for the default pack (worlds saved before packs stay valid) and
  `v1:<locale>:kira` for Kira. Seed versions are not bumped. Switching brands
  keeps each world's changes.
- The first boot on another pack than the last one (`meta.worldPack`) moves
  the session onto the same seat in the new cast (`remapSession`, by seed key,
  an unknown user becomes the signed-in user) and clears the app's caches
  (scope caches, worlds kept), because they are keyed by user. A Branding
  Studio onboarding preview follows its parent's pack and writes nothing.
  A pick in the studio changes the world on the next load, not live.
- Seeds still write some default-cast words literally (names in prose, the
  organization, `alpenblick.example`). A pack's `rewrite` turns them into the
  pack's: one ordered single-pass table (`seed/world/rewrite.ts`), applied
  once over every string and key of the seeded tables and kv
  (`rewriteWorldData`, idempotent) and at runtime through the brand text swap
  (`runtimeWorldText` in `studio/engine/identity.ts`), for text the app builds
  while it runs, and over the files written on request (mail PDFs, HTML
  dashboards, Drive's text files; `seed/world/kira-files.test.ts`). The
  shipped Drive files (`assets/documents-editors/`) still name Alpenblick.
  A surname after a capitalized word is an external person or business that
  only shares the name ("Sandra Gruber", "Elektro Huber OG") and stays; the
  cast's lowercase first names in booking slugs and branch prefixes follow
  the pack too.
- Handlers and seeds that need an address use `DEMO_DOMAIN`, never a literal
  `alpenblick.example`; the rewrite catches the ones the seeds wrote. The same
  goes for the ticket prefix (`taskPrefix`), the short team name (`shortName`),
  the site's unfurl card (`siteCard`) and GitHub logins (`githubPeople()`):
  read them from the active pack, so the default world stays byte-identical.

A kit that brings its own cast adds a pack file, lists it in
`DEMO_WORLD_PACKS` and gives it the kit ids; `seed/world/kira-world.test.ts`
(twelve keys resolve, unique emails, roles present, the signed-in user is the
founder, no images, no word, handle, ticket prefix, office or gendered title
of the default cast left) is the model for its
test.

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
for every type. The seeded favorites are one ordered list,
`seed/storage-drive-projects/favorites.ts`: one item per kind a presenter
opens, a chat session first (the agent session `ai:session:pipeline`, three
turns, six messages; one fixed seed entity with a stable id in both
languages, so a reload or `?demo-reset` shows it once and opening or
favoriting it adds no session and no second favorite; Drive's own Favorites
list and Starred view lead with it too, a `DEMO_MODE` branch in
`features/drive-view/queries/drive-sidebar-source.ts`), then Word, PDF, Excel,
Macro sheet, PowerPoint, note, canvas, image, SVG, Photoshop, Illustrator,
Figma, video, agent page, HTML page, contract PDF, code file, folder, task
project, database, form, channel, mail thread, call, CRM company, with the
design files together; `favorites.test.ts` beside it checks that each
resolves in both languages and that file-backed ones serve their bytes, and
`seed/storage-drive-projects/idempotency.test.ts` that seeding twice adds no row. See Design samples and agent pages below for the PSD, AI, Fig
and artifact items. A favorite type without a Soup entity (database,
form) is toggled with no Soup effects, as the service answers it. The
generic entity mutations (`renameEntities`,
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
- Mail answers (`handlers/email/scripted.ts`): a sent mail to a colleague or a
  CRM contact of the world (read from the live `people` and `companies`
  tables, so a guest the booking link added as a contact answers too) is
  answered in its thread 20 s after it went out
  (`send.ts` calls `answerSentMail` when a send turns `SENT`), once per thread,
  plus once more for a mail about an offer, whose answer asks for the contract
  (`offerAnswerLine`). The answer arrives as inbound mail (`refresh_email`,
  `new_email`) and shows on the company's CRM record through its domain and
  on the contact's through the address. The
  new inquiry in the shared sales inbox comes only with `?demo-tools`. Tests:
  `scripted.test.ts`.
- Draft reply (`handlers/email/draft-reply.ts`, words in `draft-reply-text.ts`,
  with `?demo-tools`): answers `POST /email/threads/:id/draft-reply` in the page
  after 1.6 s, without a model. **Rewrite** keeps the greeting, the numbered
  points, the person's own paragraphs and the name, and changes only the
  opening, closing and sign-off: "kürzer"/"shorter", "freundlicher"/"warmer",
  else a plain version. A new reply is built from the subject, for the example
  day's customer from its prepared draft with the answers approved since. The
  day's two customers each have their own shorter and warmer wording
  (`seed/kira-day/replies.ts`). "Schreib noch, dass …", "Schreib dazu: …" and a
  plain sentence beginning with ich/wir/I/we are added above the closing words;
  wishes about the tone never are. Tests: `draft-reply.test.ts`.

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

### Local speech input

`voice/` turns speech into text in the browser for the Live-Agent, in the
interface language (`voiceLanguageFor`: under German or English it tells the
two apart by itself, any other language is passed to Whisper as its code), whose panel has the microphone button (a spoken request is
sent like a typed one): `createVoiceInput({ language, model })` with live partial
text and a final text per utterance, a Solid primitive and a microphone
button (`VoiceButton`). Whisper runs through ONNX Runtime Web (WebGPU for
the encoder where the browser has it, WebAssembly otherwise) in two workers;
nothing loads before the microphone is turned on, and the browser's own
speech recognition is never used. The model comes from a `models/voice`
folder (`voice/scripts/fetch-model.ts`, 168 MB), is copied into IndexedDB
once and served under `https://demo.invalid/models/voice/…`. See
`voice/README.md` for the API, the measurements behind the model choice and
the end-to-end test (`bun src/demo/voice/e2e/voice-e2e.ts`).

### WebMCP: the workspace as tools for AI agents

`webmcp/` offers the demo to AI agents in the browser through
[WebMCP](https://webmachinelearning.github.io/webmcp/) (`document.modelContext`;
in Chrome an origin trial from 149, for local use
`chrome://flags/#enable-webmcp-testing`). `install.ts` loads it after the
world, in the top-level page only. Where the browser has no such API nothing
is registered and nothing else changes.

- **Read tools** (`read-tools.ts`, marked `readOnlyHint`) answer from the
  store through the same visibility rules and search engine as the app's
  requests: `search_workspace`, `list_tasks`, `get_task`, `list_documents`,
  `get_document`, `list_mail_threads`, `get_mail_thread`, `list_channels`,
  `list_channel_messages`, `list_calendar_events`, `list_crm_companies`,
  `get_crm_company`, `get_current_view`. Tools that quote what people wrote
  carry `untrustedContentHint`.
- **Action tools** (`command-tools.ts`) are generated from the live agent's
  catalogue (`agent/commands`), one per command of the layout: `show-area`
  becomes `show_area`, its parameters the input schema (plain choice ids as
  an enum, other choices by name, dates as a day or a word like "tomorrow").
  A call plays the command through the live agent (`agent-bridge.ts` →
  `LiveAgent.perform`), so the visitor sees the cursor do it, and answers
  when it has finished: `Done`, `Nothing to do`, `Not started` (the agent is
  showing something else), `Stopped` or `Not finished`. A command added to
  the catalogue is a tool without further code. They exist only while the
  page has a live agent: with `?demo-tools`, and the demo shell mounted
  (`?demo-shell` under automation).
- **Confirmation**: a command whose id says it sends or removes something
  (`isConsequential`: `post`, `send`, `reply`, `delete`, …) carries
  `consequentialHint` and asks the visitor in the page first
  (`confirm.tsx`); declining answers `Declined` and plays nothing.
- **Forms** (`declarative.ts`): where the browser has WebMCP, the New
  company, New project and sign-in email forms get Chrome's declarative
  attributes (`toolname`, `tooldescription`, `toolparamdescription`) while
  they are on screen. The agent fills them; the person submits.
- **Demo controls**: the WebMCP section says whether the browser has the
  API and how many tools it took, and opens the tool inspector: every tool
  with its schema, a JSON arguments field to run it in any browser, the
  calls made so far (by the browser's agent or the inspector) and how to
  turn WebMCP on in Chrome.

Tools are registered with `registerTool(tool, { signal })` and unregistered by
aborting the signal (on teardown and before a changed list is registered
again); `execute(input, { signal })` answers MCP's
`{ content: [{ type: 'text', text }], isError? }`. Arguments are checked
against the schema at call time (`input.ts`); a wrong one comes back as a
message the agent can correct itself from. Names, descriptions and answers
are English and stay within Chrome's budgets (30, 500 and about 1,500
characters).

`window.__MACRO_DEMO__.webmcp` is the test hook: `state()` (`apiAvailable`,
`registered`, `failed`, `tools`) and `call(name, input)`, which runs a tool
as the inspector does. Unit tests: `bunx vitest run --project demo
src/demo/webmcp`. End to end, with a `document.modelContext` test double
injected before the app loads, with Chromium's own implementation
(`--enable-features=WebMCP`), without the API and with the double on
`navigator` (Chrome 146 to 151):

```sh
bun src/demo/webmcp/e2e/webmcp-e2e.ts http://localhost:3005/ \
  [--api=double,real,none,legacy] [--locale=de|en] [--out=<dir>] [--json=<file>]
```

### Language and session

The content locale follows the interface language: German shows the German
world, every other language the English one. `PUT /auth/user/language` and a
team language change switch worlds (`switchDemoLocale`: a reload with the same
session, announced by a toast only with `?demo-tools`); each world keeps its
own changes. A first visit's world follows the browser's languages, as macro
main's interface does (`initialDemoLocale` in `store/meta.ts`): German for a
German browser, English otherwise; the interface keeps the browser's own
language over that world (`bootInterfaceLanguage`), so a French browser sees
French over the English world. A change between two languages of the same
world (English to French) switches in place, without a reload (`demoLocaleFor`
in `store/types.ts` decides the world). Sign-out stays in the page (`/login`),
as does SSO.

### Storage keys

Demo localStorage keys start with `macro-demo:` and IndexedDB databases with
`macro-demo`; resets and starts keep them, and `macro-demo-tools`, and clear
everything else.

| Key | Holds |
| --- | --- |
| `macro-demo:settings` | What the demo shows: `{ v: 1, hidden, preset?, origin, kit? }` (`settings/choice.ts`). Kept by starts and locale switches, cleared by `?demo-reset` and „Demo-Daten zurücksetzen“. |
| `macro-demo:settings-sets` | The presenter's saved sets `{ id, name, hidden }[]`; kept by resets. |
| `macro-demo:live-agent-backend` | The live agent's model backend `{ backend: 'scripted' \| 'chrome' \| 'anthropic', claudeModel }` (`agent/backend/choice.ts`); no secret in it. Kept by resets. |
| `macro-demo:live-agent-key` | The presenter's Claude API key, only under this key (`agent/backend/key.ts`): never in links, worlds, settings, exports, `window.__MACRO_DEMO__` or logs, sent only in the `x-api-key` header to `api.anthropic.com`. Removed with **Remove** or a full reset (`?demo-reset`, „Demo-Daten zurücksetzen“); a language switch keeps it. |
| `macro-demo:keyboard-practice` | The keyboard practice's progress `{ v: 1, known: string[] }`: the lessons pressed right at the first press (`agent/keys/practice.ts`). Only in this browser; nothing else of the practice is stored or sent. |
| `macro-demo:lesson:<show id>` | Which acts of a tutorial this browser's viewer has done, with the least help it took, and which they have watched to the end: `{ done: { [act]: 'none' \| 'words' \| 'ring' \| 'shown' }, seen: [act] }` (`agent/show/practice/progress.ts`). |
| `macro-demo:world:studio-drafts` | The Branding Studio's unapplied edits, one draft kit per kit id (`studio/engine/draft.ts`): the page and the device frames show them live, other tabs and the next boot keep the saved kit until **Apply**. Under the world prefix, like the boot snapshot: a full reset (`?demo-reset`, „Demo-Daten zurücksetzen“) clears them with the brand state, a language switch keeps them. |
| `macro-demo:dialpad-consent:<enrollment>` | The simulated Dialpad consent page's answer (`allowed:<line>` or `cancelled`, `telephony/dialpad-consent.tsx`). The page runs in its own tab with its own copy of the world, so the app's `complete` poll reads the answer here and removes it. |
| `macro-demo:world:variant-warmthunder` | Warmthunder's arrangement and settings (`variants/warmthunder/state.ts`), a per-viewer convenience. Kept by a language or start switch, cleared by a full reset. |
| `macro-demo:world:ui-kit` | The UI kit a `?demo-ui` link asked for (`variants/ui-request.ts`); it lets `#/variants/<kit>` open for that kit without the demo's tools. Cleared by a full reset and by `?demo-ui=macro`. |
| `macro-demo:world:ui-kit-theme` | The `?demo-theme` value a `?demo-ui` link carried (`variants/ui-request.ts`), until the kit shell reads it once into its own theme setting and removes it. |
| `macro-demo:desktop-tabs` | `1` while [Desktop tabs](#desktop-tabs-desktop-tabs) is on; absent means off (`desktop-tabs/request.ts`). Cleared by a full reset, kept by a language or start switch. Switching the mode off removes only this key. The tabs themselves live in the app's own tab persistence (`macro:desktop:tabs:<user>`, `tab-layout/tab-persistence.ts`), which the switch never touches: it stays in localStorage after the mode is off (and comes back if the mode is switched on again) until a demo start or reset clears the page's storage. |
| `macro-demo:workspace-shell` | The workspace shell's choice: the wordmark name, or `1` for on without a name; absent means off (`features/workspace-shell/request.ts`, switched by the [Workspace theme](#workspace-theme-workspace-theme) controls). Kept by a language or a start switch; a reset removes it, as does a link that asks for Original Macro (`?demo-brand=macro`) without naming the theme after it. The link's `?workspace-shell` is read on every load and wins over it. |
| `macro-demo:overview-view`, `macro-demo:gallery-view`, `macro-demo:studio-gallery-view` | The card size or the list (`size`: `small`, `medium`, `large` or `list`; values stored before the list still load) and the folded sections of the demo overview and of the gallery page, and the Branding Studio gallery's „Karten / Liste“ (`list` or a card size, no folds) (`gallery/view-state.ts`), a per-viewer convenience. Kept by starts and language switches, cleared by „Demo-Daten zurücksetzen“ together with `macro-demo:shell` (`clearShellState`); **Reset view** writes the defaults back. |
| `macro-demo:overview-modules` | The overview's Modules section: its on/off filter (`gallery/view-state.ts`); cards or list follow `macro-demo:overview-view`, a per-viewer convenience, kept and cleared like `macro-demo:overview-view`. |
| `macro-demo:netzplan-view` | The [Netzplan](#netzplan-netzplan)'s view, `map` or `list` (`netzplan/view-state.ts`); absent means the map on a desktop and the list on a phone. Kept by starts and language switches, cleared by „Demo-Daten zurücksetzen“ with `macro-demo:shell` (`clearShellState`). An opened snapshot file is never stored. |
| `macro-demo:focus-mode` | The viewer's [focus mode](#focus-modes-focus) (`focus/mode.ts`); absent means `classic`. Cleared by a full reset, kept by a language switch. |
| `macro-demo:logo-variant` | The viewer's [logo variant](#url-parameters-read-before-the-hash) for a kit's sidebar (`studio/engine/logo-request.ts`); absent means `workspace`. Cleared by a full reset. |
| `macro-demo:brand-light-default` | Set while the stored theme mode `light` was the branded demo's choice, not the visitor's (`studio/engine/brand-defaults.ts`). |
| `macro-demo:studio-font-catalog` | `'on'` once a presenter loaded the Branding Studio's online font catalog in this browser ([Branding Studio fonts](#branding-studio-fonts)); **Turn off catalog** removes it. Absent: the studio never contacts the catalog. |
| `sessionStorage['macro-demo:settings-reopen']` | Set before a reload a switch asked for, so the demo controls open again. |
| `macro-demo:simulation` | The simulation's pace `{ speed, paused }` (`simulation/instance.ts`); the pause applies only with `?demo-tools`, so a visitor link never starts frozen. Its progress is in the world (`kv['sim:progress']`), so a reset starts it over. |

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
| `webmcp` | The WebMCP tools: `state()` and `call(name, input)` (see "WebMCP"). |
| `agent` | The live agent's test hook, once the demo shell mounted with `?demo-tools` (see [Live agent](#live-agent)). |
| `simulation` | While the simulation runs: `state()` (`cursor`, `total`, `paused`, `speed`, `busy`, `done`, `next`), `pause()`, `resume()`, `setSpeed(0.5 \| 1 \| 2 \| 4)`, `step()` (play the next step now), `reset()` (see [Simulation](#simulation-simulation)). |
| `entities()` | Every Soup entity the viewer can see: `{ entityType, typename, id, name, fileType, subType, deleted }`. |

## Demo shell

`ui/` and `guide/` draw the demo's own controls over every page, loaded
lazily beside the router's root frame (`ui/mount.tsx`):

- **Start dialog** (`ui/start-dialog.tsx`): language, how to start (the live
  agent's tutorial where this world has one, first and already picked; the
  workspace as Lena; the live agent's tour; the onboarding as Clara; the sign-in
  page) and the brand (Original Macro, the default, and the Branding Studio's
  official Kira Security and Fintaro kits, less those the world omits,
  `ui/brand-select.tsx`, through `studio/engine`). The tutorial is no longer
  offered once a brand of another world is picked in the dialog. A start that
  reloads the page hands the tutorial or the tour to the next load
  (`agent/runtime/resume.ts`). It greets a visitor's first load once
  (`localStorage['macro-demo:shell']`); a page opened with `?demo-start`,
  `?demo-reset` or `?demo-locale` counts as started. „Demo-Daten zurücksetzen“
  clears it again.
- **Demo controls** (`ui/panel.tsx`): opened by the launcher, a small icon
  button at the bottom right (`[data-demo-shell-trigger]`, named „Demo-Steuerung
  öffnen“; clear of a rail docked right or at the bottom, the safe areas and,
  on touch, above the phone dock), and by a row in the More menu on phones. The
  launcher sits at 30% opacity until hovered, focused or open, and opens only
  after the pointer rested on it for 300 ms; a quicker click (a tap on touch)
  only wakes it for 3 s, and the next press opens. A long press on touch
  (300 ms, timed from the finger going down to it coming up or to the
  browser's long-press menu, which the button suppresses), the keyboard,
  the live agent's events and automated browsers open at once
  (`ui/launcher.ts`). It steps aside while the guide sheet or a guide chapter
  shows, and the tools-only part `demo-launcher` hides it; the live agent's
  chapters then open the controls through the shell
  (`desktopDemoControlsSteps` in `agent/scripts/einstellungen.ts`), so none
  goes away with the button. **Alt+Shift+D**
  (⌥⇧D, `ui/launcher-hotkey.ts`, the app's `registerHotkey` on the global
  scope, kept out of the command menu with `hide` and out of the shortcut
  sheet with `sheetHidden`) opens and closes the
  controls in the same corner, also while the button is hidden. In a UI kit it
  works with the focus in the Macro frame too: the frame passes the key to the
  kit's page (`VariantDemoKey`, `variants/frame-nav.tsx`) and the page opens
  the demo window (the surface `panel-toggle`, so a second press closes it
  again; a press before the lazy shell has mounted is held for 60 s and
  answered at mount, `ui/visibility.ts`), so the frame never reloads itself; each kit also draws its
  own Demo button in its chrome (`variants/kit/demo-entry.tsx`) where the
  corner button steps aside (`data-demo-trigger-hidden`). The demo window
  opens on **Overview** (the gallery); the earlier controls are its
  **Options** tab. Plain Shift+D is not a demo key: Macro's task view binds it
  to "set due date" (`hotkey-profiles`), so only Alt+Shift+D opens it. On the plain
  demo it turns the tools on (`macro-demo-tools`) and opens the page again with
  `?demo-tools` (without `?demo-clean`, with `?demo-shell` under automation)
  and the controls open; a mouse reaches the same through the
  [hot corner](#hot-corner-on-the-plain-page). On desktop they are a large `@ui` `Dialog` (up to
  88rem x 60rem), on touch a full-height `MobileDrawer`. On desktop the header keeps
  language (a select of Macro's 21 interface languages by their own names,
  `LANGUAGES`), brand and Open studio in view (the live agent finds the
  language right after opening); the phone sheet keeps its header to the
  title and tabs and shows them at the top of Options, where the agent's
  phone chapters open them (`phoneLanguageTabSteps`). Below, `Tabs` switch between **Overview**
  (`ui/overview.tsx`, below) and
  **Options**, the earlier rows: demo settings, guided tour, live agent, live
  events, restart, onboarding, sign-in page, reset, the domains' sections,
  „Über diese Demo“. The controls open on Overview; a settings reopen and
  the agent's chapters that point at a row (`demoOptionsSteps` in
  `agent/scripts/einstellungen.ts`) switch to Options.
- **Demo overview** (`ui/overview.tsx`, model in `gallery/overview-cards.ts`):
  every choice as a big card with its screenshot (the gallery's `Shot` and
  manifest, neutral placeholder without one), a title, one line and an
  action, in sections Modules, UI variants, Themes and brands, Logo, Onboarding and
  focus, Features, Dashboards, File types, Demo options (`OVERVIEW_SECTIONS`). The sticky
  bar on top (`gallery/view-toolbar.tsx`, shared with the gallery page) is one
  short row: the search (every word must match) and one chip per section with
  its card count that jumps to the section and follows the one in view
  (`gallery/scroll-spy.ts`, one `IntersectionObserver` rooted in the scrolling
  ancestor, held for 800 ms after a jump); a chip pressed while it is already
  selected jumps again (`jumpAgain`, since a radio group is silent then). The
  bar sticks at `top: -1rem` in the panel, whose body pads 1rem: a sticky
  bar sits inside a scroller's padding, so `top: 0` left a strip of cards
  above it. Below it scroll the controls: a small / medium / large card size
  or the list, „Klein / Mittel / Groß / Liste“ (`gallery/view-state.ts` turns
  it into the grid: cards at least 150, 260 or 400 px wide, on a phone sheet
  two columns, the card rows, or one large card per row; small cards drop the
  hint; the list is one plain row per card on every surface,
  `gallery/view-list.tsx`: `Item` rows with separators and the hover token, a
  small desktop thumbnail, the title with its marks, the hint on one line
  with a tooltip when cut short, and the card's own buttons, which wrap under
  the text where they do not fit), **Reset view** (size, search,
  folds and scroll back to the default; the filter of the gallery page too)
  beside a separate, danger-coloured **Reset demo data…** that asks for the
  confirmation first (the overview has its own `ConfirmDialog` over
  `resetDemoData`, so Cancel leaves the overview open, where
  `shell.confirmReset` closes the panel first; the gallery page has its own
  too), fold all and the count. Section headings are disclosure buttons with
  the card count; a folded section renders no cards, a search shows its
  matches anyway. On a phone sheet only the chips stick; the search, the
  controls and (on the gallery page) filters scroll with the page, the filters
  behind a Filter button. Every control is a 44px target on touch (`Button`
  `sheet`, `Input` `xl`; the choice chips draw 28px pills in a 44px item that
  takes the tap). **The dock** (`ui/docked-panel.tsx`, `ui/dock.ts`,
  `ui/dock.css`): the **Dock** button in the header of the large window, and
  **Beside** on a card, shrink the controls to a column on the right of a
  mouse window at least 1100px wide (a bottom sheet on a phone, a tablet and
  a narrower window), while the real app narrows to the room left of it
  (`#root` gets the width, with `contain: layout` so fixed chrome and a UI
  kit's desktop narrow with it; portals keep the whole window). A look card
  clicked in the dock applies to that preview: the brand and the colour mode
  switch in place (`dock-look.ts`), everything else (interface kit, onboarding
  start, focus mode, logo header, another world pack) is a soft reload behind
  a shimmer that docks the controls again on the same tab and scroll position
  (`macro-demo:dock-restore` in localStorage, kept 60 s, read only by the tab that wrote it); the card on screen
  is marked **On screen** and its button is off (`lookIsActive`). The column
  is 320 to 720px wide and leaves the app 720px (`clampDockWidth`); drag its
  edge, or focus the handle and use Left/Right (Shift for larger steps),
  Home, End and Enter (default); the size is remembered
  (`macro-demo:dock`). The sheet is 30 to 75% of the window high (Up/Down).
  The X, Escape from inside it and Alt+Shift+D close it; the Demo button is
  hidden while it is docked, and Beside on a screen (not a look) is not offered over a
  UI kit or on the booking simulator (three whole apps in frames). The selected chips and
  the bar's rule take the kit's brand accent (`--color-brand-accent`). The
  size (or the list) and the folded sections are remembered per surface
  (`macro-demo:overview-view`, `macro-demo:gallery-view`; kept by starts and
  language switches, cleared with the shell's state by „Demo-Daten
  zurücksetzen“, `clearShellState`). Looks are the gallery's cards under their
  ids (apply = reload into `galleryLink` with the tools kept; a new-tab link
  beside it); the original Warmthunder copy (`../warmthunder-original/`)
  shows on the hosted site only (`isHostedPage`). Features open their route
  or run the agent tour, agent panel or agent call (`agentCallRoute`), or
  open the start screen of [Live together](live-together/README.md)
  (`feature-live-together`: `requestLiveTogether`, offered only where the
  transport is on the page, the `live` need); file
  types get one card per kind in `seed/storage-drive-projects/favorites.ts`
  and open that favourite (`gallery/open-target.ts`, which also finds a
  document the seed adopted by name); options run the shell's own commands.
  Cards hide where their demo part is off (`cardOffered`, part ids of
  `settings/parts.ts`; a file kind's part is in `FILE_PARTS`). Phones get
  one card per row with the phone shot beside the text. Spans
  `demo.overview_open` and `demo.overview_card`.
- **Modules** (`ui/module-section.tsx`, model in `gallery/module-cards.ts`,
  icons in `ui/module-icons.ts`), the overview's first section: one card per
  switchable part of [Tailor the demo](#tailor-the-demo) (`settings/parts.ts`;
  the demo layer only with `?demo-tools`), under the parts' group headings
  (`DEMO_PART_GROUP_LABELS`), each with its navigation icon (the sidebar's
  `nav-items.ts` entry of the part's first nav id, else its own glyph), name,
  hint, screenshot and a switch bound to the same choice
  (`setDemoPartShown(id, shown, 'overview')`): it applies live, a part read
  once per page says so and reloads, and the reload reopens the overview
  (`macro-demo:settings-reopen` = `overview`, `demoSettingsReopenTab`). A
  module that is off keeps its card, dimmed and grey. Its own bar filters
  All, On or Off (with counts), shows „x von y aktiv“ and resets to the
  original (`resetDemoChoice`); the filter is remembered
  (`macro-demo:overview-modules`). Cards or list follow the overview's own
  view (its List shows one module per row), and the overview's search and
  Reset view apply. On a mouse device a picture held under the pointer
  shows a large preview (`HoverCard`, 250 ms); its Live button, or a click on
  the picture, opens the preview dialog, where Screenshot and Live switch:
  Live loads the real module in a desktop device frame
  (`moduleFrameUrl`: `frameAddress(…, { kit: 'saved' })` plus `demo-clean`
  and `#<route>`), scaled to the dialog, only while the module is on and has a
  route. One dialog, so one live frame at a time, removed on close; Open
  navigates there. The loaded module takes the focus, so an Escape it leaves
  unhandled closes the dialog too. On touch a tap on the picture opens the
  same preview as a sheet (phone frame), with Close and Open in the sheet's
  pinned `Dialog.Footer` below its scrolling body. A module's screenshot is a feature or file card's shot
  where one covers its route (`MODULE_SPECS`), else its own `module-<route>`
  shot (`MODULE_SHOTS`, taken by `gallery-shots.ts --sections=modules`), else
  its icon on a tile. Spans `demo.overview_module_switch` and
  `demo.overview_module_live`.
- **Zusammen live / Live together** (`live-together/`, its
  [README](live-together/README.md); the user guide and own host are
  [`docs/demo/LIVE.md`](../../../../docs/demo/LIVE.md)): two devices share a
  pointer and short notes. It loads lazily once asked for: a `?demo-connect`
  link or the overview's Features card; with the demo tools also its section
  in the demo controls, the phone's More row and Alt+Shift+L
  (`liveTogetherOffered`). The plain address shows none of it.
  `vite-plugin.ts` (`demoLiveScripts`) adds the transport
  `public/demo-live/client.js` as a classic script to every demo page (it
  draws nothing and calls no host until a session starts);
  `scripts/offline-html/pack.cjs` inlines it into the single file. Its start
  screen links to the [Netzplan](#netzplan-netzplan) where that route opens.
- **Demo anpassen / Tailor the demo** (`settings/section.tsx`), in the demo
  controls below the brand: see [Tailor the demo](#tailor-the-demo). The
  overview's Modules section switches the same parts.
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
opens a surface from anywhere. The whole shell is one of the demo's tools: it
mounts only with `?demo-tools` (`demoShellVisible`), so the plain URL is macro
main and nothing else of the shell (the hot corner below is the one deliberate
exception, and shows only on hover; the [Finance pane](#finance-pane) is a
product view, not part of the shell, and also shows there unless
`VITE_DEMO_FINANCE=false`); reset and language stay reachable there through
`?demo-reset`, `?demo-locale` and Settings → Appearance. With the tools it is
hidden under automation (`navigator.webdriver`) unless the page has
`?demo-shell`, and always with `?demo-clean`. Without the shell the plain page
draws nothing at rest: Alt+Shift+D is registered (`ui/mount.tsx`) and the hot
corner below waits for a mouse.

### Hot corner on the plain page

The plain page (no `?demo-tools`) is macro main and shows nothing of the demo's
tools at rest (the [Finance pane](#finance-pane) is a product view of its own,
not a tool). The hot corner is the one deliberate exception to that, and it shows
only on hover: when a mouse enters a 56 x 56 px zone
at the bottom right of the page, the launcher's Demo button (the shell's
button, same look, tooltip and names, no new text) fades in there, and it fades
out 1.5 s after the mouse left the zone and the button. A click does what
Alt+Shift+D does on the plain page (`openDemoToolsPage`: the tools turn on and
the page opens again with `?demo-tools` and the controls open), with the
launcher's dwell guard (`createLauncherGuard`): a click before the mouse rested
on the button for 300 ms only wakes it for 3 s; the keyboard, and automation
under `?demo-shell`, open at once. Keyboard users keep Alt+Shift+D; the button
is a normal button in the tab order and stays while it has visible keyboard
focus, so Enter opens it; a mouse click's focus does not hold it.

- `ui/hot-corner.ts` is the pure part (zone test, `hotCornerAvailable`, the
  show and hide timing in `createHotCorner`), tested in `hot-corner.test.ts`;
  `ui/hot-corner-button.tsx` is the lazy component
  (`hot-corner-button.test.tsx`), `ui/hot-corner.css` its fade and
  `ui/trigger-placement.ts` the corner position it shares with the shell's
  launcher. `DemoShellMount` loads it only in demo builds (`DEMO_MODE`), so a
  non-demo build never imports it.
- It never exists on touch devices (phones reach the controls through the More
  menu; a pointer that is not a mouse is ignored too), under automation unless
  `?demo-shell` asks, with `?demo-clean`, and while the demo shell shows
  (`?demo-tools`: the shell owns the button, so there is no duplicate).
- **GitHub Pages build** (`VITE_DEMO_PAGES=true`, set by `demo:pages:build`;
  `DEMO_PAGES` in `mode.ts`; by the user's decision): the same button stays at
  rest at the bottom right (`hotCornerMode` gives `pinned`, the component's
  `pinned` prop, `data-demo-hot-corner-pinned`): no zone, no fade-out, the
  same look, names, dwell guard and click. The rules above still hold
  (`?demo-clean`, the shell, automation without `?demo-shell`, a page that
  takes the corner), and touch still has no floating button: there the phone
  More menu shows its „Demo-Steuerung“ row (`demo.shellMenuItem`) without `?demo-tools` (`demoMoreRowShown`,
  `ui/visibility.ts`), which opens the page with the tools like the button.
  The default demo build and the plain repo URL keep the hot corner. The
  controls the click opens carry „Aktuelle Ansicht teilen“ (see
  [Tailor the demo](#tailor-the-demo)). The link card's own links leave
  `?demo-clean` out in this build (`corner` in `demoLink`/`presetLink`), so
  the next visitor sees the button too.
  `tests/demo-e2e/pages-share.spec.ts` checks all of it on a packed Pages site.
- It takes no clicks from the app: there is no element over the page. One
  passive document `pointermove` listener tests the zone, the button is in the
  DOM only while shown, a held mouse button (a drag through the corner) does not
  show it, and a page that marks the corner as its own
  (`data-demo-trigger-hidden`) does not either. The button sits at `z-float`
  like the launcher (above the app, below dialogs), uses no `filter` or
  `backdrop-filter`, and with `prefers-reduced-motion` it appears and leaves
  without a fade.

## UI kit variants (`variants/`)

A variant is another interface over the same demo world, opened from **Demo
controls → UI kit variants** or `?demo-tools#/variants/<id>`, or shared as
`?demo-ui=<id>`. The panel list exists only with the demo's tools; the route
opens with them, or without them for the one kit a `?demo-ui` link named
(`variants/access.ts`: `DEMO_MODE`, the `demo-variants` part, and `DEMO_TOOLS`
or that request). Otherwise the route sends the page home, which the gate
check (`agent/e2e/gate.ts`) asserts for the plain page on every variant's
route (no `[data-kit]` root) and on the gallery's (no `[data-demo-gallery]`).
The route is registered in
`routes/app-router-view.tsx` behind `DEMO_MODE` and loads lazily.

- `registry.ts` lists the variants (plain data), `shells.ts` names each
  one's shell, kit and layout (`tabs`, `windows`, `pane`), and
  `variant-shell.tsx` draws the chosen entry with `<Dynamic>`, keyed by the
  entry so two variants of one kit never share a mounted shell; `panel.tsx`
  adds the panel section (`handlers/variants/index.ts`). A new kit adds one
  entry to each list, never a `<Match>`; `chromes.ts` lists the window kits
  that draw their own title bar in the floating frame (`kitChrome`).
- `scripts/new-ui-kit.ts --id <id> --name <Name> [--layout pane|windows]
  [--dry-run]` scaffolds a kit from `scripts/ui-kit-template/`: a working
  folder (shell, launcher, the one live frame, phone layout, state, a Today
  view, scoped CSS, README, tests) and one anchored entry in `registry.ts`,
  `shells.ts`, `chromes.ts` (windows) and the English and German texts.
  It refuses a bad or taken id (exit 2) and writes nothing when an anchor is
  missing (exit 3); `scripts/new-ui-kit.test.ts` holds the anchors. The
  `demo-ui-kit` skill (`.agents/skills/demo-ui-kit/SKILL.md`) is the
  one-pass procedure and acceptance list for a new kit.
- `lotse/` is the agent-first desk kit (layout `windows`): a collapsible right panel with a scripted pilot (plans over the demo world, always labelled an AI) that opens, raises and snaps Macro's real windows through the window ops, a cursor label on the window it works, a bottom timeline with undo (undo is scoped to the pilot's own snaps), a bottom toolbar (activity switch, dock of the open windows with overview, desktop, halves and tidy tools, a command field, Alt+K), and a Today board; the pilot's logic is pure (`pilot*.ts`), see `variants/lotse/README.md`.
- `kulisse/` is the calm single-stage kit (layout `windows`): one window large and centred on a soft landscape, the others waiting as title cards in a strip at the side (click swaps, Shift-click or a drop pairs two windows as one grouped card), a dock of Macro's modules that can slide away, and a stage switch that lets the windows float freely again; the stage is a pure deck over the frame's window reports (`stage.ts`), saved as modules, see `variants/kulisse/README.md`.
- `werkbank/` is the desktop kit (layout `windows`): a menu line on top (the front window's module in bold, File, Edit, View and Window menus that run the window ops, Search, a controls flyout and a clock) and a floating dock below (Macro's modules, a magnification by scale only, running dots, minimized windows flying into its right part, a stack for all windows) around Macro's real windows with three round buttons at the left of the title bar; F3 shows every window; the rules are pure (`menus.ts`, `dock.ts`, `desk.ts`), see `variants/werkbank/README.md`.
- `fensterbank/` is the classic-desktop kit (layout `windows`): a wallpaper with a few shortcut tiles, Macro's real windows with a title bar and three buttons at the right (minimize, maximize or restore, close) and a snap layouts flyout over Maximize, and a taskbar along the foot (a start button and menu with search, pinned and recent modules and every module by group, one button per open window where the front one is marked and a press on it minimizes, a tray with notifications, quick settings and a clock, and a show-desktop strip); Alt+` and Ctrl+Alt+Tab open a window switcher; the rules are pure (`taskbar-model.ts`, `snap-layouts.ts`, `keys.ts`), see `variants/fensterbank/README.md`.
- `zweiklang/` is the chat-and-tabs kit (layout `pane`): a resizable left column with a chat list, the open conversation (a scripted, always-labelled house AI over Macro's real counts, collapsed step rows) and a prompt box, and on the right a scrollable tab strip with a "+" menu of every Macro module, pinned tabs, drag to reorder and Alt/Ctrl+1…9, over the one live frame plus three views of its own (Today, Notes preview, Activity); a phone shows Chats or Views above a bottom navigation, a tablet an overlay column (`variants/zweiklang/README.md`).
- `kit/README.md` is the shared kit API: the model (one frame per session;
  layouts `tabs`, `windows`, `pane`; phones take tabs), how to register a
  variant, the frame engine and window ops, the shared pieces, the rules and
  the budgets (`kit/contract.ts`). Two checks hold every kit to it:
  `kits.test.ts` (per variant and kit folder: a shell, names and used texts
  in English and German, the README's required sections, CSS under the kit
  root, nothing remote, no raster file, no import from another kit) and
  `scripts/kit-check.ts` in a browser (see Smoke check and e2e suite).
- `kit/` holds what every kit shares: `live-frame.tsx` (the one frame,
  `liveFrameUrl(kit, route, { phone })`, the boot span
  `<spanPrefix>.frame_boot`), `frame-engine.ts` (holding messages until the
  frame is alive, the latest one winning; the switch span
  `<spanPrefix>.tab_switch`; asked routes; idle preload; reload and the
  700 px restart, `restartRoute`) and `kit-root.tsx` (`KitRoot`, the root
  every shell draws: `data-demo-variant`, `data-kit`, `data-kit-layout`,
  `data-kit-viewport` from the shared 700/1200 px breakpoints, `data-theme`;
  `createSystemDark`). The engine also carries a floating frame's window
  operations (`window(op)`, `VARIANT_WINDOW`; before the bridge is alive
  they queue in order, apart from the held navigation, and go out after it)
  and keeps its window report (`windows()`, back to front, from
  `VARIANT_WINDOWS`; an older `seq` is dropped, and `seq` counts per frame
  document, so a desk that mounts again counts on).
- `kit/float/` is the window desktop inside one frame
  (`liveFrameUrl(..., { float: true })`, `?demo-layout=float`).
  `SplitLayout.tsx` picks the lazy `FloatingSplits` over `TiledSplits`
  once per layer (`floating-splits.tsx`; only the live layer's desk talks
  to the page), which places the same keyed `[data-split-pane]` wrappers
  as windows, so a pane never remounts when it floats, minimizes or comes
  back; it reports an unbounded area so Macro keeps opening new splits.
  Focusing or opening a window from the page or Macro brings it forward
  and keeps it maximized or snapped (`show`); only a minimized one is
  restored. `geometry.ts` (sizes, cascade, snap zones, overview, tiles,
  8-way resize, moves, the drag policy by page width) and `float-store.ts`
  (`reconcile` against Macro's panes, raise, minimize, maximize, snap,
  arrange, "show desktop", the overview's boxes, and an undo/redo history
  of arrangements, not of which windows exist) are pure. `pointer.ts` runs
  one gesture (4 px threshold, pointer capture, moves once a frame, Escape
  cancels); the title bar drags (a maximized or snapped window comes out
  at its free size under the pointer), eight edge zones resize (Shift keeps
  the ratio, Alt grows around the centre), and a drag to an edge or corner
  shows a ghost and snaps on the drop. From 1200 px of page width a pointer
  moves and resizes freely, from 1024 px a drag only snaps to halves or the
  whole desk, below that it does nothing (`dragPolicy`). `motion.ts` moves
  everything with Web Animations, transform and opacity only: a new window
  flies out of the launcher box an op sent (`from`), minimize flies into
  it and restore back out, maximize, snap, arrange and undo FLIP, close
  drops away before Macro closes the pane. A window whose view lays out
  during the motion (it opens, is restored, or changes size) is never
  scaled, since a view measures its scaled box as it mounts or resizes and
  keeps a narrow layout: a stand-in (its chrome over an empty body) flies
  or FLIPs, and the window waits unseen in its box and fades in as the
  stand-in lands (`revealAfter`). Motion on a stand-in starts once its
  element is in the document (`onElementConnect`): Chrome never starts an
  animation made on a detached element, and a ref runs before attach. An
  open asks Macro for the pane only once the frame that draws its stand-in
  is painted (`openAfterStandIn`): Macro makes the pane in one long task,
  and the stand-in's flight runs on the compositor meanwhile. The
  overview scales every window
  (minimized ones too) into a grid with picks and captions, and "show
  desktop" slides them off the desk. Reduced motion (the system's, a
  `data-reduced-motion` ancestor of the frame element, which a kit sets
  from its setting) fades for 120 ms instead. Put-away windows keep
  `data-parked` (hidden, `content-visibility`, `inert`, `PaneHiddenContext`)
  and stay drawn only while a leaving motion runs (`data-leaving`). Snap,
  maximize, arrange, overview, desktop, undo and redo record
  `<kit>.window_arrange` (`arrange.op`, `window.count`); a drag records
  none per frame. A window opens by an append at the very end of the desk:
  the stand-in, the ghost and the overview sit in a layer that is the
  desk's first child, and each window is followed by a hidden tail, since
  the app's positional rules (`:last-child`, sibling rules) otherwise make
  Chrome restyle every window, or a whole window's view, on each open.
  The window's own state attributes are `data-float-active` and
  `data-float-state`: the app's group rules on `[data-active]` and
  `[data-state]` restyle every descendant of an element that changes them.
  `float-chrome.tsx` draws the title bar and the resize zones;
  `float-bridge.ts` answers `VARIANT_WINDOW` ops and posts `VARIANT_WINDOWS`
  once per frame on change, naming each window's module (`moduleOfContent`)
  and route, with `desktop: true` while "show desktop" is on. `frame-surface.ts` makes the frame transparent and gives its
  document the `color-scheme` of the iframe element in the page: a frame
  whose scheme differs from its element's gets an opaque canvas from the
  browser; it stops watching the page when the frame document goes
  (`pagehide`), so a reloaded or removed frame is not kept alive by the
  page's observer. In a floating frame `frame-nav.tsx` also forwards
  Alt+Backquote (Shift: back), Alt+arrows, Alt+M, W, O and D as window
  keys (the page's own table, `windowKeyOf` in `variants/kit/keys.ts`) and
  the Alt release that commits a window cycle (`cycle-end`), and the address names every window, so the frame reports the front
  window's route as `VARIANT_LOCATION` (`FloatingSplits`) and opens a
  `VARIANT_ROUTE` in that window (`FrameNavBridge`) instead of over the
  whole address (`frame-runtime.ts` does neither there).
- A variant's live content is the app in a same-origin frame
  (`?demo-variant-frame=<id>`, `frame-env.ts`), which joins a BroadcastChannel
  bridge to the page's store (`startVariantBridge`), so a write anywhere
  shows everywhere. Keep one frame for the session and switch modules in it
  (`VARIANT_VIEW`): moving an iframe in the document loads it again.
- Loaded with `?demo-chrome=none`, a frame draws none of Macro's navigation:
  `FrameNavBridge` (`frame-nav.tsx`, mounted by `Layout.tsx` where the
  sidebar sits) reports the sidebar's modules, the one shown and their unread
  state to the page and presses them for it. `frame-messages.ts` holds the
  message table. A frame says `VARIANT_PAINTED` once its first view has text
  and `FRAME_READY` once the backend is quiet too (`frame-readiness.ts`); the
  booking simulator keeps its own rule (`booking/frame-ready.ts`).
- A variant's own views use Macro as the backend over the app's endpoints,
  answered by the same handlers.
- The page runs outside `AppProviders`, so Macro's account language sync
  never runs there: `page-language.ts` shows it in the stored interface
  language when it opens (holding the boot shell until those messages load)
  and follows every language a frame stores. Without it a first German link
  painted the kit in English over a German frame (see Known gaps for why
  the page starts in the wrong language).

`variants/warmthunder/` is the first kit, offered as two variants:
`warmthunder` and `warmthunder-tabs` (`?demo-ui=warmthunder-tabs`,
`#/variants/warmthunder-tabs`), one kit in two layouts. Its README explains
the two ways to build on Macro, both layouts and its measured numbers. It takes over
Macro's navigation: every module Macro pins is an entry in its launcher
(grouped by `DEMO_NAV_GROUPS`, `nav-order.ts`). `warmthunder` opens them as
windows on a desktop: Macro's panes floating in one see-through live frame
(`?demo-layout=float`), with running-window marks in the launcher, Shift for
a new window and Alt keys to cycle, snap, minimize and close them. Its own
views (Task board, Notes, Agenda) are windows there too, at the pane routes
`#/wt-native/<view>`, and the desktop saves its windows and puts them back on
the next load. Each layout keeps its own saved arrangement.
`warmthunder-tabs` switches them in one live frame, beside the kit's own
views on a stage of one or two panes. Tablets get an icon rail that
opens over the stage (on the window desktop every window fills the desk,
taking a half from 1024 px), phones a tab bar with a Windows sheet (the open
windows as cards) and the frame in
Macro's phone layout (`demo-frame=phone`, loaded again once when the window
crosses 700 px). It opens with an introduction
on the real tabs (on the window desktop: real windows, Mail, Calendar beside
it, the board, the overview) the first time and dims the pane out of focus; its own link
parameters (`wt-intro`, one-shot; `wt-reveal`, `wt-focus`, `wt-theme`, `wt-tab`,
`wt-split`, `wt-windows`, `wt-layout`, kept in the route's hash query so the
address names the arrangement) and
settings are in that README. It follows an applied Branding Studio kit
(colour, fonts, mark) and has the brand's house AI (Kira, Fintaro) as its
assistant, which opens the business process (booking, mail, offer, contract)
in Macro's live tabs.

## Demo gallery (`gallery/`)

One page to browse and try every combination the demo offers: `?demo-gallery`
(no tools needed), or **Demo controls → UI kit variants → Gallery of all
variants** (`variants/panel.tsx`, `#/demo-gallery`). The route is registered
in `routes/app-router-view.tsx` behind `DEMO_MODE`, draws its own page outside
the app shell, loads lazily and sends the page home without the link or the
tools (`galleryAllowed`).

- `cards.ts` is the card model: every UI kit variant in `VARIANTS` (a new
  one gets its cards by itself) and Macro's own interface under every brand
  (Macro, Kira, Fintaro) in light and dark; the classic logo header for each
  kit brand (the workspace header is every branded Macro card); and the
  onboarding (`demo-start=onboarding`) alone and with each focus mode.
  `galleryLink` builds a card's link with `settings/link.ts` from the page's
  own folder, and names every choice, also the defaults (`demo-ui=macro`,
  `demo-brand=macro`, `demo-focus=classic`, `demo-logo=workspace`,
  `demo-start=signed-in`, `demo-locale` of the page, `workspace-shell=off`),
  because the demo remembers them per viewer and an earlier card's choice
  would leak in.
- `gallery-page.tsx` draws the cards from `@ui` (`Card` raised, `Tabs`,
  `Badge`, `CopyButton`, an anchor with `buttonClasses` for Open, which opens
  in a new tab): filters by interface, brand, colour mode and device (the
  device picks which shots show), a German/English switch that stores the
  interface language, and per card a desktop and a phone screenshot, a short
  description, Open and Copy link. One column on phones, two from `md`, three
  from `xl`.
  The page shares the overview's bar (`view-toolbar.tsx`, `view-section.tsx`,
  `view-state.ts`, `view-list.tsx`: search over the card names and section
  chips with counts in the sticky bar; size or list, Reset view and a
  confirmed Reset demo data below it; foldable sections), with the four filter
  groups labelled above it; the card grid follows the size instead of fixed
  columns, and the list shows one row per card with one thumbnail (the
  desktop shot, the phone shot when the device filter picks phones).
- `manifest.ts` reads `public/demo-gallery/manifest.json` (`{ version: 1,
  generatedAt, shots: [{ card, device, locale, file, width, height }] }`); a
  shot in the viewer's language wins, another language stands in, and a card
  without one (or a page opened from disk, which cannot fetch it) shows a
  neutral placeholder. Non-demo builds drop `public/demo-gallery/`
  (`stripDemoPublic()`, see App patches).
- `shot.tsx` draws one shot or the placeholder; the demo overview
  (`ui/overview.tsx`) shows the same shots on its look cards, and its other
  cards (`overview-cards.ts`) share the manifest under their own ids.
  The "Agents find leads" card (`feature-lead-hunt`, a `page` card whose path is
  `LEAD_HUNT_PATH`, `?demo-live=lead-hunt`) opens the live scene in a new tab;
  `shotOf` is undefined for a page card, and the screenshot script shoots such a
  card on its own page instead (see below), so it shows the placeholder until it
  is shot.
- **Dashboards** (`dashboard-cards.ts`, section `dashboards` right after the
  features, every card marked new): each dashboard demo as its own card, each
  checked to open in the running demo:
  - `dashboard-builder`: the Agents composer with the dashboard builder on Mein
    Tag (`?demo-dashboard-builder=1&workspace-shell=off#/agents`, new tab;
    [Personal dashboards](#personal-dashboards-in-the-native-ui)).
  - `dashboard-live`: the live scene `html-dashboard` (`?demo-live=html-dashboard`,
    new tab; [Live editing](#live-editing-live-edit)).
  - `dashboard-cashflow`, `dashboard-roi`, `dashboard-pipeline`: the seeded HTML
    dashboards `artefakt-liquiditaet`, `artefakt-roi-rechner` and
    `artefakt-pipeline` on their Code block route (`/code/<id>`; desktop opens
    them inline in Drive; [HTML artifacts](#html-artifacts-handlersdocuments-editorsgenerateartifacts)).
  - `dashboard-agent`: the agent teammate's dashboard on its profile
    (`/agent-accounts/<id>`, the id from `seed/agent-teammate-id.ts`).
  - `dashboard-workspace`: the workspace theme's dashboard
    (`?workspace-shell#/workspace/dashboard`, new tab; this turns the theme on
    for the browser, like the parameter always does).
  Home's "Add as dashboard" tiles have no card: Home shows none until a person
  adds one. The `dashboard/:dashboardId` route has no demo answer either. The
  parts these cards need are `agents` and `drive`; the preset `dashboards`
  (Tailor the demo) keeps them.
- `scripts/gallery-shots.ts` takes the shots (see Smoke check and e2e suite).
- Tests: `bunx vitest run --project demo src/demo/gallery
  src/demo/scripts/gallery-shots.test.ts src/demo/ui/overview.test.tsx`.

## Netzplan (`netzplan/`)

Systems, their state and their logical connections, as a map or a list:
`?demo-map=1` (no tools needed), or the demo overview's **Netzplan** card with
`?demo-tools` (`feature-netzplan`, a `route` card). The route `#/netzplan` is
a split pane inside the app shell, like the booking simulator: registered in
`routes/app-router-view.tsx` and `componentRegistry.tsx` behind `DEMO_MODE`,
loaded lazily, and it sends the page home without the link or the tools
(`netzplanAllowed`). The tools gate (`agent/e2e/gate.ts`) checks that a
plain page never draws it. Owner-facing docs: `docs/demo/NETZPLAN.md`.

- `model.ts`: the snapshot format (`version: 1`, `title`, `source`,
  `observedAt`, `nodes`, `links`) and its zod check, with the limits of
  `SNAPSHOT_LIMITS` (250 KB, 80 systems, 220 links, a 20 × 20 grid), unique
  ids and positions, links between known systems and a reading time with a
  zone, not in the future. `exampleMap` is the 12-system example network in
  German or English, `sampleSnapshot` the downloadable sample, `sourceKind`
  the source line (example, snapshot, import, live).
- `session.ts`: an opened file. A plain file is read once; a File System
  Access handle (Chrome, Edge) is read again every 5 s while the tab is
  visible. **Live** shows only for a watched `kubectl-query` file whose newer
  reading is under 30 s old (`LIVE_WINDOW_MS`). Discard and closing the pane
  forget the file; a pick or read that ends after them changes nothing.
- `netzplan-view.tsx`: the page, with the gallery's header and view controls
  (`gallery/view-toolbar.tsx`): **Karte** / **Liste** tabs, remembered in
  `view-state.ts` (`macro-demo:netzplan-view`, the list on a phone), the
  summary and source lines, **JSON öffnen**, **Muster**, **Verwerfen** and
  close. The selected system's details (`details.tsx`) sit beside the view,
  in a `MobileDrawer` sheet on a phone.
- `map-view.tsx`: a column per group with bordered rows and thin SVG
  connectors measured from the rows; selection highlights the system and its
  neighbours; wider than the pane, it scrolls sideways (no pan or zoom).
  `list-view.tsx`: a table grouped by group.
- `scripts/demo-pages/live-snapshot.mjs` writes snapshot files from kubectl
  (`docs/demo/NETZPLAN.md`).
- Tests: `bunx vitest run --project demo src/demo/netzplan`.

## Live agent

`agent/` is a visible agent that works the real UI with its own cursor: it
flies to controls, clicks, types and explains each step in a speech bubble.
It never writes to the store or calls a handler; everything it does a visitor
could do.

The agent is one of the demo's tools: it exists only with `?demo-tools`
(`tools.ts`). `LiveAgentProvider` and `LiveAgentLayer` (`agent/ui/agent-layer.tsx`)
are empty without it, so the page then has no agent, no cursor, controls,
panel, effects or training bar, no `window.__MACRO_DEMO__.agent`, no WebMCP
action tools, and none of the entry points below. The shell's own components
read the agent with `useOfferedLiveAgent()`, which is undefined then; a new
entry point must do the same or check `DEMO_TOOLS`.

- **Autopilot tour**: chapters (`agent/scripts/`, one file each, listed in
  `scripts/index.ts`) made of scenes made of steps (`navigate`, `waitFor`,
  `moveTo`, `click`, `type`, `press`, `say`, `pause`, `assert`, `call`). The
  controls (in the call window while a run is on, see below) pause, resume,
  step by scene, choose a chapter, set the speed
  (Slow 0.5x, Normal 1x, Fast 1.5x; also in the agent panel's footer) and
  stop. The speed is remembered per viewer (`macro-demo:agent-speed`, kept
  by resets) and can come from a link, `?demo-tour-speed=slow|normal|fast`
  (`agent/runtime/speed.ts`, read and removed by `tour-link.ts`; the link card
  offers it next to the agent choice). The runner divides every scripted wait
  by it: pauses, caption and card holds, cursor flights, clicks, press holds
  and each typed key, so the intro card's length estimate is shown at it. Real mouse, keyboard, wheel or touch input pauses
  the run until the visitor resumes. Chapters with `touch: false` are hidden
  on phone and tablet layouts, where the cursor is a tap ring. The tour order
  in `AGENT_CHAPTERS` groups chapters by area (Home and Tasks with Projects;
  Drive; Mail with the three `fintaro-*` chapters, whose booking ends in the
  calendar; Calendar; Channels; CRM; Search, keyboard, AI, Agents, Routines,
  Databases; Team and Notifications; settings, branding and the demo's own
  chapters last), so the tour does not come back to an area; a chapter that
  starts in the area the previous one left reaches it without an address jump
  (`navigate` is a no-op when the route already matches by prefix, Search
  opens Home only when the sidebar search is missing, the keyboard chapter
  opens Home through the rail). A chapter with `inTour: false` is left out of
  the whole tour and played only when chosen or asked for.
- **Typing tour** (`scripts/durchtippen.ts`, chapter `durchtippen`, asked
  for as "durchtippen", "tippen", "typing tour" or "type through"; desktop
  only, not part of the whole tour): one calm pass with Donautal as the
  customer, one scene per area, each opened once from the sidebar (no
  `navigate` after the first `openArea`): a task draft with assignee and due
  date (filled and closed, never submitted), a paragraph at the end of
  "Ideen-Backlog 2027", a message in the sales channel, a reply to the
  customer's thread, an event with the customer's contact as guest on next
  week's Thursday, and a note on the company page.
  Each scene says one caption, pauses 1.2 s, types at the calm pace, pauses
  1 s and pulses the result; the task scene closes its draft instead (Escape,
  `closeTaskPreview`). An area the demo hides is left out. Its e2e
  check is `e2e/checks/durchtippen.ts`.
- **Languages**: the agent speaks the interface language (captions, chapter
  cards, panel, controls and the keyboard practice through `t()`, dates through
  `formatLocale()`); what it types into the world (titles, offer text) comes
  from `context.worldT`, the world's language. A persona's own lines are used
  only under German or English (`personaLocale`).
- **Agent on request**: the Live-Agent panel takes a request in the interface
  language, in English or in German. `core/matcher.ts` picks a command from
  the catalogue (`agent/commands/`, one file per group) by keywords, names
  from the world and dates. Keywords are message keys
  (`demoAgentCommands.*` in `lib/i18n/locales/en/demo-agent-commands.ts`, `|`
  between synonyms, `*` for any ending), looked up in all three languages
  (`commands/phrases.ts`); text is folded with NFKC, accents dropped for
  Latin, Greek and Cyrillic, and Chinese, Japanese, Korean and Thai words
  matched without spaces. Languages are named by their own, English, German
  and interface-language names (`commands/languages.ts`). A model may choose
  instead (see **Model backends**), validated against the catalogue
  (`core/model.ts`). An unknown or incomplete request gets suggestions.
- **Model backends** (`agent/backend/`, the panel's Model section
  `ui/backend-section.tsx`): **Scripted** (the default: the matcher, and the
  optional local WebGPU model only when the matcher finds nothing),
  **Chrome built-in AI** (the Prompt API, `LanguageModel`, on the device; its
  model downloads only after a click on Download model, and the section says
  when the browser has no Prompt API or cannot run it) or **Claude** with an
  API key the presenter enters (Sonnet 5.5 by default, Opus 5.5 or Haiku 5.5,
  from the app's model catalogue). A live model is asked first with the
  request and the catalogue (`buildModelPrompt`, `commandAnswerSchema` as
  structured output), and its answer only picks a command and its
  parameters: the command plays through the same driver, cursor and steps as
  the tour. When it fails (no key, a refused or invalid key, rate limit,
  timeout, no usable answer) the matcher's answer stands and the panel names
  the reason, by code only; no error text from the provider is shown or
  logged. Claude calls go through `fetchModelProvider` with the key in the
  `x-api-key` header only (`anthropic.ts`); **Test key** reads
  `GET /v1/models`. The choice and the key are kept in two separate
  localStorage keys ([storage keys](#storage-keys)).
- **Layers**: `core/` is pure (script and target types, runner, matcher);
  `runtime/` resolves targets by role and name, link, tour target or one data
  attribute, and dispatches real DOM events; `ui/` draws the cursor, the
  controls and the panel inside the demo shell. Every step has a timeout, one
  retry, and either stops the run with a message or is skipped with a note.
  A run first closes what an earlier, stopped run left open (dialogs, menus,
  sheets), and typing gives a focused editor its caret back when the app has
  just reset its content.
- **Effects** (`agent/fx/`): what makes the agent's work easy to follow for
  someone who has never seen the product. A spotlight frames the element of
  each `moveTo`, `click` and `type`, dims the rest softly and names the action
  beside it (Shows, Clicks, Opens, Types); the cursor flies along an arc
  planned in `fx/motion.ts`, a ring closes in before a press, a caret pulses
  where text goes in. In a tour or chapter the narration shows in the call
  window (below); the caption bar then carries only the recap chip and the
  keys pressed (the bubble beside the cursor stays for requests, where the
  agent answers briefly); each
  chapter opens with a card (title, three scenes, estimated duration), and a
  finished run sums up what happened. Scripts add `recap(text)` and
  `highlight(target)` from `fx/steps.ts` where a result shows.
  Spotlight and result pulse hug the smallest meaningful element
  (`fx/tighten.ts`): the control a press reaches, a row, a short line's text,
  the paragraph or selection being typed into, already while a `type` step's
  callout is read before the first key (`typesInto`). What is still larger than 12%
  of the window or 40% of its height gets a small ring at the cursor instead
  (`focusMark` in `fx/geometry.ts`). Key steps of the main chapters carry a
  callout: a `moveTo`, `click`, `type` or `press` with `callout` (or one put
  on a shared builder's step by label with `explainSteps` from
  `core/script.ts`) shows a tooltip-styled bubble beside its element, one
  short line of what and why (`agent.demo.agentCallout*`), placed where it
  covers neither the element, the cursor nor the action label, and never
  lies on the caption bar, the agent's controls or the phone's dock (it
  yields to them and stays away when no side is free; `calloutPlacement`),
  never taking a click; the agent waits until it
  can be read, at the run's speed (`fx/callout-timing.ts`). The layer only
  reads `agent.stage.state`, the run snapshot and those cues; it animates
  `transform` and `opacity` only, and with `prefers-reduced-motion` every
  state appears at once while captions, spotlight and recaps stay.
- **Call window while the agent explains** (`ui/explain-window.tsx`, pure
  state in `ui/explain-window-model.ts`, what it shows in
  `ui/explain-session.ts`): while a run is on (running, paused or
  taken over), the agent shows as a compact call window in the bottom right
  corner instead of the controls bar and the caption's narration, styled like
  Macro's call mini player (`features/channel/Call/views/CallMiniPlayer.tsx`:
  `menu-surface`, title row with Macro's `CallLiveChip` timer, a `bg-panel`
  tile with the persona's avatar as its "video" and the success-coloured
  speaking outline, name tag, a row of `icon-md` call buttons with a danger
  end button). Below the tile: the live transcript (`role="log"`, about four
  lines high; it scrolls the newest line to its start and then follows its
  spoken words in whole rows, `transcriptScrollTop`, with a spacer after the
  last line so no line above shows cut; the agent's newest line word by word at the run's
  speed, held while paused or taken over; the visitor's typed or spoken
  requests from the panel as their own lines, including the request that
  started the run; the skipped-step note) and the chapter's steps (done
  ticked, current highlighted with `aria-current="step"`, closed by default;
  the status line above counts the same steps of the chapter, and the
  chapter's intro card lists every one of them),
  each collapsible, then the chapter select (a full row) and speed tabs. The transcript,
  the open sections, the corner and the call timer live in the agent's
  explain session (`createExplainSession`, a context created with the agent),
  so opening the full panel and closing it, or a new run, keep them; the timer
  starts when a run comes on screen. The window is at most as tall as the
  room between its insets and the safe areas (on desktop also at most half
  the viewport); its body scrolls while the title row and the buttons stay. Buttons: previous, pause or resume, next step (skip), mute, end
  (stops the run) and open the full panel. Mute is shared with an agent call
  (`ui/explain-voice.ts`): a tour starts silent and Mute off reads each line
  aloud with a voice on the device; a call turns the voice on, and Mute
  silences the call's speech too. During a call to the agent it docks above
  Macro's call mini player (`data-demo-agent-window="docked"`): as wide as
  the player, without its own tile, title row or end button, so the player's
  video and the window read as one call window bottom right; hanging up in
  the player ends the run. Otherwise the window moves to another corner when it
  would cover the element the cursor points at, the cursor or Macro's call
  player (`pickCorner`, staying put while its corner is free), and hides
  while the panel is open, and the chapter card. Input in the full panel
  (typing, Escape, its close button) never counts as a takeover, and the
  transcript scrolls back to its newest line when the panel closes. On a phone it is a small card above the dock
  that moves to the top when it would cover what the agent works on
  (`PHONE_CORNERS`), without the avatar tile, at most 45% of the screen high,
  folded to the current sentence with the same buttons (screen readers hear
  each sentence once, whole); a tap unfolds the transcript, steps and speed.
  While a chapter card is up it folds, so the card stays readable. Under reduced motion lines appear whole. It
  carries `data-demo-agent-controls` with the run status, so the e2e checks
  drive it like the old bar (`e2e/interface.ts` unfolds the phone card before
  the speed). Each press records a `demo.agent_window.action` span and each
  corner change `demo.agent_window.move` (action, corner, docked, mode; no text).
  A finished run goes back to the docked bar with Again, New request and
  Close (`ui/controls.tsx`).
- **Shows** (`agent/show/`): a story in acts that the kit's own 3D figure
  tells on the running demo. It stands at the bottom right, looks at what it
  talks about and speaks in a large bubble while the agent's cursor works the
  real screens; every act opens on a card (title, picture, benefit, time of
  day, `today` or `demo`). The first one is `scripts/kira-tag.ts`, one day in
  the Kira world (`?demo-tools&demo-brand=kira&demo-tour=kira-tag`): seven
  acts on an invented customer's three questions. A show is a chapter
  (`showChapter`) that plays on its own, never in the whole tour, on desktop
  only, and `world` binds it to a world pack.
  - *Write one* as a `Show` (`show/define.ts`): `goals`, `acts` and a
    `goodbye`. An act has `title`, `benefit`, `clock`, `time`, `status`, a `picture`
    (built from `show/pictures/pieces.tsx`), an `enter` transition, the
    `opening` lines said over its card, `prepare` (steps that open its screen
    out of sight; wait there for an element of that screen) and `play`. The
    goodbye's card can have a `note`: small print, such as that the data is an
    example and the voice made by AI. A point on it with the status `next` is
    the viewer's own first step and stands out. In `play`, `say` starts a line
    and the next steps run while it is said,
    `closer`/`wide` move the camera, `cut` changes the screen within the act,
    `tick` ticks a goal; the usual steps (`click`, `type`, `waitFor`) do the
    work. Put what the viewer does in this story into `yours([...])`: the
    cursor's tag then says that the figure only shows it ("Kira zeigt: Das
    machst du"), and names the AI alone where it points or writes itself. Lines are `{ de, en }` with `*…*` around the words that matter:
    short ones, one thought each.
  - *Transitions* (`show/core/transitions.ts`): `iris`, `dive`, `orbit`,
    `flip`, `fly`. The app stays one mounted page that is moved as a whole
    (`show/stage.ts`), so nothing reloads. Under reduced motion every state
    shows at once.
  - *The figure* (`show/figure/`) is drawn by one WebGL shader from a pure
    pose (`show/core/figure-pose.ts`), with the applied kit's wordmark on its
    chest; without WebGL the story goes on without it.
  - *What it does to the page*: side columns fold while it is on and come back
    after it (`show/sidebars.ts`). Behind the card of the first act it marks the
    demo's data and holds saving (`show/practice/example.ts`). `fresh` of a show
    then puts the rows its story needs back to their seeds, so it plays whatever
    the visitor did with them before; a tutorial goes back to that beginning
    before every act it shows. When it ends, or is stopped, tables and documents
    go back to the mark (`show/practice/rewind.ts`), and only then the app reads
    them again: what it keeps by itself of messages and requests begins anew
    (`refreshAfterRewind` in `variants/bridge-refresh.ts`), or a message posted
    a second time would not show. This takes back everything done meanwhile,
    the visitor's own changes as well: what is to stay is done before or after
    it. A reload meanwhile opens the data as it was, with the visitor's own
    columns. `kira-tag` has its two customers' mails fresh, takes the day's
    later messages back and lets them arrive at their moment
    (`seed/kira-day/story.ts`). While the tab is hidden the show waits. Out of
    sight, the page is out of the keyboard's reach (`inert`), except while the
    agent opens the next screen behind an act's card; Escape leaves the overview.
  - *Its voice* (`show/recorded-voice.ts`): every line can be recorded, all of
    a show's lines in one file per language with a sheet of their places
    (`show/voices/<show>.<language>.mp3` and `.json`). It plays from these
    files, so nothing leaves the page. A show sounds from the start when the
    visitor pressed something on the page before, and otherwise after **Sound
    on**, as browsers require; without a recording a voice on this device
    reads the lines. The voice is made by AI, and no real person's voice is
    copied. After a change to what is said, record the new lines and pack them:
    `scripts/record-show.ts --script-only` writes the lines,
    `scripts/pack-show-voice.ts` turns one `.wav` per line into both files, and
    `recorded-voice.test.ts` fails while the sheet and what is said differ. The
    list, the sheet and the test cover the show and its tutorial
    (`show/spoken-lines.ts`). Sound that came with the show ends with it, and a
    show does not turn it on again for a visitor who turned it off.
  - *A film of it*: `scripts/record-show.ts` plays the same show frame by
    frame, with the recorded lines' times (`--voice`), under automation only
    (`?demo-film`). Beside the film it writes when each line, transition,
    press and key happened, for the sound. The first card of a film stands from
    its first frame on, and a film ends on its last card (`goodbye`), a moment
    after the last word, not on the page behind it. With `demo-tour-mode=lernen` that page plays the
    tutorial's clips instead (`buildLesson` in `show/practice/lesson.ts`): the
    overview up to its board, then every act that has a `lesson`, each from its
    whole card and its `context` line (if it has one) to its result. No scene
    waits for a viewer. The day goes on in a film: an act begins no earlier than
    its `time` ("14:05"), and `later(minutes)` lets time pass within it
    (`show/day-time.ts`), so the page dates what happens as the story tells it.
    Live, both do nothing. While the next screen opens out of sight (`cut`), the
    page goes on and the film waits (`unseen` in `show/state.ts`). The page marks a clip with the moments `begin` and `end`, and the
    last word of a line with `said` (`show/state.ts`).
  - *Its check*: `agent/e2e/agent-e2e.ts --brand=kira --chapters=kira-tag
    --viewport=desktop` (`e2e/checks/kira.ts`).
  - **Make a tutorial**: the figure shows each act, then the viewer does the
    same with an example of their own
    ([`agent/show/practice/`](agent/show/practice/)). All commands run from
    `apps/web`.
    1. *Decide the case*, one per act: what the viewer can do afterwards, the
       example the figure shows, and a similar one for the viewer: the same
       way through the app, another occasion. Two or three acts are enough.
    2. *Scaffold it*:
       `bun src/demo/scripts/new-tutorial.ts --id=<id> --world=<pack id>
       --acts=<act>,<act>` ([`scripts/new-tutorial.ts`](scripts/new-tutorial.ts);
       `--dry-run` only lists). It writes `agent/scripts/<id>.ts` (the show),
       `<id>-practice.ts` (the viewer's tasks), `<id>-pictures.tsx` (one picture
       per act, for its card and its tile) and `<id>.test.ts`, and registers the
       chapter and its two texts. It plays at once, with a small example
       that writes a task down. The world has to be one that a kit opens
       (`kitIds` of its pack), and the example uses the screens of the Kira
       world, today the only one. A bad or taken id and another world end it
       with exit 2, a missing anchor with exit 3, and nothing is written.
    3. *Write the lines* at every `Fill in:`
       (`grep -n "Fill in" src/demo/agent/scripts/<id>*`), and delete the
       comment; then both texts in `en/demo.ts` and `de.ts`. The figure says
       "Du", the interface "Sie". A line has at most 74 characters and 15
       words, a task's `ask` 62 and 15, a hint 68 characters. An act is shown
       in 8 to 50 seconds, the overview takes less than 60. One to three tasks
       per act, each with a hint for every place on the way, the steps with
       which the figure does it (none for a decision or for sending), and an
       end that is a result in the app, never the press. If a step fails all
       the same, the tutorial goes back to its tiles and says so there. The
       hints go from the last place to the first: the ring goes around the
       first one in the list that is on screen, and the button that opened a
       dialog still is. Another way is no mistake, and nothing is promised
       ([`show/core/quality.ts`](agent/show/core/quality.ts)).
       A hint with `when` answers what does not help: it comes first in the
       list and appears unasked. An `early` end is for who got there without
       the task before, which then is not ticked. `card` is the line on the
       card before the try, where it differs from the act.
    4. *Check it*: `bunx vitest run --project demo
       src/demo/agent/scripts/<id>.test.ts src/demo/agent/runtime/tour-link.test.ts`,
       then play it as a viewer does, on the static build of [Run it](#run-it)
       (`bun run demo:pages`, then in a second terminal
       `node ../../scripts/demo-pages/serve.mjs ../../site
       --base=/macro-offline-demo/ --port=4173`):
       `bun src/demo/scripts/play-tutorial.ts --show=<id> --by=hand`
       ([`scripts/play-tutorial.ts`](scripts/play-tutorial.ts); the Kira world
       only). It and the next step's script look at that address; `--url` names
       another. The test reads the texts, only this run sees the app.
    5. *Give it a voice*, if it should have one:
       `bun src/demo/scripts/record-show.ts --script-only --show=<id>
       --locale=<de|en> --out=<lines>.json`, one `<line id>.wav` per line in a
       folder, then `bun src/demo/scripts/pack-show-voice.ts --show=<id>
       --locale=<de|en> --lines=<lines>.json --sounds=<folder>`.
    6. *Hand it out*. A link:
       `?demo-tools&demo-start=signed-in&demo-brand=<kit>&demo-tour=<id>&demo-tour-mode=lernen`,
       with `&demo-tour-act=<act>` for one act; the kit has to belong to the
       world. The first tutorial of a world in `AGENT_CHAPTERS` is also the
       one the help menu, the start dialog and the request "Beispiele" open; a
       second one in the same world is reached by its link only.
       Films of what the figure shows, without the viewer's part, from the same
       served build: `bun src/demo/scripts/record-show.ts --tutorial --show=<id>
       --out=<folder>` ([`scripts/record-show.ts`](scripts/record-show.ts); it
       opens the Kira world, `--param=demo-brand=<kit>` another).
       The folder then holds `ueberblick.mp4` (every case on its card, then the
       board to be read), a clip per act that stands on its own
       (`01-<act>.mp4`, `02-<act>.mp4`, …), `film.mp4` (the whole show) and
       `texte.json` (the lines of every film with their start and end in
       seconds, for subtitles and a voice). An act gets a clip when it has a
       `lesson`.
- **How the cursor moves and looks** (`fx/motion.ts`, `fx/human.ts`,
  `fx/pose.ts`, `runtime/hands.ts`, `ui/cursor.tsx`, `ui/agent.css`): a
  rounded arrow in the accent colour with the app's control shadow, and a
  name tag in the accent button's colours (its ink is the app's contrast
  choice for any kit colour), always with the AI label ("Fintaro · KI");
  at the window's right edge the tag turns to the pointer's left.
  Its pose shows as shape (`data-pose` on the cursor): idle breathes and
  drifts, moving lifts and leans into the way, hover gathers, press
  squashes and springs back, typing steps aside, thinking sways with the
  app's working dots in the tag, waiting holds back, done nods with a check.
  On a phone the tap ring closes on a press, fills while it is held and
  springs back. A flight takes as long as Fitts' law says for its length and
  the target's size (140 to 820 ms at 1x), bows asymmetrically, leaves fast
  and lands softly, and a long one runs a few pixels past and settles. The
  spotlight is on the target a beat before a long flight starts; the cursor
  rests briefly on what it presses, a little longer before a primary,
  submit or danger button. Typing has a rhythm: bursts inside words, pauses
  at spaces and punctuation, now and then a thought before a word; at the
  usual pace every pause is 1.45 times the quick rhythm (about 15 characters
  a second at 1x). A `type` step with `pace: 'calm'` (or every step passed
  through `calmly()`) types slower still (every pause 2.25 times longer, a
  thought before about every third word) and never slips. `pace: 'quick'`
  types a word that opens a menu in one go, so its whole list does not flash
  by first, and `pace: 'swift'` writes a sentence in a show in less than half
  the time. All paces follow the speed; the intro card estimates them with `expectedTypingMs`.
- **Small mistakes**, seeded per chapter or command (`agent.motion({ seed })`,
  default 2027: the same run plays the same way): now and then the pointer
  lands beside a small target or at the end of a long flight, rests, and
  corrects (only the pointer goes there: hover and press happen on the
  target), at most once in five approaches; a long text gets at most two
  wrong neighbouring keys in mid-word, typed, noticed and taken back with
  Backspace (checked: an editor that ignores the key, as the phone's reply
  editor does, gets the browser's own delete). After each slip the field must hold what it held before, else
  it is repaired and the run plays no more mistakes; the e2e compares what
  every field held with and without mistakes. None are played above 2x,
  with `?demo-fast`, with `prefers-reduced-motion`, when tests switch them
  off (`agent.motion({ mistakes: false })`, set by `agent-e2e.ts` unless
  `--mistakes`, which also leaves out `?demo-fast`), in short texts (under 12 characters), or in password,
  code, address, number, search and completing fields.
- **Never still for long**: a request is taken up at once (the panel makes
  way, the cursor lifts off with a thinking sign and the bubble streams the
  prepared answer, which is read while the cursor already works), with or
  without the local model. While a step shows nothing for 240 ms (a page
  or list loading) the cursor drifts towards where the work shows and,
  after 650 ms, the bubble and caption say what it waits for. Targets at
  1x: first reaction within 100 ms of a request, first movement within
  300 ms, no still stretch over 400 ms outside reading pauses; the app's
  own long tasks (a heavy first render) can still hold a frame.
- **When the agent stops working** (the run ended, was stopped, paused or
  taken over) nothing that marked its work stays: spotlight, dimming, action
  label, press ring, caret pulse, result pulse and drag ghost go at once
  (`clearMarks`, `Spotlight`'s `live`), and a visitor who took over also loses
  the caption until the run resumes. A finished tour or chapter sums up the
  whole run (`fx/summary.ts`): the scenes that played, the cursor's presses
  since the run began, the steps' time and the newest four recaps, all shown
  at once. The summary opens beside the bar, stays as long as it takes to read
  (4 s plus 1.2 s a line, 10 s at most) and folds into the bar at the
  visitor's first click, key, scroll or touch; the bar then reads "Done · 4
  steps · 10 clicks · 18 seconds".
- **Where the finished bar docks** (`dockSide` in `fx/geometry.ts`, measured
  in `fx/tracking.ts`, `fx/keep-clear.ts`): at the bottom edge, on a phone
  above the dock and its floating buttons (`[data-float-region]`). It moves
  to the top only when bar or summary would cover something that must stay
  usable there: the control the run worked on or marked last, a composer (a
  text field no taller than 40% of the window), a primary action
  (`data-variant` primary or accent, a submit button) or the phone's dock
  island; of two such sides it takes the one that covers less, and it returns
  to the bottom once that is free (for example when the summary has folded).
  The page under it is measured again every 250 ms.
- **Replays** (`scripts/replay.ts`): a presenter plays a chapter more than
  once, and a chapter creates nothing twice. Before the steps that create
  something, `replayOf(exists).look` reads whether an earlier run left it (in
  the loaded world or on the page; reading only); `first(steps)` then plays
  on a first run and `again(steps)` on a replay, where the agent points at
  the earlier item, says in the bubble that it is there from an earlier run,
  and the recap reads "From an earlier run, not created twice". A scene that
  is started again looks again. Resetting the demo brings the creating back.
  What each chapter does on a replay:

  | Chapter | Created once | On a replay |
  | --- | --- | --- |
  | `home-und-aufgabe` | nothing: it fills a task draft (title, urgency, assignee, due date) and closes it; only the visitor submits | points at the task when the visitor submitted it (found in the list), else previews a draft. An existing draft is left untouched |
  | `e-mail` | the reply in the customer's thread | says so and shows the thread under Sent |
  | `kanaele` | the answer, the thumbs-up, the thread reply | points at each; the thumbs-up is left alone (its button would take it back) |
  | `kalender` | the event on next week's Tuesday | goes to that week and shows it |
  | `dokumente` | the line (read from the open document) and the comment | points at each |
  | `routinen` | the routine, by its name | opens it and runs it once more: each run adds a run to its history, as "Run now" does |
  | `team-und-freigaben` | the share with the sales channel | opens the channel and points at the message that carries the document |
  | `crm` | the note at the customer | points at the note; the deal's stage alternates as before |
  | `durchtippen` | the paragraph, the channel message, the reply, the event and the company note (each its own text, distinct from the area chapters); the task it only previews as a draft and closes, so only the visitor submits it | points at each and says it is there from an earlier run; the task only when the visitor submitted it, else it previews a draft (an existing draft is left untouched) |
  | `agenten` | the request in the sales assistant's session | points at the earlier answer |
  | `agent-bildschirm` | the agent teammate Lotta (Invite Agent) | opens the DM with the agent hired earlier; taking over and handing back play on every run |
  | `fintaro-angebot`, `fintaro-termin` | the offer reply, the booked event | says so and shows it under Sent, in the calendar |
  | `gesamter-ablauf` | the prospect's booking (one request id per world), the thank-you mail, the offer document (by its name), its share and the offer mail, the sent order form | shows the booking's confirmation, the thread, the offer; leaves a sent contract and a won deal as they are |
  | `datenbanken` | nothing: each run adds another applicant | five names rotate with the row count and repeat from the sixth run |
  | `projekte-und-board` | nothing: the card alternates between In Progress and In Review | moves the card to the other status; a view the visitor deleted or renamed stops the run at its sidebar row |
  | `onboarding` | Clara's onboarding (her steps, the team she joins, Free), when the run starts in it (`?demo-start=onboarding`) | the walk is left out once the onboarding is done; the chapter starts at Home's setup card. `?demo-start=onboarding` (or the demo controls' Onboarding) starts it fresh |

  Left as they are: `ki-assistent` starts a new conversation through the
  document's Ask button on every run, as it does for a visitor;
  `benachrichtigungen` marks the next notification done; `fintaro-postfach`
  puts away the next routine mail it finds. Requests in the panel ("create
  an event …") create what was asked every time.
- **Entry points** (all only with `?demo-tools`): the start dialog's guided
  options, the demo controls, the rail's help menu, the More menu on phones, and
  `requestDemoShell('agent')`.
- **Entries to a tutorial** (`?demo-tools`, desktop, in a world that has one):
  "Beispiele ansehen und ausprobieren" / "See examples and try them" is the
  first item of the help menu and the first, preselected choice in the start
  dialog. A request such as "Zeig mir Beispiele" or "Show me examples" does the
  same through the command `start-chapter` (chapter `examples`). All of them run
  `runChapter(id, { learn: true })` and open the overview; the bar's "Again"
  repeats the tutorial, not the show. `lessonChapter(touch)`
  (`agent/scripts/index.ts`) decides which chapter that is: the first offered
  one with a `lesson`. The page reads it as `agent.lesson()`; the help menu,
  which must not load the scripts, reads `demoLessonOffered()`
  (`settings/access.ts`) and asks with `requestDemoShell('lesson')`. In a world
  without a tutorial the request "Beispiele" starts the tour.
- **Persona and training** (`agent/persona/`, `agent/lessons/`): the agent
  presents itself as the brand's house AI, "KI in Ausbildung" / "AI intern":
  Kira under the four Kira kits (`kira`, `kira-editorial`, `kira-sculptural`,
  `kira-bento`), Fintaro under the Fintaro kits and Macro (`MACRO_PERSONA`,
  `DEFAULT_PERSONA`) under Original Macro and every other kit
  (`personaForKit`), so no brand shows another brand's agent. The persona is data
  (name, role, avatar, tone, optional phrases; `declaredAi` is the literal
  `true`) and the panel title and the cursor tag always carry the AI label;
  a kit brings its own through `registerPersona(kitId, persona)`, else its
  `voice.tone` speaks. Every agent title, scene title, command and example
  takes the name as `{{name}}`: pass `personaParams(persona)` at each
  `t(titleKey)` (the boot persona outside a run: `agent/persona/current.ts`).
  German wording is neutral ("die KI", no pronoun), and requests answer to
  both names (`fintaroAddressee`: "fintaro|kira|…"); the AI-assistant chapter
  no longer answers to "kira". Three chapters play the intern at work (`fintaro-angebot`,
  `fintaro-postfach`, `fintaro-termin`: prepared offer text, putting routine
  mail away, booking in the calendar), all with prepared answers and no
  model; the Kira brand's world leaves them out (`omits`). Routine mail is a single notice that waits for no reply and is not
  from a customer (the seeded inbox has no Noise). Phones play the inbox
  chapter only: the offer and the booking drive the desktop's reply composer
  and calendar dialog. The chapter `gesamter-ablauf` ("{{name}} spielt den
  ganzen Ablauf", desktop, played on request: `inTour: false`) walks one
  customer (Bäckerei Steinbauer) through the whole process: the prospect
  books Lena's intro call on the public booking route (confirmation, CRM
  contact, follow-up task), the house AI thanks her by mail, copies the
  sales team's neutral offer template „Vorlage Angebot“ / "Offer template"
  (seed key `angebot-vorlage`, no customer in it; `POST
  /dss/documents/:id/copy`), adds the customer's line under „Ihr Angebot“,
  shares it
  with the sales channel and mails it; the customer answers and asks for
  the contract (`handlers/email/scripted.ts`); the AI sends the seeded order
  form from Contracts, the customer signs on her own
  (`handlers/contracts/counterpart.ts`), the AI moves the deal to Won and
  points at the follow-up task. The countersignature stays with the
  visitor. Every step works by hand too; the ready-made links „Kira ·
  Gesamter Ablauf“ and „Fintaro · Gesamter Ablauf“ start it signed in. "Train Fintaro" in the panel records what the visitor does once
  (real clicks, typed text, Enter/Escape; targets are kept only when they find
  the element again) as a lesson in localStorage `macro-demo:fintaro-lessons`
  (12 lessons of 60 steps at most) and repeats it with the cursor from the
  panel or by request ("Fintaro, wiederholen Sie das"). Nothing leaves the page.
- **Keyboard shortcuts** (`agent/keys/`, chapter `scripts/tastatur.ts`,
  commands `commands/tastatur.ts`): the app's own shortcuts in two modes, both
  offline. `keys/shortcuts.ts` lists the lessons from the real registry
  (`@core/hotkey/tokens`; read from `KeyboardShortcutsDialog.tsx` and
  `GlobalHotkeys.tsx`, nothing invented): command menu `cmd+k`, search `/`,
  create `c`, go to home/tasks/mail/calendar/channels/files `g` then
  `h`/`t`/`e`/`r`/`c`/`f`, toggle navigation `cmd+.`, shortcut list `?`
  (`shift+/`), settings `cmd+;`, a second pane `\` and close it `cmd+escape`
  (`cmd` is Control away from a Mac, as in the app). Desktop tabs
  (`shift+cmd+w`) exist only in the macOS app and are left out. Each lesson
  names its registry token, and `lessonAvailable` reads the live registry
  (`keys/registry.ts`, every scope): a key the app dropped or moved is left
  out of the show and the practice, never shown. The show reads it once per
  lesson, so a registration that comes or goes mid-lesson never cuts one in
  half.
  - **Show** (chapter `tastatur`, request "Tastenkürzel zeigen" / "Show
    keyboard shortcuts"): per shortcut the agent clears the page, shows the
    keys large in the app's `Hotkey` style (`fx/keys-view.tsx`, a `keys` cue,
    drawn against the caption bar on the side the bar leaves free),
    says what they do, presses them as real `KeyboardEvent`s on the focused
    element (`keys/press.ts`), checks the result in the app (a dialog, the
    route, the navigation, a second pane) and holds it for a moment. Three
    scenes: find and create, move around, arrange the view. A show stopped
    or failed half-way puts the page back (`settleShow`: navigation
    shown, a second pane closed, a cut-off lesson's menu closed); a show
    paused or taken over is left as it is, since it may resume. Every run's
    end clears the show's state, so a later run of another chapter that is
    stopped leaves a second pane or a hidden navigation alone.
  - **Practice "Du bist dran"** (request "Shortcuts üben" / "Practise
    shortcuts", or the panel's Keyboard section): the bar at the window's
    lower edge names a shortcut and waits for the person's own key press
    (`keys/practice.ts`, a window capture listener). A right press goes
    through to the app, so its real result shows ("Right!"), then the page is
    reset (layers closed, focus off fields, navigation shown, home view;
    Tasks for "go home", whose result would not show from home) and
    the next shortcut comes; a wrong press is held back (nothing happens in
    the app) and named in the feedback, the answer shows after two wrong
    presses or with Hint; Skip gives a shortcut up; the bar shows x/y and
    ends with a summary (right, first try, skipped, what to retry) and
    "Practise again". A sequence (`g`, then `h`) waits two seconds like the
    app's own leader key; a wrong second key also takes the app out of its
    "go to" scope, and the first key pressed again starts over in both, so a
    quick retry works. A key a layout types with Shift (`/` is Shift+7 and
    `;` Shift+comma on a German keyboard, which the app reads as `shift+/`
    and `shift+cmd+;`) counts as that key (`layoutAlias`), not as the
    shortcut list; when it is the one asked for, the practice gives it to
    the app as an agent key, so the real command runs. Escape is no
    answer: it reaches the app and is not counted. Keys typed into the
    agent's own fields reach them, and the summary hands the keyboard back.
    Any agent run ends the practice first. Layout-dependent keys (`\`,
    `cmd+escape`) are only shown, never asked for. Progress (`known` lessons) is kept only in
    localStorage `macro-demo:keyboard-practice`; nothing is tracked or sent.
  - **Phones and tablets** have no hardware keyboard: the practice is not
    offered (`touch: false`, the panel's button is disabled with a hint,
    `startPractice()` answers `'touch'`) and a request to practise plays the
    show, which on touch only shows the keys large and says what they do,
    without pressing anything.
  - **How the agent's keys reach the app**: the app's hotkey root ignores
    untrusted key events. `lib/core/hotkey/hotkeys.ts` lets through those the
    agent marked itself (`agent-keys.ts`, a `WeakSet` of its own events),
    only with `DEMO_MODE` and `DEMO_TOOLS`; every other synthetic event stays
    ignored, as does everything on a page without `?demo-tools`.
  - Pure parts with unit tests: `shortcuts.ts` (lessons, registry check),
    `matcher.ts` (key event to registry spelling, sequence), `session.ts`
    (session, hint, summary, progress), `press.ts` (key events).
- **Work chapters** (`scripts/dokumente.ts`, `projekte-und-board.ts`, `crm.ts`,
  `suche.ts`, `einstellungen.ts`, `onboarding.ts`; commands in
  `commands/arbeit.ts`): open a document, add a line and comment it; open
  Release 4.3, read the saved view "Release 4.3 – Kanban" (one column per
  status) and move a card to another status through its status control,
  then the views "Team board", "Roadmap – Timeline" and "Project timeline";
  move a deal and leave a note at the customer; search a document and a
  customer's name and open a hit; switch the colour scheme and restore it;
  where onboarding starts. Each chapter alternates the value it changes
  (status, deal stage, colour scheme), so it also works on a second run. The
  commands are "open document <name>", "move deal <company> [to <stage>]",
  "search <text>" and "switch theme". Phones play the documents, search,
  settings and onboarding chapters and all commands but "move deal" (`touch:
  true`): Drive opens from "Files" in the dock's More sheet, the search from
  the dock, the settings are a sheet, and "open document" goes through the
  search. The projects and CRM chapters stay on desktop (`touch: false`):
  they drive the sidebar, the seeded saved views, a board card's status pill
  (the driver has no drag) and the pipeline table's stage picker. The CRM
  chapter reaches the company list through the
  sidebar's Companies entry and opens the company only when its page is not
  already on screen (`openCompanySteps`), so the note scene stays where the
  previous scene ended. The document line is appended as the next block at
  the document's end (caret behind the last character, then a `beforeinput`
  "insertParagraph" as the browser sends it: the editor leaves Enter to the
  browser on phones). The language is not switched by a chapter (the page
  may reload and a run has no resume); "Switch to English" does it, in
  place when the world stays the same. A run
  stopped midway leaves the screen as it is, so each chapter starts from
  there: the projects chapter switches a board back to the list, and the CRM
  chapter reopens the pipeline when its table shows no rows (Known gaps).
- **Communication chapters** (`scripts/e-mail.ts`, `kanaele.ts`, `kalender.ts`,
  `ki-assistent.ts`, with the shared steps in `mail-steps.ts`,
  `channel-steps.ts`, `calendar-steps.ts`; commands in `commands/kommunikation.ts`):
  read the customer's offer mail, reply and find it under Sent; post in the
  sales channel, react and answer in a thread; create an event with a guest
  next week and find it in the week grid; ask the assistant for a summary of
  the Jour-fixe minutes and show the streamed answer. The commands are "reply
  to the mail from <company>", "post in channel <name>: <text>", "create an
  event [with <company>] [on <day>]" and "ask the AI [about <document>]".
  Only the e-mail chapter and the reply command are offered on phones
  (`touch: true`): there a thread is its own screen at `/email/<id>`, a
  waiting draft opens in a reply sheet over the thread, and Sent is reached
  through the folder sheet. The channels chapter stays desktop-only: a phone
  message has no hover toolbar but a long-press menu (`data-long-press`), and
  the agent has no long-press step; that path was not tried (the phone's
  channel screen is `/channel/<id>`, its list rows are buttons and the
  composer is collapsed until tapped). The calendar and the assistant were
  not tried on a phone layout either. The calendar steps read which
  week is on screen from the live grid's column headers (`th[data-date]`):
  the grid keeps the weeks beside it rendered off screen, has no headers while
  it slides, and the rail's calendar entry reopens the week shown last. The
  channel list writes the age of the last message straight after the channel's
  name ("vertriebnow"), so a row is matched by the name's start. A repeated
  run creates nothing twice (see **Replays**). The calendar's guest list is a
  popover of its own beside the composer: a known contact is picked from its
  suggestions by the address, an unknown address through "Add <address>", and
  the list is closed before the event is created. Gaps: the channel's hover
  toolbar is opened by focusing the message (a synthetic pointer cannot
  hover); the assistant's summary bullets come from
  the comments of the minutes, because the scripted summariser does not read
  the document body.
- **Platform chapters** (`scripts/agenten.ts`, `routinen.ts`, `datenbanken.ts`,
  `team-und-freigaben.ts`, `benachrichtigungen.ts`, `demo-welt.ts`, with the
  shared steps in `agent-request-steps.ts`, `routine-steps.ts`,
  `database-steps.ts`, `share-steps.ts`; commands in `commands/plattform.ts`):
  open the sales assistant's session and start a new request with its
  streamed answer and tool steps; create a weekly routine from a template and
  show its runs; find the applications database in Drive (Shared with me), add
  an applicant, change two cells and see the rows as a board; read the team's
  members and roles and share a document with the sales channel; open the
  inbox, mark one notification done and mute a channel; show the demo controls
  and cancel the reset. The commands are "start agent request: <text>",
  "create routine: <template>", "add a row to the database <name>: <text>",
  "share document <name> with the channel <name>" and "show my
  notifications". Applicant names rotate with the table's row count; the
  routine and the share are made once (see **Replays**).
  The database screens are not translated in the app, so their controls are
  matched in English in both worlds. The table draws rows out of view, and
  rows while it scrolls, as previews without cell buttons, so a record added
  on a later run (below the fold) is brought into view before its cells are
  pressed, and a cell whose list does not open is pressed again (three
  tries). All but the demo-world chapter hide on
  phone layouts (`touch: false`). The demo backend announces a routine's run
  on the gateway socket (`scheduled_action_update`, started and stopped) and
  stores its result in the shape the app reads, so "Run now" shows the run in
  the history. Two gaps of the app's own navigation are worked around in the
  steps, not patched: from an open agent conversation the workspace's
  Routines entry changes the address but keeps the conversation on screen
  (the steps start a new conversation first), and from a Routines page the
  rail's Agents entry does nothing (the steps press the workspace's own
  Agents entry).

`window.__MACRO_DEMO__.agent` drives it from tests (open the page with
`?demo-shell&demo-tools`):

| Member | |
| --- | --- |
| `run(chapterId, { speed?, locale? })` | Plays one chapter; resolves `{ status: 'done' \| 'failed' \| 'stopped', outcomes[], error? }`, one outcome per step (`label`, `status: 'ok' \| 'not-needed' \| 'skipped' \| 'failed'`, `attempts`, `ms`, `detail`). Another `locale` reloads into that world and plays there. |
| `tour({ speed?, locale? })` | Plays every chapter of the layout in order. |
| `ask(text)` | Asks like the panel; resolves `{ kind: 'match' \| 'incomplete' \| 'unknown', commandId?, params?, reply, suggestions[], byModel, result? }` once the command has played. |
| `state()`, `stop()` | The controls' state (run snapshot, mode, scenes, speed, transcript); stops the run. |
| `motion({ mistakes?, seed? })` | Switches the small mistakes on or off and sets their seed; returns the settings and what the newest run played (`played`: misses, slips, unverified corrections, and what each typed field held). |
| `chapters()`, `commands()` | Chapter ids and titles of this layout; command ids with example requests. |
| `fintaro` | The persona and training: `persona()`, `startTraining(name?)`, `finishTraining()` (the saved lesson), `cancelTraining()`, `lessons()`, `replay(lessonId, speed?)`, `forget(lessonId)`. |
| `keyboard` | The shortcuts and the practice: `lessons()`, `shown()` (what the last show pressed and only showed), `available()`, `startPractice({ all? })` (`'started' \| 'touch' \| 'empty'`), `restartPractice()`, `skip()`, `hint()`, `stop()`, `state()` (lesson asked for, phase, counts, summary, known), `forgetProgress()`. The keys of the practice are pressed with the browser's own keyboard. |

```sh
# Unit tests: matcher, runner state machine, target resolution.
bunx vitest run --project demo src/demo/agent
# The effects at reading speed: a screen recording, stills of it, and frame times.
bun src/demo/agent/fx/fx-check.ts http://localhost:3005/ \
  [--chapters=<id>,…] [--viewport=desktop|phone] [--locale=de|en] [--speed=1] \
  [--motion=reduce] [--scheme=dark] [--out=<dir>]
# In a browser: every chapter and one request per command, desktop and phone, DE and EN.
bun src/demo/agent/e2e/agent-e2e.ts http://localhost:3005/ \
  [--viewport=desktop|phone] [--locale=de|en|<language>] [--chapters=<id>,…] [--only=<command id>,…] \
  [--commands="<request>|<request>"] [--interface] [--keyboard] [--gate] [--speed=6] [--out=<dir>] [--json=<file>] \
  [--video=<chapter id>] [--mistakes[=<seed>]]
# Training Fintaro like a visitor (panel, real clicks, replay, reload), desktop and phone.
bun src/demo/agent/e2e/fintaro-training.ts http://localhost:3005/ \
  [--viewport=desktop|phone] [--locale=de|en] [--out=<dir>]
```

The e2e passes when every run ends `done` with every step `ok` or
`not-needed`, the check of the chapter or command in `agent/e2e/checks/`
finds its result on screen, the page threw nothing and no request left the
page. `--locale=fr` (any other interface language) opens the English world,
asks the agent to switch to that language, checks the interface is in it, and
runs only the chapters, `--commands` and `--gate`. `--interface` uses the panel and the controls by hand; `--keyboard`
plays the practice with Playwright's keyboard (wrong press, hint, right press
with its real result, a German keyboard's Shift+7 slash sent through the
DevTools protocol, a two-key sequence retried at once from Tasks to home,
skips, summary, progress kept; a phone
must refuse it, `e2e/keyboard.ts`); `--gate` opens a
page without `?demo-tools` and fails when it finds the hook, the layer, the
practice bar or an entry point, when a scripted key press opens anything,
or when a variant's route or the gallery's `#/demo-gallery` draws anything
(`e2e/gate.ts`). A new chapter adds its file, one line in `scripts/index.ts`, its
`demo.agent…` texts in English and German and its check; a new command group adds
its file, one line in `commands/index.ts`, its keywords as
`demoAgentCommands.*` keys in English and German (the catalogue test fails
without both) and its check.

## Live editing (`live-edit/`)

Agents write into real files while the visitor watches: one agent typing a
note into the real editor, or several in parallel, each with a name, a colour,
a chip and a cursor like a collaborator. Scenes are data (`live-edit/scenes`),
editors are adapters loaded on first use (`live-edit/adapters`); nothing
loads on a page that never starts one, and nothing leaves the page.
`live-edit/README.md` is the guide for adapter and scene authors.

- **Start**: `?demo-live=markdown-single` (see the URL table), the "Live
  editing" section of the demo controls (with `?demo-tools`, or on a page
  opened with `?demo-live`), or `__MACRO_DEMO__.liveEdit.start(id)`.
- **Controls**: a floating dock with the agent chips and a bar (pause, resume,
  stop, speed 0.5 / 1 / 2, start again, close). The dock keeps clear of the Demo
  button, the agent's call window, the phone dock and the place being written.
  The speed is the live agent's speed.
- **Pausing**: a real key or click in an editable place pauses the run until
  Resume; scrolling and reading do not.
- **Registry for the gallery**: `liveSceneCards()` in `live-edit/registry.ts`
  lists the scenes (title and description keys, agent count, mode, file type)
  without loading an editor.
- **Agent team** (`?demo-live=agent-team`; `live-edit/scenes/showcase/`): five
  agents write five files at once on one project (offer text, price table,
  cover mail as a Mail draft that is never sent, a one-page HTML overview and a
  task list), about 90 s. A board at the left lists each agent with its state,
  its file and an Open button, lets you pause one agent while the others carry
  on, and ends with a summary card. A composite adapter of kind `team` plays
  each file with its own editor adapter; only the offer text is required, the
  other parts are skipped when their editor is unavailable.
- **Markdown** (`markdown-single`, `markdown-parallel`, `markdown-review`;
  scenes in `live-edit/scenes/markdown/`): each agent is another collaborator
  of the note's sync room, so the open editor merges its typing like a remote
  edit. Each scene creates its note in Drive ("Projektbrief – Kundenportal",
  "Quartalsbericht – Kundenportal", "Ankündigung – Kundenportal (Entwurf)") and
  restores its seed on the next run, so a second run never doubles the text.
  - `markdown-single`: Mara writes a project brief (headings, bullets, a table
    typed cell by cell, a checklist she ticks off); the editor's word count
    follows.
  - `markdown-parallel` (`?demo-live-agents=2|3`): the note starts with an
    outline; Mara writes the summary, Jonas builds the risk table and Lena the
    checklist at the same time, three coloured cursors in one document.
  - `markdown-review`: Jonas selects phrases of a rough draft, strikes them
    through and types the replacement beside them, then takes the suggestions
    over, while Mara adds a section below. The editor has no suggestion mode,
    so a suggestion is struck text with the new text next to it.
- **Spreadsheet** (`sheet-revenue`, `sheet-team`; scenes in
  `live-edit/scenes/sheet/`, adapter `live-edit/adapters/sheet.ts`): agents
  write into the native spreadsheet as collaborators of its sync room, and each
  written cell flashes in the agent's colour. `sheet-revenue`: Mara builds a
  revenue table with formulas, a total row, number formats and a header style.
  `sheet-team` (`?demo-live-agents=2|3`): Mara and Elias fill two blocks at the
  same time; with 3 agents Noor adds a result block and a chart.
- **Canvas** (`canvas-architecture`; scene in `live-edit/scenes/canvas/`, adapter
  `live-edit/adapters/canvas.ts`): Mara draws a system overview on the canvas,
  boxes appear one by one, labels are typed and arrows bound to the boxes
  connect them; with `?demo-live-agents=2` Jonas sticks review notes on the
  board at the same time. Narrow screens (under 720 px) and touch use a compact
  layout that fits a phone camera.
- **Presentation** (`slides-deck`; scene in `live-edit/scenes/slides/`, adapter
  `live-edit/adapters/slides.ts`): Mara builds a short deck in the presentation
  editor through the real presentation engine: title slide, agenda, a chart
  slide where the columns appear and a callout is typed, a closing slide. The
  stage follows her from slide to slide.
- **Code and HTML** (`code-single`, `code-parallel`, `html-dashboard`; scenes in
  `live-edit/scenes/code/` and `scenes/html/`, adapter
  `live-edit/adapters/text-file.ts`): Mara streams a small module with its checks
  into the Code block, runs it (a scripted result panel, no real execution),
  fixes the failing line and runs it again; with `code-parallel` Jonas writes the
  documentation in a note beside it (two panes); in `html-dashboard` Elias writes
  a self-contained dashboard while the block's Render preview fills in. The
  block's demo hook (`CodeContent`, `DEMO_MODE` only) is inert in production.
- **Records** (`form-feedback`, `database-customers`, `email-reply`,
  `channel-update`; scenes and adapters in `live-edit/scenes/records/`): Mara
  builds a feedback form in the form builder (questions are columns, the layout
  goes through the form's shared room); Mara and Jonas fill and clean up a
  customer table cell by cell at once (every write is the grid's own
  `applyOps`); Elias drafts a reply in Mail's new-email composer (never sent);
  Noor types a weekly update into a channel's message box (never posted). The
  scene's file is made by the scene (the form, its table and the private channel
  are the scene's own, with fixed ids), so a replay starts clean. The generic
  `'email'` adapter (`scenes/records/adapters/email-compose.ts`) is the one the
  lead-hunt adapter wraps.
- **Find me leads** (`lead-hunt`, `lead-hunt-lite`; code in `lead-hunt/`,
  adapter in `live-edit/adapters/lead-hunt.ts`): up to six agents (`n` of
  `?demo-live-agents=n`, at least 3) work across three real surfaces at once.
  A real agent session shows the visitor's prompt and the agents' notes; Mail's
  Drafts tab fills with outreach drafts typed live by two writers; at the end a
  "Leads" database appears and its rows fill in, and the session closes with a
  message that links to it. Desktop shows the session and the second surface
  side by side, a phone one pane at a time. The lite scene has three agents and
  three leads (about 50 s, the full one 70-90 s).
  - **Composite adapter.** A scene has one `kind` and one file, so the scenes
    use `kind: 'email'` and `createLeadHuntAdapter(base?)` dispatches by
    `file.id`: its own file goes to the lead-hunt path (ops `lead-show`,
    `lead-note`, `lead-found`, `lead-score`, `lead-draft-open`,
    `lead-draft-done`, `lead-db-create`, `lead-db-row`, `lead-close`, and the
    standard typed `subject:<n>` / `body:<n>` ops); every other file goes to
    the wrapped generic email adapter. `adapters/index.ts` registers `'email'`
    exactly once, wrapped by it; `lead-hunt/adapter-registration.test.ts`
    fails on a second `registerLiveAdapter('email'`, which would replace the
    first silently. No `'database'` adapter is needed: the Leads database is
    written through `applyOps` by `lead-hunt/database-writer.ts`.
  - **Profiles.** The prompt is the same in every world; the leads, the
    outreach text and the closing line follow the kit the page booted with
    (`bootKitId()`): `fintaro` and `kira` have their own, anything else
    (Original Macro, any other kit) gets the `default` world. Chosen at
    `prepare` from the interface language; switching language mid-run is not
    supported, the next run uses it. All companies are invented, addresses are
    role mailboxes on reserved `.example` domains, nobody is a named person.
  - **State.** Drafts stay the viewer's own mailbox drafts and are never sent;
    the database is not in Drive before it appears (about 61 s); every id is
    deterministic (`lead-hunt/ids.ts`), so a replay, a stop and start or a
    reload leaves exactly six drafts, six threads, one database with six rows
    and one prompt in the session. The next `prepare` or `reset` removes them.
  - **Entry points.** The link `?demo-live=lead-hunt[&demo-live-agents=n]`, the
    "Live editing" section of the demo controls, and the "Agents find leads"
    card of the demo overview (a `page` card that opens the link in a new tab;
    the page starts the scene itself, so the world follows that tab's kit).
- `__MACRO_DEMO__.liveEdit`: `start(id, { agents?, speed? })`, `stop()`,
  `reset()`, `state()`; present once the feature has loaded.

## Simulation (`simulation/`)

An opt-in part (`demo-simulation`, alias `simulation`) that shows agents at
work while the presenter clicks around: the seeded agent teammate Nova
(`seed/agent-teammates.ts`) plays a short round, one step every 8–20 s, all
through the domains' own write paths, so the original screens update the way
the backend would push them:

- Nova types in her DM with the viewer, then writes (`postMessage`: message,
  push, notification);
- she takes over the task „IT-Ausstattung Büro München bestellen“, sets it in
  progress and later done (`setValue` on status and assignees: activity,
  list refresh);
- she hands two requests to seeded agents (sales: Donautal Logistik; support:
  the new tickets) as `AGENT` sessions (`createSession`, `startPrompt`); their
  tool steps stream live, and an `agent_session_settled` notification lands
  in the inbox's agent row when each turn ends;
- she adds a section to „Onboarding-Checkliste“ through the document's sync
  room (`simulation/document.ts`, a Loro fork under her peer), with her
  presence in the header while she edits: she joins the viewer and the
  colleagues the room shows (`presenceFor` in
  `handlers/documents-editors/presence.ts`) and leaves again, also when the
  simulation stops or starts over mid-edit.

`install.ts` starts it once the store is loaded when `bootShows('demo-simulation')`,
and not in frames. `simulation/clock.ts` paces it (`SimClock`: gaps between
steps, beats inside one; pause, speeds 0.5×–4×, `step()`); `?demo-fast` makes
gaps wait for `step()` and beats end at once. `simulation/provider.ts` answers
only the simulation's sessions (priority 1000) with the scripted beats, paced
on the same clock, so a pause also holds a running turn between beats.
Progress lives in the world (`kv['sim:progress']`, `{ run, cursor, records }`):
a reload resumes at the next step, a demo reset starts over. **Start over**
takes every recorded change back through the same paths (messages deleted,
task status and assignees restored, sessions deleted, notifications done,
document blocks removed) and plays again under new ids (`run`). Texts are in
both worlds' languages (`simulation/script.ts`); the panel strings are
`demo.sim*`.

With `?demo-tools` the demo controls get a **Simulation** section
(`simulation/section.tsx`, order 350): what plays next, Pause/Resume, „next
step now“, speed and „Start over“. Without the tools there are no controls;
the round plays at the stored speed. Tests: `simulation/clock.test.ts` (the
scheduler) and `simulation/engine.test.ts` (a whole round on a seeded world,
reset, pause).

## Live call transcripts (`handlers/channels-calls-notifications/live-transcript.ts`)

A running call's record (`GET /call/record/:id`) carries a scripted dialogue
that grows line by line: one line every 5 to 7 seconds after the dialogue
began, ids `<callId>:live:<n>`, times relative to the call so the original
transcript shows timestamps. Calls started in the demo use a generic dialogue
(DE/EN by the world's language) with the colleagues in the room and the
caller speaking in turn, not the viewer unless only one voice is left; a call
row's `liveScript` replaces it (the seeded "Pairing Kartenansicht" in
#entwicklung). A call seeded as running starts its dialogue on the first
read (`liveScriptFrom`), with six lines already spoken. Ending a call keeps
exactly the lines spoken so far, or a short wrap-up when there were none.
No app code changed: the original call record view (Sidebar > Calls > the
live call, tabs Summary/Transcript) shows the lines, and the app refetches
the record every 15 s only while it is joined to the call or the channel
is open in another split (`useLiveCallRecordQuery`); otherwise the record
view shows what was spoken when it loaded and refreshes only when opened again
after its 60 s stale time (no refetch on window focus). The live call screen itself has no
captions, as in Macro. Demo calls do not record (`recording: false`), so the
record shows no player; the transcript does not depend on it. Known edge
case: the seeded running call keeps the `startedAt` of its seed, while its
dialogue begins on the first read, and the app places lines relative to
`startedAt`. In a saved world opened hours or days after seeding the line
timestamps are offset by that gap (e.g. 26:14:03 instead of about 8 minutes
in); a fresh world or `?demo-reset` is unaffected.

## Agent approvals (`handlers/channels-calls-notifications/agent-approvals.ts`)

An agent's yes/no question before a risky action is an `agent_requested`
activity in a channel plus a row in `comms_agent_approvals`. The app's own card
(`features/agent-requests`) reads `GET /agent-requests/approvals/:id` and
answers with `POST …/approve` or `…/decline`; the SyncLogin pages answer the
same row through `answerApproval`, so either side shows the other's decision.
A row's `followUp` makes an answer visible: the agent writes in the channel,
and the open point of a mail draft gets its answer (or, when
declined or taken back, the sentence in `followUp.draft.declined`, which
promises nothing and can be sent), also in the
composer's own copy on the device (`handlers/email/device-draft.ts`). While
SyncLogin's emergency stop is on (`synclogin/emergency.ts`), an open approval
waits. Only the Kira
world seeds one (`seed/kira-day/approval.ts`); the card's picture comes from
`assets/documents-editors/source/freigabe.cjs`. Test:
`bunx vitest run --project demo src/demo/handlers/channels-calls-notifications/agent-approvals.test.ts`.

## Calling the agent (`agent/call/`, `handlers/channels-calls-notifications/call-agents.ts`)

The brand's agent persona (`agent/persona/persona.ts`) has an agent account
(`<persona>@call-agents.demo.invalid`, named "Kira · KI" / "Fintaro · AI" and
so on, `isAgent`, an initials avatar) and a direct message with the viewer. A
load hook (`bootAgentPersona`) makes one persona that account on every world
load:

- **With `?demo-tools` and the live agent offered** (part `demo-agent`): the
  kit's persona, Macro under Original Macro, and its DM greets with an
  invitation to call.
- **In a branded demo without the tools** (a Kira or Fintaro kit, by
  `?demo-brand` or picked in the studio): the kit's house AI as its own
  person. It is a team member (Members, @-mentions, task assignees) and its DM
  greets the viewer with what it is and how to reach it, and invites a call. It shows as "<name> · KI" (`setDemoAccountLabel` in
  `handlers/channels-calls-notifications/model.ts`) in DMs, mentions and the
  people list. Where the page names Macro as the one asking (Ask Macro,
  Macro fragen, @Macro) the brand text swap uses its name
  (`studio/engine/text-swap.ts`). `handlers/.../house-ai.ts` answers a message in its DM, or one
  that mentions it elsewhere (in that message's thread), a moment later and
  typed like a colleague; `agent/persona/answer.ts` words the reply with the
  live agent's matcher (who it is, what it can do, examples, or that it cannot
  show this here). With the live agent mounted, a request it can show is
  handed over (`agent/persona/hand-over.ts`, registered by
  `agent/ui/agent-layer.tsx`) and the agent plays it. Colleagues never answer
  in its DM (`live.ts`).
- **Original Macro without the tools** (the plain URL): no account, nothing new.

The hook removes the account, its team membership, its conversation and the
calls held there or with it (with their messages, activity, notification,
mute, section, history and favourite rows) when none of these applies or
another persona takes over. The world is stored per locale (and per world
pack) for both modes, so the plain URL never lists it or an orphaned call. The kit is read at boot
(`?demo-brand` first, then the stored studio kit): a kit switched in the
Branding Studio swaps the persona on the next load. The account and the
conversation are reused across calls and replays; `?demo-reset` creates them
again. The house AI's call is answered by it with or without the tools (see
the house AI's calls below).

- **The original call UI.** The conversation's own Call button starts the call
  (`GET /call/:channelId`). Deliberate difference from macro main: main hides
  calling in agent DMs (`ChannelDetail.tsx`, `!channel()?.agentDm`); the demo's
  channels answer `agentDm: null`, so the button shows, and the house AI's DM
  shows it with or without the tools. The RTC
  ticket gives the agent `program` (`demo-live-agent`) and no camera: the fake
  room (`livekit/fake-livekit.ts`) joins it with the `macro.program` attribute,
  so the original tile and participants list show the Agent badge and no join
  sound plays, and leaves it out of the random speaking turns.
- **Speaking.** The room hands the agent to `livekit/program-bus.ts`;
  `agent/call/agent-call.ts` (mounted beside `connectLiveAgent` in
  `agent/ui/agent-layer.tsx`) answers: it stops any run, says its greeting
  (`demo.agentCallGreeting`, naming the kit's product), plays the chapter `home-und-aufgabe` (desktop and
  phone, no reload) and closes with `demo.agentCallGoodbye`. Every narration
  line (`stage.say`) goes through `speech-queue.ts`: appended to the call's
  transcript, the call record refetched, the speaking ring on, and read aloud in
  the interface language (German or English; another interface language in its
  own voice if spoken, else English) by `voice/narration.ts`, which uses only
  voices on the device (`localService`). Without such a voice (headless browsers)
  the line holds for its reading time instead; when the tour runs ahead, older
  waiting lines are skipped aloud but stay in the transcript. The first tap on
  the page unlocks speech for browsers that speak only after a gesture.
- **The mini player.** The chapter navigates away from the call, so the
  original mini player (desktop) or call island (phone) takes over, as for any
  call the viewer leaves the view of.
- **Voice switch.** The original per-person volume control ("muted for you")
  is the switch: at 0 nothing is read aloud (a line being read stops), the ring
  and the transcript go on.
- **Transcript.** An agent call never plays the generic live dialogue
  (`liveTranscriptOf`); its record holds exactly the agent's lines, live and
  after the call, and a call that ended before the agent said anything keeps
  no transcript instead of the wrap-up.
- **Hanging up** with the original Leave button ends the call (the viewer
  started it) and stops the agent and its speech. A real click during the call
  (volume, mini player) pauses the agent like any takeover; resume it from the
  agent's call window. Its Mute silences the call's speech as well
  (`ui/explain-voice.ts`). No microphone is needed: the viewer's own speech is
  not transcribed.
- **The house AI without the tools** (`agent/call/house-ai-call.ts`, mounted
  by `ui/shell.tsx` while a house AI boots and the live agent is not offered).
  Its DM's Call button calls it; it greets the caller by name
  (`demo.houseAiCallGreeting`) and stays on the call. Its voice and transcript
  use the same session as the live agent's tour (`call-session.ts`). The
  viewer types, in the call's chat or in the DM: `handlers/.../house-ai.ts`
  answers, and during a call with the AI the question and the answer go into
  the transcript and the answer is read aloud (`agent/persona/call-reply.ts`).
  No microphone is used. With the live agent mounted, `agent-call.ts` answers
  the calls and a request it can show is handed over to it in the call.
- **Entry points.** The call agent is reached like a person from each place
  that reaches one: the DM's Call button and the composer's call action (the
  original ones, which the house AI's DM shows with or without the tools), the
  user card (hover card and sheet: "Call" / "Anrufen", demo only, with no Copy
  email) and Cmd+K ("<name> anrufen", listed while a call agent is callable).
  The card and Cmd+K open its DM and start the call as the DM's button does
  (`agent/call/call-person.ts`: `joinChannelCall` with `join_call=start`).
  `join_call=true` only joins a call already ringing, so it starts none. The
  callable account is set on each world load by the call agent's hook
  (`setDemoCallableUsers`, `settings/access.ts`). Mentions, people search and
  Members reach it through its team membership. Email is out of scope: its
  address ends in `.invalid`.
- Tests: `agent/call/speech-queue.test.ts`, `agent/call/agent-call.test.ts`,
  `agent/call/call-person.test.ts`,
  `agent/call/house-ai-call.test.ts`,
  `handlers/channels-calls-notifications/call-agents.test.ts` (with the house
  AI as a member, its answers and the hand-over),
  `agent/persona/house-ai.test.ts`, `handlers/channels-calls-notifications/call-agents-boot.test.ts`
  (which call agent a page can call), `src/lib/core/component/userCardActions.test.ts` (the card's
  Call action, demo build and plain) and `src/features/command/Launcher.test.ts` (Cmd+K's call entry).
  The Launcher test keeps its `ENABLE_BEARER_TOKEN_AUTH` mock: the entry's import chain reads that flag.
  No browser check covers the flow yet.

## Phone numbers and calls (`handlers/channels-calls-notifications/dialpad.ts`, `telephony/`)

Macro has no phone service and no SMS of its own; a real number reaches it
through the Dialpad integration (phone calls) and WhatsApp (Messenger). The
demo shows both offline and simulates nothing Macro does not have, except the
tools-only phone participants below. Every number is a fictional 555 number.

- **Dialpad** (`dialpad.ts`): Settings → Integrations' own Dialpad row
  (`enable-dialpad`, on by the demo's flag name rule). `GET/POST/DELETE
  /cognition/integrations/dialpad/connection` and `POST …/complete` hold the
  line in kv `comms:dialpad`. Connect answers with
  `#/demo-sign-in?connect=dialpad&enrollment=<id>`, which the original
  connect flow opens in the tab it reserved: a consent page marked as a demo
  (`telephony/dialpad-consent.tsx`, mounted by `booking/connections/sign-in-view.tsx`)
  where the visitor picks the demo line `+43 1 555 0142` or types a number
  with its country code (a leading `+`; national numbers are refused).
  Its answer goes to localStorage (Storage keys), and the app's 4 s
  `complete` poll connects the line and imports the calls the chosen
  backfill reaches (week, month, quarter); when it imported any, the Soup
  lists read again (`invalidateAllSoup`), so a cached Calls list shows them
  at once. Disconnecting keeps the calls.
- **Imported calls** (`seed/channels-calls-notifications/dialpad.ts`, seed
  version 8): the line is seeded as connected three days ago with three
  calls since; two older ones come with a backfill. Each is a private call
  ("Anruf mit …"/"Call with …") with the viewer as participant, the caller as
  a guest with a phone number, a DE/EN transcript and Dialpad's recap with
  action items as the summary; the record's `source.provider` is `dialpad`,
  so the call detail shows the Dialpad badge (*Phone* under a Kira kit). A CRM contact lists a number it
  called from as a `call` number (`crm/phones.ts`, `GET/PUT
  /crm/contacts/:id/phones`, saved lists in kv `crm:contact-phones`). A
  record's Calls list shows them, as it shows every call: the demo does not
  evaluate Soup's CRM association filter (Known gaps).
- **WhatsApp call lines**: an external message of kind `call` is served as
  the original system call line (`rich.action: 'call'`, answered or missed,
  voice or video); the seed has one in a group and a missed one from a
  customer.
- **Telephony section of the demo controls** (`telephony/panel.tsx`,
  `?demo-tools` only): **New phone call (Dialpad)** imports a call that just
  ended on the connected line and opens it. While a Macro call is open,
  **Simulate a phone dial-in** and **Call number** (international numbers
  only, with a `+`) add a phone participant to
  the call's fake LiveKit room (`telephony/phone.ts`): a SIP participant
  without a camera named by its masked number (`Phone +43 664 ••• ••18`),
  so the original tiles and participant list show it, and a guest with that
  number on the call record; **Hang up** removes it. Macro has no PSTN
  dial-in or dial-out; this is a demo simulation only.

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
- The team's collective link „Gespräch mit Lena und Jonas“ (slug
  `lena-und-jonas`): 60 minutes in a Macro Call, starts every 30 minutes,
  15 minutes' buffer either side, 24 hours' notice, 60 days ahead, at most 5
  a day, required question „Firma / Thema“, confirmed at once. Its schedule
  „Gesprächszeiten Wien“ is open every day 10:30–22:00 (so starts run until
  21:00) and keeps no public holidays, but closes from 24 December to
  6 January. That yearly closure and the holiday choice are schedule rules
  in kv `scheduling:schedule-rules` (`schedule-rules.ts`): they show in the
  host's settings as days off, slots check the closure again, and a load
  hook writes the days anew after the world's time shift.
- Hosts' busy times (`calendar/team-busy.ts`): for teammates, the meetings
  on calendars the viewer can see that they organize or attend, their
  out-of-office time and the bookings they host. Booking links, team
  availability (`POST /dss/calendar-events/team/availability`) and the team
  calendar (`GET /dss/calendar-events/team`, busy blocks only, no details)
  read it, so a collective link offers only times every host has free.
  Per-host working hours are not applied, as on the server.
- A booking the viewer hosts sets off what the service does
  (`booking-effects.ts`, each step on its own so none fails the booking):
  the confirmation (or, for a link that needs approval, the request) as a
  new thread from `buchungen@macro.com` in the viewer's primary inbox; the
  guest's CRM contact, found by address or added to the company whose domain
  the address has (an unknown domain gets none); and a follow-up task
  „Nachfassen: …“ for the day after, assigned to the viewer and linked to
  the contact and company, so it shows on the contact.
- Guests (`booking/guest-defaults.ts`): a guest link opens in Vienna time,
  even in a browser set to UTC, and its month grid starts on Monday in both
  pickers; a simulator frame with `?demo-tz` keeps its zone. Times are
  24-hour (16:00, not 4:00 PM) in either language: the slot buttons, the
  chosen time, rescheduling and the receipt, and the next picker's 12/24 h
  switch starts on 24 h. Choosing another zone keeps each slot's instant.
- With `?demo-tools` (`enable-booking-quick-wins`) the guest pages and the host
  workspace carry the booking UX pass; the plain URL keeps macro main's
  pages. The next picker names the guest's zone with its offset
  (`Europe/Vienna (GMT+1)`, `core/booking-display.ts`) beside a **Change time
  zone** button, pads 24-hour times (09:00), headlines the day as
  „Mittwoch, 9. Dezember", shows the chosen time as a range with its zone,
  keeps the times list scrollable beside the month, marks optional questions
  instead of required ones, collapses a long description on narrow widths,
  tells screen readers how many times a day has, and tells weekdays apart
  (Mo Di Mi Do Fr Sa So, or the narrow names when they are distinct). A
  loading or unavailable guest page is a card at its loaded size with Try
  again, and a link to an event the host closed or that does not exist is a
  card with **Show all events** instead of bare text
  (`components/guest-page-state.tsx`); the receipt adds the end time, the
  duration and the zone's offset, shows a meeting address as an **Open the
  meeting link** link and brings the reschedule form into view when it opens.
  On phones the intro card no longer carries the zone field (the calendar
  starts about 320 px higher; **Change time zone** opens the field beside the
  times), controls and times are 44 px high on touch, and a times list that
  scrolls fades out at its foot while more times wait below.
- **Termine und Buchung** (`features/scheduling/views/booking-overview-view.tsx`,
  first tab *Übersicht* / *Overview* of the Terminplanung workspace, only
  with `?demo-tools`; open it from the workspace's sidebar): four counters
  (upcoming bookings, today, awaiting confirmation, active links), the
  connected calendars with their status (`bookingAccounts`), the host's time
  zone beside the zone guests see (`defaultGuestTimeZone`), and a **Noch
  offen** box (requests to confirm, bookings the calendar did not take,
  calendars to reconnect or connect, switched-off links) with shortcuts to
  the Bookings and Links tabs; calendars to reconnect or connect open
  Settings › Calendar (`openCalendarSettings` of the scheduling context,
  optional, wired in `scheduling.tsx`). It reads the owner's own queries, so
  everything is the demo world's data; bookings count over the workspace's
  date range (30 days either side of today). The pure derivation is
  `core/booking-overview.ts`.
- Meeting links of seeded, booked and synced events are the demo's own
  invalid host (`seed/calendar-contacts-crm/meeting-link.ts`,
  `<demo origin>/video-meeting/abc-defg-hij`), so they are plainly fictional
  and a click never leaves the page.
- The Scheduling surface (host and guest pages) and Settings › Calendar are
  translated (namespaces `scheduling`, `schedulingGuest`,
  `calendarSettings`); `?demo-locale=de` shows them in German.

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
  (individual, team round robin, team together for a collective link,
  customer portal with a company's brand kit), event type, language, light/dark, brand kit and guest time zone.
  Frames have their own store; `booking/bridge.ts` mirrors writes between
  them and the page over a `BroadcastChannel`, so a booking made in a frame
  shows in the host panel and the calendar at once.
- **Simulator frames**: they load one after the other, each once the one
  before has posted that it is loaded (`booking/frame-ready.ts`); three
  copies of the app at once ask for more files than a browser gives one
  page. A loaded frame keeps its address: another variant or event type
  reaches it as a message, which it follows through the app's router
  (`booking/frame-path.ts`). The color scheme and the guest time zone arrive
  the same way: a new scheme switches the theme in place
  (`booking/frame-env.ts` answers the color-scheme query anew), a new zone
  opens the booking page again in the frame; only Reload frames loads them. A frame never adds a history entry
  (`booking/frame-env.ts`): frames share the page's history, and the app's
  router goes back by a count of entries that is only right for one
  document.

## HTML artifacts (`handlers/documents-editors/generate/artifacts/`)

- Agents → Artifacts (phone: Settings → Artifacts) is the original page; it
  lists every HTML document (`fileType` html/htm, no mail attachments). The
  Drive seeds seven (`seed/storage-drive-projects/catalog.ts`, keys
  `artefakt-*`, in their department folders): sales pipeline, support KPIs,
  project portfolio status, 12-month cash flow plan, an ROI calculator, a bar
  chart dashboard (`regions.ts`: revenue per month and open deals per region as
  stacked bars with a metric switch, a region filter and a table; the open
  deals are the pipeline page's deals, counted per region) and a working team
  poll (`poll.ts`: options as buttons with live bars and percentages, one vote
  per visit kept only in the frame, a reset, a bar chart of the result).
  A row opens in the original Code block, which renders HTML in its sandboxed
  `srcdoc` frame (Code/Render toggle for the source).
- Each page is generated per locale (`registerAssetGenerator`) and is
  self-contained: inline CSS, plain ES5 script and inline SVG charts, no
  external URL, font, image or request, so it renders offline under the demo
  CSP. The frame gets no app theme, so pages follow `prefers-color-scheme`.
  Numbers and dates use `Intl` with `de-DE`/`en-US`; dates are relative to
  today. Data matches the world (CRM companies, people, projects, the Drive's
  pipeline export and ticket statistics). Charts have hover tooltips and
  tables; filters, sliders and inputs work in the frame. `artifactPage` takes
  an optional `css` for parts only one page has (the poll's option buttons).
- `enable-html-code-mode` stays off (Feature flags), as in production; if a
  build turns it on, `GET /agent-harness/documents/:id/build` answers
  `{ status: 'plain' }`, so the preview still shows the stored page.
- `generate/artifacts/artifacts.test.ts` checks that every page is
  self-contained, runs its script in a DOM in DE and EN (tiles, charts,
  filters, inputs; the metric switch and region filter of the bar chart page;
  a vote raising its bar, locking the options and the reset restoring the poll), and that the Artifacts query lists exactly these
  documents with their bytes and a plain build.
- **Dashboards**: **Add as dashboard** / **Remove from dashboard** sits on
  every Artifacts row (an icon; hover on desktop, always on touch, plus a
  marker on rows that are dashboards) and in the header of the page opened in
  Drive (`DashboardHeaderButton` in `drive-view/views/CodeDetail.tsx`, beside
  Render/Code) and of the Code block (`features/home-widgets/views/add-as-dashboard-button`).
  A dashboard is a Home widget for the HTML document, the surface the app
  already has for items a person shows on Home (server-kept, ordered, one per
  person, at most 6); agent dashboards (`features/agent-dashboards`) are
  agent-composed dynamic-UI views, not HTML. The tile (desktop Home under the
  composer, touch Home's Widgets section) is the stored page in a frame with
  `sandbox="allow-scripts"` (no same-origin) under the Code block's strict
  Content-Security-Policy (no network, forms or base), so it loads nothing
  and sends nothing; the frame's `color-scheme` follows the app's light or dark
  scheme, but `prefers-color-scheme` inside it still follows the browser. A tile's menu moves it up or down, makes it taller or shorter in
  four steps (240 to 640 px, kept as the widget's `height`), and removes it;
  touch tiles show a fixed 240 px preview that opens the page on a tap.
  `handlers/home-widgets/` answers `/dss/home-widgets` (list, add, settings,
  order, remove) from kv `home-widgets:<userId>`, so the choice survives a
  reload; Home takes six, then answers 409 (`handlers/home-widgets/home-widgets.test.ts`).
  The title menu's plain **Add to Home** is hidden for HTML pages: this is
  their action. Published `artifact` documents are still left out of Home.
  Not demo-only, on purpose: the dashboard is a reusable Home feature, shown
  wherever Home widgets are (`enable-artifacts` flag, web app), and it uses
  only what the app's own Home widget contract has (`document` item type,
  `settings.height`, both in the generated `HomeWidgetSettings` schema), so a
  real backend takes it without a change. Without that flag nothing shows.
- **Sharing**: every Artifacts row has a **Share** icon button (hover or
  focus on desktop, always on touch; the row's accessible name names the
  page) that opens the app's own Share dialog (`useShareModal`) for that
  document. The same dialog opens from the page's header (Drive detail and
  Code block) for an HTML document. Invite with a role, Copy link and the
  permission list are the app's (`ShareModal`, `getPermissions`). Demo builds
  add two things (`features/artifacts/views/artifact-share.tsx`, DEMO_MODE
  only; other builds keep the dialog untouched): **Copy link** copies a link
  that works where the demo runs (the app's own link is a path that neither a
  page opened from disk nor a static host answers): the page's own address
  plus `#/code/<id>`, the document in the app. And a **Public page** card
  (owners and editors; `ShareModal`'s `publicPage` slot) with a read-only
  link `<page>#/shared/<id>`, Copy link and Open page.
- **Sidebar tabs** (`sidebar-tabs/`, DEMO_MODE only): **Add to sidebar** sits
  on every Artifacts row (an icon; hover on desktop, always on touch), in the
  header of the page opened in Drive and in the Code block's header and title
  menu. It opens the icon selector (`ui/tab-dialog.tsx`: a name field prefilled
  with the page's name, a searchable grid of Macro's interface icons from
  `@icon/system/regular`, loaded lazily, arrow keys move through the grid, a
  live preview of the tab as the rail and the sidebar draw it, Add / Cancel;
  the same dialog edits a tab and offers Remove). The page then is a tab of its
  own: `nav.ts` makes a `SidebarNextNavItem` with id `artifact-tab:<documentId>`
  that `use-nav-item-gates.ts` hands to the nav as `gates.custom`, so the rail,
  More, the view switcher, Customize sidebar (reorder, hide, Edit, Remove) and
  the single sidebar (after the pinned apps) list it, and the phone dock and
  More sheet add it after the app's views (`mobile-dock-views.ts`). Pressing it
  opens the document's Code block (`sidebarContent`), so the active state and
  the split menu work as for any entry; the tab's own menu has **Edit tab** and
  **Remove from sidebar**. Tabs are saved per user in the browser (`store.ts`,
  `macro:sidebar:artifact-tabs:<user>`); other builds never read them, so the
  sidebar is unchanged without tabs. The boot wipe (`lifecycle.ts`) clears
  every key that is not demo-prefixed, so a load with `?demo-locale=`, reset or
  start parameters starts without tabs; a plain reload keeps them. Hooks that
  read the tabs (`useSidebarTabs` needs the user context) are called only under
  `DEMO_MODE ? … : undefined`, so other builds never reach them. The icon
  search matches the set's English names plus a small German word list
  (`icon-aliases.ts`: "stern" finds `star`). Kit chromes with their own sidebar (the
  workspace shell, kits pinned from the single sidebar's pins) do not list the
  tabs; they list the rail's items where they draw the rail.
- **Public page** (`#/shared/<id>`, `features/artifacts/route.ts`): a demo-only
  top-level route mounted outside the app shell (`routes/app-router-view.tsx`),
  so no header, sidebar or dock: the stored HTML document alone, full screen,
  in the same sandboxed `srcdoc` frame (`sandbox="allow-scripts"`, no referrer),
  with a thin footer (View only, Made with Macro). Its colors follow
  `prefers-color-scheme`, not the app theme; the text follows the stored
  interface language. It is a hash route, so it works from `file://` and a
  static host alike. The link holds only the opaque document id: no name,
  address, locale or any person's data. An id that is not an HTML document
  (or is gone) shows "This page isn't available", and every other document
  type stays unreachable through this route. In this offline demo the "public"
  page reads the demo's own browser-local store, so the link opens the page
  where that store holds the document; it is not a hosted copy.

## Design samples and agent pages

- The Drive seeds one file per design tool, each with its own content made
  for the demo (fictional company, Inter text, no third-party artwork):
  `messebanner-hannover` (Photoshop: 1500×600 trade-fair banner, five layer
  groups with gradient fill, vector shapes and live text),
  `logo-bogen-2027` (Illustrator: logo, colour and app-icon artboards on
  three layers) and `kundenportal-app` (Figma: three 390×844 app screens).
  They open in the original Photoshop, Illustrator and Figma blocks.
- `scripts/design-samples.ts` writes them with Macro's own engines (the wasm
  of `lib/core/{psd,ai,fig}-engine`) to
  `assets/documents-editors/<key>.<locale>.{psd,ai,fig}`, each under 400 KB:
  `bun src/demo/scripts/design-samples.ts [--preview <dir>]` (from
  `apps/web`; `--preview` also writes PNGs). `design-samples.test.ts` opens
  each file in its engine in DE and EN and checks its layers, artboards and
  screens. `files/assets.ts` serves them with their content types, taken
  from the shipped file's source name (`shippedType`): a built page inlines
  small files such as the logo SVG as `data:` URLs, and an SVG served as
  `application/octet-stream` does not render.
- On a phone the Photoshop editor's layers and properties panel opens over
  the canvas from a button in its bar (`psd-panels-toggle`, `DEMO_MODE` in
  `features/block-psd/views/psd-editor.tsx`), so the design fits the screen.
- Excel files (`xlsx`, also `xlsm` and `csv` there) open from Drive's detail in
  Macro's uploaded-workbook preview (`UploadedWorkbookFile`, rendered by
  `drive-view/views/UnknownDetail.tsx` behind `DEMO_MODE`), as the legacy file
  block shows them, with its texts in German and English.
- `management-cockpit` is a document of type `artifact` (an agent-published
  page), opened in the artifact block with version history and scenes.
  `handlers/documents-editors/dss/artifacts.ts` answers
  `/dss/artifacts/:id`, `/versions`, `/versions/:n`, `/versions/:n/restore`
  and `/view_url`; `ARTIFACT_VERSIONS` lists its two versions (overview and
  pipeline, then support and cash flow as scenes), built from the HTML
  artifact pages below. The frame loads a blob URL per page; a restore
  publishes the old files as a new current version, kept in the store.
  `dss/artifacts.test.ts` covers every route in DE and EN.

## Web links (`seed/storage-drive-projects/web-links.ts`)

- The original app has no link file type, so the demo adds one: files of the
  type `url` (an internet shortcut, `[InternetShortcut]` and a `URL=` line,
  generated by `handlers/documents-editors/generate/web-links.ts`). The Sales
  DACH folder (`vertrieb`) holds two, a product site and the documentation
  (`link-produktseite`, `link-dokumentation`; targets in `WEB_LINK_TARGETS`,
  public pages only). They are ordinary Drive items: they count in the
  folder, list, search and the Drive's file facets like any file.
- Drive shows them with a globe icon (`EntityIcon`, `weblink`, behind
  `DEMO_MODE`) and the domain in the name. Opening one shows a card (title,
  address, **Open website**) in the unknown-file preview
  (`block-unknown/component/UnknownFilePreview.tsx`, demo builds only; the
  card is `web-link/web-link-preview.tsx`). The page is never fetched or
  embedded; **Open website** opens a new tab without opener or referrer
  through `openExternalSite` (`runtime/network.ts`), the demo's one deliberate
  exit: only http(s) pages outside the demo, only from a real click or key.
  Anything else a page or a file asks to open stays blocked and answers with
  the offline notice. A shortcut whose `URL=` is not an http(s) address
  (`javascript:`, `file:`, `data:`) shows the card without the button.
- Add a link: a catalog item with `fileType: WEB_LINK_FILE_TYPE` and an entry
  in `WEB_LINK_TARGETS`; `web-links.test.ts` checks both lists agree.

## Contracts (`handlers/contracts/`)

- The in-page contracts service: the workspace, packets, field placement,
  send, remind, offline signing, void, merge, document replacement, signing
  links and `/contracts/signing/…` for the signer, on the web module's own
  lifecycle (`features/contracts/core`). Every step seals the packet's event
  log with SHA-256 (`model.ts`); a load hook re-chains logs the time shift
  moved. Wire views mirror the service's: lists elide signature images, the
  signer and party views carry no tokens.
- A signing link is a 64-hex secret in table `contracts_tokens`; it works while
  its recipient holds that token and the packet is in flight. The link is the
  demo's own page, `#/sign#<secret>`, and opens in the same tab (app patches
  below): signing as a recipient and as the sender happens in one page.
- PDFs: seeded packets use `assets/contracts/<key>.<locale>.pdf` (order form,
  MSA, DPA in DE and EN, written by `source/build.py`; `manifest.json` holds
  page counts, hashes and the signature boxes the seed places fields on).
  Uploads and Drive picks are kept in the page's file store, bucket
  `contracts`.
- The seed (`seed/contracts.ts`) has four databases and eight packets for the
  DACH companies of the world, scripted through the real lifecycle: a draft,
  sent, partially signed (the sender's turn), signed, signed offline,
  declined, voided and expired.
- The simulated counterpart (`counterpart.ts`): a packet sent while the demo
  runs (marked in kv `contracts:counterpart`) is viewed, agreed to and signed
  by each outside signer 15 s after their link was issued (at once under
  `?demo-fast`), through the same lifecycle steps, with a typed signature and
  their CRM role in text fields. The sender's own signature (the
  countersignature) is never given for them. The signature lands on the next
  read of the packet, and a timer marks the Contracts queries stale when it is
  due (`refresh.ts`). Seeded packets are left in their states.
- `handlers/contracts/contracts.test.ts` drives every route, and
  `counterpart.test.ts` the counterpart's timing (`bunx vitest run
  --project demo src/demo/handlers/contracts`).

### Tailor the demo

`settings/` decides which parts of the app a demo shows. `parts.ts` lists
every switchable part (id, group, label and description through `t()`,
shown by default unless it is opt-in) and how it is hidden: nav ids, routes, create-menu
entries, Settings tabs, promotion cards, feature flags, WebMCP tools, live
agent chapters and commands, or a direct check in app code. Groups: start
page, navigation, AI, integrations and the demo layer (offered only with
`?demo-tools`). `presets.ts` holds `original`, `sales`, `communication`,
`minimal`, `dashboards` (the setup noise of `minimal` plus For you,
Passwords and Activity hidden; Agents, Drive and every area a dashboard block
counts stay) and `synclogin` (SyncLogin as its own product: every module and
the part `macro-settings`, the settings that are Macro's alone, hidden;
Account, SyncLogin, Integrations, Machines, the MCP server and API keys stay. Machines and the MCP server stay through `keepsSettingsTabs` on
`macro-settings`, although the hidden Agents module lists them. It needs
`?demo-tools`, which turns SyncLogin on:
`?demo-tools&demo-preset=synclogin#/settings/synclogin`). `choice.ts` parses, stores and links the choice; `state.ts` is the
running page's signal; app code reads it through one accessor per kind in
`access.ts` (`demoShows`, `demoNavShown`, `demoRouteShown`, …), always behind
`DEMO_MODE`.

- **Controls**: a preset picker (built-in presets and saved sets), the
  hidden count, reset to original, copy link, save/rename/delete a set, and
  the grouped switches with a search, on desktop and in the phone sheet.
  Changes apply live. A part read once per page (feature flags, the live
  agent) says so in its row; the page reloads once and the controls reopen
  on the tab the switch was on. The overview's
  [Modules](#demo-shell) section shows the same switches as cards with
  screenshots and a live preview.
- **Complete hiding**: a hidden part loses its entry points on desktop and
  phone (rail, More menu, dock, create menu with its commands and hotkeys,
  Settings tabs, its own buttons), its routes show the start page (router
  middleware, and a live switch leaves its route), its WebMCP tools and its
  live agent chapters and commands are not offered. Nothing is covered with
  CSS.
- **Parts set aside**: while a show has the stage (`agent/show/stage.ts`),
  `setPartsAside(ids)` in `access.ts` hides some parts on top of the visitor's
  choice (the model picker and Macro's videos) and returns the function that
  gives them back. It lasts for that show only: the stored choice, the
  switches and every link keep what the visitor set.
- **Opt-in parts**: a part with `shownByDefault: false` adds what the
  original lacks and starts off; the stored list then names it while it is
  on (`partShownIn`, `withPartShown`), and a link writes it as `demo-show`.
  There are two. `drive-types` (navigation group, „Dateitypen in der
  Navigation“): Datenbanken, Formulare, Canvas and Tabellen as entries after
  Drive, each opening Drive filtered to its type (`drive-types.ts`). The seed
  has at least three of each type in Drive (three databases plus the forms'
  own, three forms, three canvases, six spreadsheets). Share it with
  `?demo-show=drive-types`. `demo-simulation` (demo tools group,
  „Simulation“, reloads): agents at work in the background (see
  [Simulation](#simulation-simulation)); share it with
  `?demo-show=simulation`, which works without `?demo-tools`.
- **Links**: „Link kopieren“ writes `?demo-preset=…&demo-hide=…&demo-show=…&demo-clean`
  (no `?demo-tools`): the visitor sees the original app minus the hidden
  parts, without demo controls.
- **Address**: the running page's own address carries the same keys
  (`choiceParams`, through `url-state/`) while the parts differ from the
  default (none hidden, or the applied kit's own choice, `kitDefaultHidden`),
  so a reload or a copied address keeps them. Loading the same parts again
  keeps the stored choice and who made it (`computeBootChoice`), and
  `applySettingsBootParams` stores only a different one.
- **Link for the next visitor** („Link für die nächsten Besucher“,
  `settings/link-card.tsx`, built by `settings/link.ts`): the parts plus the
  brand (`?demo-brand`), how the demo starts (`?demo-start`), the language
  (`?demo-locale`), the colour mode (`?demo-theme`), the focus mode
  (`?demo-focus`, the presenter's own unless it is `classic`), the logo
  variant (`?demo-logo`, the presenter's own with a kit unless it is
  `workspace`), the page (`#/…`) and the
  live agent's tour or chapter with its speed (`?demo-tour`,
  `?demo-tour-speed`), and the interface (`?demo-ui`, **Interface**: Macro or
  a UI kit; a kit drops the page), the light and dark themes and monochrome
  icons (`lightTheme`, `darkTheme`, `mono`). The state keys come from
  `url-state/params.ts` (`linkState`, `serialize(…, 'link')`), the encoders the
  page's own address uses. Everything it carries starts on load, with no click: a
  link with any state key except `?demo-tools`, or any action, keeps the start
  dialog closed (`ui/state.ts`, `START_PARAMS`: `OWNED_KEYS` without
  `demo-tools`, `ONE_SHOT_KEYS`, `demo-gallery`, `demo-map`, `meeting-live`),
  and the agent starts once the demo has loaded. „Fertiger
  Link“ offers ready-made links (`DEMO_LINK_PRESETS`). “Fintaro · Rechnung prüfen”
  opens the seeded customer thread with an editable reply in a fresh profile.
  It never resets an existing world. Drive and Mail render the same invoice
  from `seed/email/invoice.ts` through `assets/email/documents.ts`.
  „Kira · Onboarding
  (hell)“ is Kira Secure Suite in its white light theme, German, in the real
  onboarding, which the agent walks through step by step (DE/EN captions,
  `agent/scripts/onboarding-steps.ts`) before it shows Home's setup card:
  `?demo-preset=original&demo-brand=kira&demo-start=onboarding&demo-locale=de&demo-theme=light&demo-tour=onboarding`
  (a ready-made link carries its own parts, `DemoLinkPreset.choice`, here
  the original ones, whatever the presenter has switched). „Kira · Onboarding (Fokus)“
  and „Kira · Onboarding (Aufbauen)“ are the same link with `&demo-focus=focus`
  and `&demo-focus=reveal`. „Kira · Gesamter Ablauf“ and „Fintaro · Gesamter
  Ablauf“ start signed in, German and light under their brand, and the
  brand's house AI plays the chapter `gesamter-ablauf`:
  `?demo-preset=original&demo-brand=kira&demo-start=signed-in&demo-locale=de&demo-theme=light&demo-tour=gesamter-ablauf`
  (Fintaro: `demo-brand=fintaro-workspace`). „Warmthunder“ opens the
  Warmthunder kit, German and light, without the tools:
  `?demo-preset=original&demo-locale=de&demo-theme=light&demo-ui=warmthunder`;
  with an applied Kira or Fintaro kit (`&demo-brand=kira`) the tab rail wears
  that brand and its house AI waits at the foot of the rail. „Dashboard-Builder
  · Mein Tag“ and „Live gebautes Dashboard“ carry the `dashboards` preset,
  German, light, signed in and the workspace theme off; the first opens the
  builder (`DemoLinkOptions.dashboardBuilder`, which writes
  `demo-dashboard-builder=1` and always opens on `/agents`), the second plays
  the scene (`DemoLinkOptions.live`, `demo-live=<scene>`):
  `?demo-preset=dashboards&demo-clean&demo-start=signed-in&demo-locale=de&demo-theme=light&workspace-shell=off&demo-dashboard-builder=1#/agents`.
- **Share current view** („Aktuelle Ansicht teilen“, the third button in the
  link card's header, `data-demo-share="view"`): copies the page's own address
  (`currentViewLink` in `settings/link.ts`), which `url-state/` keeps current
  with every state key and the view in the hash, without `?demo-tools`,
  one-shot actions and frame keys (`shareableUrl`, `url-state/params.ts`). A
  visitor shares exactly what they see; the other options of the card are for
  building a different link.
- **Branding Studio kits** may carry `demo: { preset?, hide?, show? }`
  (`studio/engine/types.ts`); an applied kit applies it unless the presenter
  switched parts by hand. „Zurücksetzen“ hands the choice back to the kits.

### Desktop tabs (`desktop-tabs/`)

Macro as the installed desktop program shows it: a tab strip in the title
area, one split layout per tab, Cmd/Ctrl-click and "Open in new tab" menu
items, and tabs restored after a reload. In the real app this is
`components/app/tab-layout` (flag `enable-desktop-tabs`, macOS desktop app
only); the demo's own flags turn the flag on (`flags.ts`), so what gates it
in a browser is the platform check.

- **Seam**: `components/app/tab-layout/desktop-tabs-support.ts` holds the
  three questions the app asks (`desktopTabsSupported`, `hasDesktopTitleBar`,
  `titleBarHasWindowControls`). Each asks `demoDesktopTabsActive()` first,
  behind `DEMO_MODE`; without the mode they answer what the macOS checks
  answered before, so Macro main and a plain demo URL are unchanged. The
  demo's bar starts at the page's left edge (a browser has no window
  controls); the strip, back/forward and split buttons are the app's own
  `DesktopTitleBar` and `DesktopTabStrip`, so nothing is redrawn.
- **Switch**: `?demo-desktop-tabs` / `?demo-desktop-tabs=off`
  (`request.ts`), read by the installer after the boot wipe on every load,
  stored as `macro-demo:desktop-tabs` when it differs, and kept in the
  address, which the URL sync keeps equal to the mode (`url-state/`). The mode is decided
  once per page (`active.ts`), so the controls switch it with one reload
  (`state.ts`): the Desktop tabs row in "Demo anpassen" (`control.tsx`), the
  Desktop tabs card in the overview (`gallery/overview-cards.ts`, command
  `desktop-tabs`) and the link builder's Desktop tabs choice
  (`settings/link.ts`, `link-card.tsx`). The toggles live in the demo tools;
  the link and the stored choice work without them. Switching off removes
  only `macro-demo:desktop-tabs`; the app's own tab persistence key
  (`macro:desktop:tabs:<user>`) is left as it is, so the open tabs are still
  in storage after the mode is off.
- **Inert** on touch devices (no Cmd/Ctrl-click, no title area; the switch is
  disabled and the card says so with a toast) and inside demo frames (a
  device frame or kit frame shows the app as the page around it decides).
- **Gallery shot**: the card's desktop shots are taken by
  `scripts/gallery-shots.ts`, which waits for the reload the click causes
  (`isReloadingCommand`). A phone run would only photograph the toast.
- Tests: `desktop-tabs/*.test.ts(x)` (request, state, activity, switch
  gesture, link) and `components/app/tab-layout/tests/desktop-tabs-support.test.ts`.

### Workspace theme (`workspace-theme/`)

The workspace shell (`features/workspace-shell`, `WORKSPACE_SHELL`) as a theme
of the demo, selectable the way Desktop tabs is. The shell itself, its
`?workspace-shell[=<name>|off]` parameter and its storage key
`macro-demo:workspace-shell` are unchanged (`features/workspace-shell/request.ts`);
`workspace-theme/` only adds the controls.

- **Switch**: the Workspace theme row in „Demo anpassen“ (`control.tsx`,
  `WorkspaceThemeRow`) and, while it is on, a Wordmark name field
  (`WorkspaceThemeNameRow`, at most 32 characters, the rules of
  `normalizeWorkspaceShellName`; applied when the field is left or Enter is
  pressed). The overview card (`gallery/overview-cards.ts`, command
  `workspace-theme`) and the link builder's Workspace theme choice
  (`settings/link.ts` option `workspaceShell`, `link-card.tsx`) use the same
  state. The shell is decided once per page, so a switch is stored at once
  (`writeWorkspaceShellChoice`) and applied by one reload (`state.ts`).
- **Parameter**: `?workspace-shell` is read on every load and stays in the
  address, and the address wins over the stored choice. A switch therefore
  writes the new choice into the address before its reload (`flushUrlState`,
  `url-state/notify.ts`), or removes the parameter where no sync runs
  (`dropWorkspaceShellParam`);
  switching off also leaves a `#/workspace/<page>` route, which exists only
  while the theme is on.
- **Back to Macro**: a reset (`?demo-reset` and the in-app reset) forgets the
  choice. So does asking for Original Macro: `?demo-brand=macro` (either link
  key wins over a `?workspace-shell` before it, and loses to one after it, as
  `demoLink` writes them), a pick of Original Macro in a brand picker or the
  Branding Studio (`leaveDemoWorkspaceThemeFor`; the Studio does not mark
  Original Macro active while the theme covers it; the start dialog applies the
  pick on start), and a look card, whose link names `workspace-shell=off` and
  which reloads even in the dock. Other brands keep the theme and recolour it.
- **Link**: `?workspace-shell` (on), `?workspace-shell=<name>` (on, named),
  `?workspace-shell=off`; it counts as a start choice (`START_PARAMS`), so a
  link that carries it opens without the start dialog. It combines with
  `?demo-brand=…` and `?demo-theme=…`.
- **Not inert** on touch devices (the shell has its own phone layout) and
  independent of Desktop tabs, which asks for a desktop title bar.
- **Gallery shot**: `scripts/gallery-shots.ts` waits for the reload the click
  causes on desktop and phone (`isReloadingCommand`).
- Tests: `workspace-theme/*.test.ts(x)` (state, control, link),
  `features/workspace-shell/request.test.ts`.

### Focus modes (`focus/`)

How the demo presents itself, in the onboarding tour and, if chosen, while
it is used. Picked with `?demo-focus=` or in „Demo anpassen“ (Fokusmodus,
`focus/control.tsx`, applies at once, no reload). The parameter stays in the
address, and the address follows the mode (`url-state/`; `classic` writes none). `classic` is the original
app and the default: the plain URL and a reset load none of the layer.

- **Layer, no app patch**: the mode is `data-demo-focus` on `<html>`, and
  `focus/focus.css` targets the app's existing markers (`regions.ts`): the
  rail or single sidebar (`data-ui`), a view's own sidebar
  (`data-view-shell-aside`, never the touch navigation sheet), headers
  (`data-split-header`, `data-view-shell-top-bar`, `data-view-shell-header`,
  touch `data-header-island`), the phone dock (`data-float-region="dock"`)
  and split panes (`data-split-pane`). Dialogs, sheets, menus, toasts, the
  demo controls and the live agent are portaled outside them; a region
  holding an open dialog, menu or listbox is never dimmed. Only opacity,
  transform and filter change; with reduced motion states switch at once
  and nothing scales.
- **Schritt für Schritt aufbauen** (`reveal`): rail, sidebar, headers, dock
  and every split after the first start hidden (opacity, no layout change)
  and fade in when the live agent targets something in them, a tap lands
  within 32 px, the keyboard tabs into them, on Escape and when the agent's
  run ends. Hidden parts take no taps (a tap reaches the page beneath)
  except while the agent works, whose targets must stay reachable. On
  touch the header islands and the dock appear instead of a sidebar.
  The parts shown are `data-demo-focus-revealed` on `<html>` (`reveal.ts`).
- **Fokus** (`focus`): depth of field. In focus is the agent's target,
  else the region last pressed, keyboard-focused or hovered for 180 ms, else
  the first split. Every split that does not hold it is blurred 3 px and
  dimmed as a whole (whatever it shows: a document, a chat, a list), and
  inside the focused split its other regions are, while its own header stays
  sharp (phones: 1.25 px and dimming only, blur is costly there). A visitor
  who presses while the agent works wins; hover and keyboard focus never
  take focus from the agent's target (`regionsToDim` in `regions.ts`).
- **Bühne** (`stage`): the same focus; the others step back (scale 0.97,
  dimmed, desaturated) and the region in focus gets the menu shadow.
- **Ruhig** (`quiet`): after 3.5 s without movement, key or tap, rail,
  sidebar, headers and dock fade out (still tappable); the next movement
  brings them back, and a part under the pointer or holding focus stays.
  Never while the agent works.
- **The agent's target** comes from `agent/runtime/attention.ts`, which the
  stage publishes (`show`, `hide`, `focus`); the layer never loads the
  agent and does not change its highlight. Only trusted events count as the
  visitor's.
- Not in Branding Studio or simulator frames. Tests:
  `bunx vitest run --project demo src/demo/focus src/demo/settings/link-focus.test.ts`.

## Smoke check and e2e suite

`scripts/smoke.ts` prints `{ baseUrl, viewport, locale, start, boot, routes[],
externalRequests, strayRequests, failedRequests, unhandled, consoleErrors,
pageErrors, finalUrl, screenshot }`; `boot` and each `routes[]` entry carry
the same fields for that step plus `settled` and `durationMs`. Every request
that would leave the page is aborted and listed; `strayRequests` are
same-origin requests outside the folder of the base URL (another site, on a
shared static host), `failedRequests` same-origin answers of 400 and above. The suite imports `loadPlaywright`, `openDemoContext`,
`demoUrl`, `waitForDemo`, `waitForQuiet`, `visitRoute` and `runSmoke`.
`bun src/demo/scripts/kit-check.ts <url> --kit=<variant> [--viewport=desktop|tablet|phone]
[--locale=de|en] [--theme=light|dark] [--brand=<kit>] [--plain] [--strict] [--budgets]`
checks a UI kit variant in a fresh context: painted and ready from the
frame's address, every launcher entry (`[data-kit-launch]`) until the frame
reports it in front, a kit view's paint (`[data-kit-view]`), on a window
desktop a window-op pass with a remount check and heap points with four and
eight windows, the heap after a forced GC, exactly one live frame without
Macro's navigation (sidebar, rail, phone dock), nothing leaving the page;
`--budgets` compares with `kitBudgets` in `variants/kit/contract.ts` (run it
on a static build).
`bun src/demo/scripts/gallery-shots.ts <url> [--out=public/demo-gallery]
[--locale=de|en] [--devices=desktop,phone] [--sections=kits,logo,start,features,dashboards,files,options,modules]
[--cards=<id>,…] [--format=webp|png]` takes the [demo gallery](#demo-gallery-gallery)'s
and the demo overview's screenshots against a served static build: each look
card's own link plus `demo-fast`, and for an overview card that opens
something in the app (`shotOf(card) === 'app'`) the plain demo with its tools
(`overviewShotUrl`, without `?demo-clean`, so the shell is mounted), where it
opens the controls with Alt+Shift+D (on the phone through the dock's More menu,
which has no shortcut) and presses the card's button; for a card that opens a
page in a new tab (a `page` action, except the hosted-only original
Warmthunder) that page itself (`pageShotUrl`: the card's path plus
`demo-locale`, `demo-start=signed-in` and `demo-fast`), waiting for a live
scene's whole run (`[data-demo-live-dock][data-status="finished"]`,
`live-edit/layer.tsx`); for a Modules route no card covers (`MODULE_SHOTS`)
the plain demo with `demo-clean` on that route (`routeShotUrl`); in a fresh context with the card's colour scheme (desktop
1440x900, phone 390x844 with touch, device scale factor 1), after the demo
and, for a kit, its live frame's ready (`iframe[data-kit-live-frame][data-ready]`),
with no request in flight (`trackTraffic` from `smoke.ts`), its fonts loaded
and every image in view complete;
scaled in the browser to 720 px (desktop) or 390 px (phone) wide and written
as `<card>.<device>.<locale>.webp` with a merged `manifest.json`.
`bun src/demo/scripts/record-show.ts --show=<chapter id> --out=<film>.mp4
[--url=<url>] [--voice=<sheet>.json] [--acts=<id>,…] [--resume]
[--from=<s>] [--to=<s>] [--tutorial]` films a show (`agent/show/`) from a served static
build (`demo-film` in the page's address) at 1080p and 30 frames a second. The
page runs on the film's clock (`record-show/page/`: timers, dates, animation
frames, CSS and Web animations), which stands still while a frame is drawn,
so the film is even on a slow machine. Every act becomes a part in
`<film>.parts/`, a whole run joins them; several processes can film different
`--acts` for one `--out`, then `--join`. `--script-only` writes the lines to be
spoken. `<film>.timeline.json` beside each film holds the frames and seconds
of acts, lines and moments for the sound. A line there has its text, its first
frame, and its start and end in seconds.
`--tutorial` with a folder as `--out` films everything a tutorial is handed out
as: the clips straight into the folder, the show's acts into `film.parts/`, and
`texte.json` from the timelines that lie there. `--acts=<id>,…` films only these
again, as a clip and as a part (`ueberblick` is one of them); `film.mp4` is
joined once all its parts are there. `--resume` keeps what is complete,
`--join` only joins and writes `texte.json`, and `--script-only` (with a file as
`--out`) writes the lines of the clips, too. `--from` and `--to` do not go with
it. A show without a tutorial, or a build older than the clips, is refused.
It needs ffmpeg and Playwright's
headless shell on Linux. Tests:
`bunx vitest run --project demo src/demo/scripts/record-show`.
`bun src/demo/studio/e2e/studio-e2e.ts <url>` drives every Branding Studio
section and control on the same helpers, on desktop and phone, in DE and EN.
`bun run demo:e2e <url> [--suite=pages,crawl,journeys] [--locale=de|en]
[--viewport=desktop|phone]` is the acceptance suite (`tests/demo-e2e/README.md`):
it visits every route of the app with the ids of the seeded world, clicks the
controls of each screen and walks the core journeys, and fails on page errors,
requests that leave the page, unanswered demo requests and English text on
German pages. A new route needs a binding in `tests/demo-e2e/acceptance/bindings.ts`
or the run fails as unbound.
Domain specs live in `tests/demo-e2e/<domain>.spec.ts`, Bun scripts on the
same helpers (that the plain URL shows no demo shell is checked by
`bun src/demo/agent/e2e/agent-e2e.ts <url> --chapters= --commands= --gate`):
`bun tests/demo-e2e/static-hosting.spec.ts <site URL> [--models]` a
packed static site (every route as a deep link and after a reload, the host's
`404.html`, navigations to `/app/…`, the hosted model folder), and
`bun tests/demo-e2e/booking-flows.spec.ts <url>` the booking links as host and
guest (desktop and phone, DE and EN).
`bun tests/demo-e2e/demo-settings.spec.ts <url> [--layout=desktop-de|phone-en]
[--part=<id>,…] [--skip=switches,presets,link,shots]` turns every switch off
and on (entry points, routes, create menu, Settings tabs, WebMCP tools, agent
chapters and commands), applies each preset and opens a copied link in a
fresh context without `?demo-tools`. Entry points a layout does not have (the
phone's navigation has no notifications, For you, contracts, activity or
Branding Studio view) are listed in its `NO_ENTRY`; a crashed page goes on
in a new one and the report lists it under `crashes`.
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
| `index.html` | The boot shell's script, demo builds only: the workspace shell's ground (`features/workspace-shell/request.ts`), no Macro mark under a link that names a brand (`?demo-brand`), and the wide sidebar's 256px held (`data-sidebar`) instead of the rail's 56px unless the sidebar is folded, so the content does not move once the app draws. `studio/engine/boot.ts` settles the width after a link's parameters. |
| `src/lib/core/constant/servers.ts` | Demo hosts for every service and the sync service. |
| `src/lib/core/constant/featureFlags.ts` | `defineFlag` takes its value from `flags.ts`. |
| `src/lib/analytics/analytics.ts`, `src/observability/browser.ts` | No analytics providers, no telemetry export. |
| `src/lib/constants/routerBase.ts`, `src/routes/Root.tsx`, `src/routes/app-router-view.tsx`, `src/components/app/SessionExpiredRedirect.tsx` | Hash routing with base `/`, as in the desktop app. |
| `src/lib/core/auth/logout.ts` | Sign-out stays in the page, as in the desktop app. |
| `src/features/auth/useSsoLogin.ts` | SSO returns in the page with a demo session code. |
| `src/features/auth/queries/auth-requests.ts`, `src/features/auth/primitives/email-login.ts` | In demo builds, as in dev builds, the passwordless request returned code is verified at once from the email step; the code step shows only after a failure. |
| `package.json` | `demo:openapi` regenerates `generated/openapi-index.json`. |
| `src/lib/i18n/i18n.ts`, `src/lib/core/signal/tabTitle.ts`, `src/lib/utils/favicon.ts` | The applied Branding Studio kit's name and mark instead of "Macro" (`studio/engine/identity.ts`); every `t()` message, the sign-in page's included. |
| `vite.base.ts` | `demoBrandAssets()` (`studio/vite-plugin.ts`) points `@icon/macro-logo.svg` and the sign-in `MacroMarkIcon` at the studio's brand marks. |
| `vite.base.ts` | Demo builds only: `demoLayoutSize()` (`vite-plugin.ts`) puts `agent/show/layout-size.ts` in the place of `@solid-primitives/resize-observer`. It passes everything on; only while a show has the stage does `createElementSize` read an element's layout size instead of its painted box, which the moved and enlarged page would falsify. |
| `vitest.config.ts` | Project `demo` runs `src/demo/**/*.test.ts(x)`: `bunx vitest run --project demo src/demo`. |
| `src/routes/Root.tsx` | `DemoBrandRoot` (`studio/brand-root.tsx`): one Branding Studio state above the app, the studio and the demo shell. With `?meeting-live` it renders only the Meeting Live page instead (`meeting-live/`, [URL parameters](#url-parameters-read-before-the-hash)). |
| `src/routes/Root.tsx` | `DemoShellMount` (`ui/mount.tsx`) beside the router's root frame: the start dialog, demo controls and guide. |
| `src/components/app/tab-layout/desktop-tabs-support.ts`, `DesktopTabsController.tsx`, `DesktopTitleBar.tsx`, `Layout.tsx` | The one seam for Desktop tabs: `desktopTabsSupported()` (was inline in the controller), `hasDesktopTitleBar()` and `titleBarHasWindowControls()` ask the demo (`desktop-tabs/active.ts`) only behind `DEMO_MODE`. Outside the demo they answer exactly what the macOS-only checks answered before; the flag `enable-desktop-tabs` still decides per user. |
| `src/features/auth/views/auth-view.tsx`, `src/features/auth/components/login-picker.tsx` | Behind `enableDemoSyncLogin` (`ENABLE_DEMO_SYNCLOGIN`, on only with `?demo-tools`): **Continue with SyncLogin** above Google, which then turns outlined, and the simulated SyncLogin steps (`synclogin/login-flow.tsx`) in the same sign-in card. Flag off, the original picker renders. |
| `src/lib/core/constant/SettingsState.tsx`, `settingsTabsConfig.tsx`, `src/features/settings/SettingsTabContent.tsx` | Settings tab **SyncLogin** (`synclogin/settings-page.tsx`) under Personal, available only while `enableDemoSyncLogin` is on. With the flag on, the MCP server tab is named **SyncLogin MCP** (`MCP_SERVER_TAB_ITEM`); off, its label is the original. |
| `src/features/agent-requests/`, `src/features/channel/SystemActivity.tsx`, `core/system-activity.ts`, `queries/system-activity.ts`, `src/features/agent-cards/components/kit/card.tsx` | The product's approval card in the channel timeline (activity `agent_requested`), taken over from upstream with its approval kind only. No `DEMO_MODE` guard: a channel without such an activity renders as before. The one addition is **Open in SyncLogin** with the request's code (`context.details`), there only with `?demo-tools`. |
| `src/features/settings/Agent.tsx` | With `enableDemoSyncLogin` on, the MCP server page is titled **SyncLogin MCP server** and its title, description and section heading are translated; off, the original English text renders. |
| `src/features/settings/connections/integrations-view.tsx` | Behind `enableDemoSyncLogin`: **+ SyncLogin** beside Add custom, with the dialog `synclogin/connect/connect-dialog.tsx`. Flag off, the original page renders. |
| `src/components/app/mobile/MobileDockRow.tsx` | With `?demo-tools`, the phone's More menu opens the demo controls and the live agent (`ui/more-menu-item.tsx`). |
| `src/routes/app-router-view.tsx`, `src/components/app/split-layout/componentRegistry.tsx` | The Branding Studio's route `#/branding-studio/:section?` and its split view (`studio/route.ts`). |
| `src/routes/app-router-view.tsx`, `src/components/app/split-layout/componentRegistry.tsx` | The simulated calendar sign-in `#/demo-sign-in` (`booking/connections/sign-in-route.ts`) and the booking page simulator `#/booking-simulator` with its split view (`booking/simulator/route.ts`). |
| `src/routes/app-router-view.tsx` | The demo gallery's route `#/demo-gallery` (`gallery/route.ts`), outside the app shell. |
| `src/routes/app-router-view.tsx`, `src/components/app/split-layout/componentRegistry.tsx` | The [Netzplan](#netzplan-netzplan)'s route `#/netzplan` and its split view (`netzplan/route.ts`), inside the app shell. `src/demo/install.ts` puts a `?demo-map` page on it (`applyNetzplanBootParam`). |
| `vite.base.ts` | Non-demo builds only: `stripDemoPublic()` (`vite-plugin.ts`) removes `public/demo-gallery/` (the gallery's screenshots and manifest) from the output after Vite copies `public/`, so the web app and native bundles never ship it (`scripts/demo-public.test.ts`). |
| `src/routes/app-router-view.tsx`, `src/components/app/split-layout/componentRegistry.tsx` | The UI kit's native windows `#/wt-native/board`, `…/notes`, `…/agenda` and their split views (`variants/warmthunder/native-route.ts`), opened as windows of the floating frame. |
| `src/features/scheduling/components/booking-picker.tsx`, `booking-picker-next.tsx`, `reschedule-form.tsx`, `booking-add-to-calendar.tsx`, `views/booking-receipt-view.tsx`, `views/booking-workspace-view.tsx`, `public-booking.tsx` | Guests start in Vienna time instead of the browser's zone, except in a simulator frame with `?demo-tz`; both pickers' month grids start on Monday and guest times use the 24-hour clock in either language (`booking/guest-defaults.ts`: `guestWeekStart`, `guestTwelveHour`, `guestHourCycle`). Outside the demo each returns Macro's own default. Behind `enable-booking-quick-wins` (`?demo-tools` here): the next picker's zone, time and description refinements, the guest loading and unavailable cards (`public-booking.tsx`), the receipt's end time, duration and zone offset, and the workspace's *Overview* tab (`booking-workspace-view.tsx`); the flag off leaves each as macro main has it. |
| `src/demo/install.ts` | Simulator frames apply their own color scheme and time zone (`booking/frame-env.ts`). The brand boots as Original Macro unless a kit was picked in the Branding Studio (`studio/engine/boot.ts`). WebMCP registers only with `?demo-tools`. |
| `src/components/app/sidebar-next/nav-items.ts` | Behind `financeEnabled` (`finance/enabled.ts`: `DEMO_MODE && DEMO_FINANCE`, on by default, off with `VITE_DEMO_FINANCE=false`) Finance's entry (`financeNavItem`, `finance/nav.ts`) right after Home; then, with `?demo-tools`, the Branding Studio's rail entry (`studio/nav.ts`). |
| `src/components/app/sidebar-next/single-sidebar-pins.ts` | Home and Finance (while `financeEnabled`) are the start group, and with `?demo-tools` the Branding Studio follows that group in the single sidebar (`enable-single-sidebar`; `demoSidebarOrder`). With the flag `demo-all-products-nav` (on in every demo, `flags.ts`) it pins every product, grouped in `DEMO_NAV_ORDER` (`nav-order.ts`): Home and Finance first, then communication (Notifications, Mail, Channels, Calls, Messengers), planning (Calendar, Scheduling, Tasks), work (Drive with its opt-in type entries, Agents), customers (Customers, Contracts) and the rest (For you, Passwords, Activity, Reviews); unavailable or hidden ones are skipped. Flag off: Macro's four pins (Mail, Calendar, Tasks, Drive) after the start group, so with the tools off Home, Finance, Mail, Calendar, Tasks, Drive; with Finance off too, only Macro's four. Saved pins win. |
| `src/components/app/sidebar-next/use-sidebar-prefs.ts` | With `demo-all-products-nav` the collapsed rail hides nothing and uses the same order (`defaultSidebarPrefs`, `demoSidebarOrder`): Home and Finance first, the studio right after them with `?demo-tools` (id from the import-free `studio/ui/route-path.ts`). Overflow still goes to More; saved prefs win. |
| `src/components/app/mobile/mobile-dock-order.ts` | With `demo-all-products-nav` the phone dock's default order follows `DEMO_NAV_ORDER` (`inDemoNavOrder`); a saved order wins. |
| `src/components/app/mobile/mobile-dock-views.ts`, `src/components/app/mobile/mobile-nav-views.ts`, `src/components/app/mobile/use-mobile-nav.ts` | Behind `financeEnabled`: Finance (`financeNavItem`) joins the phone dock's views after the first one (`home`, labelled Notifications) and the mobile navigation's views after `home` (`MOBILE_NAV_VIEW_IDS`); `MobileDockNavId` gains `finance`, and `useMobileNavNavigate` ignores it while Finance is off. With `VITE_DEMO_FINANCE=false` the lists are Macro's. |
| `src/routes/app-router-view.tsx`, `src/components/app/split-layout/componentRegistry.tsx` | Behind `financeEnabled`: the [Finance pane](#finance-pane)'s route `#/finance` (`financeRoute`, `finance/route.ts`) and its split view `finance` (`FinanceRouteView`). |
| `src/components/app/sidebar-next/favorites-section.tsx` | With `demo-all-products-nav` the single sidebar lists every favorite instead of the first 8 (`FAVORITES_LIMIT`), so the seeded one-per-kind list shows whole. |
| `src/components/app/sidebar-next/single-sidebar.tsx` | With `demo-all-products-nav` pins, Favorites and Recents share one scroll region, so 18 pins (Finance included) never push the footer off a short window. Flag off: the wrapper is `display: contents` and only the sections scroll, as in Macro. |
| `src/components/app/sidebar-next/single-sidebar.tsx` (dashboards) | With `?demo-tools` (`DEMO_MODE && DEMO_TOOLS`) the personal dashboard builder's **Meine Dashboards** section (`my-dashboards/sidebar.tsx`) sits above the nav. Without the tools: Macro's sidebar. |
| `src/features/agents-view/views/NewChatPage.tsx` | With `?demo-tools` the new-chat composer offers **Dashboard erstellen**, swaps the greeting for the builder's picker in the addressed pane, and wraps the phone composer with the builder's grid button (`my-dashboards/generator.tsx`, `phone.tsx`). Without the tools: the original composer. The builder's pane signal (`dashboardPane`, `setDashboardPane`) is a static import from `my-dashboards/state.ts`, a module that holds only that Solid signal and a type; the generator and phone parts load lazily, and every use is behind `DEMO_MODE && DEMO_TOOLS`. |
| `src/routes/routes.ts` | Only under `DEMO_MODE && DEMO_TOOLS`, `LEGACY_TYPES_OPEN_TO_AGENTS` gains `artifact`, so the agent can open a dashboard it built (`artifact/<id>`). Without the tools: Macro's list. |
| `src/demo/handlers/ai-agents-routines-search/index.ts` | The dashboard chat provider (`DASHBOARD_PROVIDER`, `ai/dashboard.ts`: the builder's explicit commands in a native agent session) registers only with `?demo-tools`; without them the other offline providers answer. |
| `src/features/block-artifact/artifact-block.tsx`, `views/artifact-frame-view.tsx` | With `?demo-tools` an artifact's header carries the dashboard publish button and its frame the records overlay (`my-dashboards/publish.tsx`, `records.tsx`). `DEMO_MODE` alone: a `file:` page renders the offline snapshot through `srcdoc`, which only makes the original viewer work offline. |
| `src/features/block-call/component/CallRecording/CallRecordingTitle.tsx`, `CallRecordingBody.tsx`, `CallSourceBadge.tsx`, `CallTranscript.tsx`, `transcript-text.ts` | Under a Kira kit (`dayCallPage`, `seed/kira-day/call-page.ts`) an imported call's badge reads *Phone* instead of the provider, the transcript offers *Copy transcript* (speaker, time and text), and the example day's call says that everyone agreed to the written record. Every other world and build keeps Macro's page. |
| `src/features/block-agent/ui/SessionMark.tsx` | An agent session's headers show the kit's own mark in the Kira kits (`bootHousePersona`), where the assistant is Kira, and the logo of the model's maker everywhere else. |
| `src/features/suggestions/draft-origin.tsx`, `components/draft-origin-bar.tsx` | The bar under a drafted reply names the kit's own AI (*Drafted by Kira*, `bootHousePersona`) instead of Macro, and leaves out the source links the product shows. |
| `src/components/app/sidebar-next/single-sidebar.tsx` (header row) | The header row is a local `OriginalHeader` (the collapse button); demo builds lazily wrap it in `studio/sidebar-brand.tsx`, which renders it unchanged under Original Macro (also as the Suspense fallback). With a kit applied it renders the [logo variant](#url-parameters-read-before-the-hash)'s header: `workspace` a 56px row with the kit's wordmark (its inverted file in dark mode, else its name in the heading font, 18px) first at the nav icon column, opening Home, and the collapse button at the end, shown on hover or keyboard focus (always on touch); `classic` Macro's row with the wordmark beside the collapse button. |
| `src/components/app/sidebar-next/sidebar-rail.tsx` (expand button) | Demo builds lazily wrap the expand button's icon in `studio/rail-brand.tsx`: with a kit applied and the `workspace` logo variant it shows the kit's mark (`BrandMark`: its icon file, else its monogram) sized `--rail-button-size` minus 0.75rem, and the sidebar icon on hover or keyboard focus, in the same slot, so the rail's fit count does not change. Original Macro and `classic`: only the icon. |
| `src/components/app/sidebar-next/recents-section.tsx` | With the flag `demo-compact-recents` (on in every demo) Recents' unread filter is a ghost icon toggle (`aria-pressed`, tooltip "Unread only") and the section hides while it has no rows and the filter is off (`recents-visibility.ts`), including while its query loads. Flag off: Macro's header with the "Unread only" switch, always shown. |
| `src/features/settings/Appearance.tsx` | With `?demo-tools`, Settings → Appearance links to the Branding Studio (`studio/settings-link.tsx`), unless `demo-studio` is hidden, and its theme pickers are wide enough for kit theme names. |
| `src/features/tours/ViewTour.tsx`, `src/features/tours/open-tour.ts`, `src/components/app/sidebar-next/help-menu.tsx` | View tours show no video (offline). Without `?demo-tools` they open as in the product and the help menu is the product's. With `?demo-tools`, under automation or with `view-tours` hidden (`demoHoldsTours`) they never open by themselves: the help menu's "Tour this view" and the demo guide open them with `requestViewTour({ tourId? })` (no id: the active split's tour); the help menu also opens the live agent and, in a world with a show, its tutorial (`demoLessonOffered`). |
| `src/features/notifications-inbox/components/notification-row.tsx` | While the live agent points at a notification row (`highlighted`), its hover-only Mark done control stays on screen on desktop (`agentPointsHere`, guarded by `DEMO_MODE`). |
| `src/lib/core/hotkey/hotkeys.ts` | `shouldIgnoreKeyEvent` also lets through a key event the live agent marked as its own (`agent-keys.ts`), only with `DEMO_MODE` and `DEMO_TOOLS`, so the agent can press the app's real shortcuts. |
| `src/lib/core/hotkey/types.ts`, `src/lib/core/hotkey/hotkeys.ts`, `src/lib/core/hotkey/getCommands.ts` | Not a `DEMO_MODE` guard: an optional `sheetHidden` on a hotkey command keeps it out of the shortcut sheet (`getShortcutSheet`), which lists hidden keys too. Only the demo's Alt+Shift+D (`ui/launcher-hotkey.ts`) sets it, so the plain demo's Keyboard shortcuts dialog matches Macro main. |
| `src/features/contracts/queries/app-contracts.ts` | Signing links are the demo page's own `#/sign#<secret>` (`handlers/contracts/links.ts`). |
| `src/demo/install.ts`, `src/demo/lifecycle.ts`, `src/demo/flags.ts` | The demo's choice of parts (`settings/`) is read before the app: `?demo-preset/hide/show` are applied and removed, a reset clears the stored choice, and flags of hidden parts are off. |
| `src/components/app/sidebar-next/nav-items.ts`, `src/components/app/app-sidebar/sidebar.tsx`, `src/components/app/mobile/mobile-dock-views.ts` | Nav entries of hidden parts leave the rail, the More menu, the old sidebar and the phone dock (`demoNavShown`); the invite hotkey follows `invite-team`. |
| `src/components/app/sidebar-next/nav-items.ts`, `src/components/app/app-sidebar/sidebar.tsx`, `src/components/app/sidebar-next/list-nav.tsx`, `src/components/app/sidebar-next/view-switcher.tsx`, `src/components/app/mobile/mobile-dock-views.ts`, `src/components/app/mobile/use-mobile-nav.ts`, `src/components/app/mobile/MobileDockRow.tsx` | Drive's types as nav entries (`drive-types.ts`), behind the opt-in part `drive-types` (off by default, so the plain demo is unchanged): Databases, Forms, Canvases and Spreadsheets after Drive in the catalog, rail, single sidebar, More, view switcher and phone dock (`DEMO_NAV_ORDER`; a saved rail order gets them after Drive too). Each opens the original Drive at its root with the Type filter and All files (`demoDriveSearch`, no resume), the phone too (not Recent, which lists no databases or forms); only the entry Drive is filtered to is active (`demoDriveNavActive`), and Drive itself opens unfiltered while the entries show. Drive and Databases still hide them. |
| `src/features/external-view/view-label.ts` (used by `sidebar-next/nav-items.ts`, `app-sidebar/sidebar.tsx`, `mobile/mobile-dock-views.ts`, `external-view.tsx`, `external-view-skeleton.tsx`), `src/features/hotkey-profiles/core/profiles.ts` | The External view (linked messengers such as WhatsApp) is named Messengers / Messenger in every demo, plain URL included, because the user asked: sidebar, rail, dock, split header, view title, skeleton and the Linear profile's "Go to" hint (`DEMO_MODE`; outside the demo it stays External). The view title and skeleton were hard-coded English and now go through `t()`; the rail's Activity label too (`nav.activity`, English unchanged). |
| `src/components/app/split-layout/split-router/app-middleware.ts` | `redirectDemoHiddenRoutes`: a hidden part's route shows the start page (`demoRouteShown`). |
| `src/features/command/Launcher.tsx` | Create entries, their commands and hotkeys of hidden parts are disabled (`withDemoParts`, `demoCreatableShown`). Demo only: the "<name> anrufen" command (`callPersonCommand`) follows the Call entry. |
| `src/lib/core/component/userCardActions.tsx` | Demo only: a Call action for the page's call agent (`demoCallableUser`, `useCallPerson` in `agent/call/call-person.ts`) after DM, and no Copy email for it. |
| `src/lib/core/constant/settingsTabsConfig.tsx` | Settings tabs of hidden parts are unavailable (`demoSettingsTabShown`); this also hides the rail's Downloads button. |
| `src/features/sidebar-promotion/primitives/promotion-visibility.ts` | Promotion cards of hidden parts do not show (`demoPromotionShown`). |
| `src/features/video-tutorials/views/BlockTutorial.tsx`, `src/components/app/sidebar-next/help-menu.tsx` | The part "Macro videos" (id `tutorial-videos`, shown by default, hidden by the `sales`, `communication` and `minimal` presets) gates every bundled Macro video in `availableTutorial`: list rows, empty-state pills, sidebar items, the video dialog and its "More videos from Macro" shelf; it switches without a reload (`src/demo/settings/macro-videos.test.tsx`). The help menu has no video entry and onboarding none; the view tours' YouTube video never shows in a demo build (`ViewTour.tsx`, offline). The help menu's tour and live agent items follow their parts. |
| `src/components/app/Layout.tsx` | The paywall does not open while `billing` is hidden. |
| `src/components/app/Layout.tsx` | In a framed page with `?demo-chrome=none` (`demoFrameChromeless`): no sidebar or rail, no phone dock (it shows only for an open search), no dock inset and no view switcher; `FrameNavBridge` (`variants/frame-nav.tsx`, lazy) mounts where the sidebar sits. |
| `src/components/app/split-layout/SplitLayout.tsx` | In a framed page with `?demo-chrome=none`: the content card has no inset, since the page around the frame draws the margin. With `?demo-layout=float` too (`demoFrameFloating`), each layer renders the lazy `FloatingSplits` (`variants/kit/float/`) in place of `TiledSplits`, chosen once per layer, with the same props plus `live`. |
| `src/components/app/split-layout/TiledSplits.tsx` | Exports `TiledSplitsProps`, so the floating layout takes the same props. |
| `src/components/app/sidebar-next/single-sidebar.tsx`, `src/components/app/sidebar-next/footer-actions.tsx` | Favourites, recents and the import rail button follow their parts. |
| `src/features/home/home-view.tsx`, `src/features/home/components/HomeSetupPromotion.tsx` | Without `home-composer` the start page shows no composer; the setup card's invite action follows `invite-team`. |
| `src/features/agents-view/model-selector.tsx`, `src/features/dictation/availability.ts`, `src/features/chat/ChatWithAgentButton.tsx` | The model picker, voice input and Chat with Agent buttons follow `model-picker`, `voice-input` and `ai-entries`. |
| `src/features/contracts/contracts.tsx` | Sign now opens the signing page in the same tab (`openInThisTab`), so the sender signs in the page that holds the demo's data. |
| `src/features/email-view/components/EmailList.tsx` | Behind the feature flag `enable-upstream-preview-ports` (`enableUpstreamPreviewPorts`, `featureFlags.ts`), which `DEMO_FLAG_OVERRIDES` (`flags.ts`) ties to `DEMO_TOOLS`: beside the reading pane, E marks the hovered row done, as its hover Done button does, never the open thread. Flag off (the plain URL and the real app): macro main's behaviour. |
| `src/features/email-thread/draft-reply-adapter.tsx` | Draft reply's footer names the kit's own AI as the author, and Draft reply stays enabled without a connection, since the demo answers in the page. |
| `src/features/email-thread/` (rest of Draft reply), `src/lib/core/constant/featureFlags.ts` (`enableEmailDraftReply`) | Not a demo patch: Mail's Draft reply and its in-place Rewrite, taken from upstream. Flag off (the plain URL and the real app without PostHog): the reply row is as before. |
| `src/features/block-email/component/useEmailThreadTools.tsx`, `views/email-thread-parts.tsx` | Not demo-specific: *Exclude thread from CRM* is in the thread menus only; the desktop header has no icon for it. |
| `src/features/{agents-view,block-agent,block-call,block-email,block-md,channel,email-compose,email-message,meetings,task-composer,tasks-view}/`, `src/features/settings/{TeamGeneral,SettingsTabContent}.tsx`, `src/lib/core/{comments,component,messages,util}/`, `src/lib/i18n/locales/{en,de}/` | Not a demo patch: the text of these screens goes through `t()` (namespaces `agentChat`, `channelView`, `coreUi`, `dateLabels`, `docEditor`, `emailCompose`, `emailMessage`, `itemNouns`, `meetingsUi`, `settingsTeam`), with a German translation. Demo code that finds a control by its label builds the label with `t()` too. |
| `src/features/drive-view/drive-redesign-create-menu.tsx` | Behind `enable-upstream-preview-ports`: Drive's create menu is wide, with single-line items (`CreateMenuItem` `singleLine`). Flag off: macro main's menu. |
| `src/features/agents-view/components/AgentSessionPane.tsx` | Behind `enable-upstream-preview-ports`: on a wide touch pane, where the session list stays beside the inline preview (`useInlinePreviewLayout`) and there is no Back button, the phone dock stays. Flag off: macro main's behaviour. |
| `src/components/app/PreviewPanel.tsx` | Not demo-specific, a fix: the preview's focus containment ignores focus in a dialog its content portals out (the phone's full-screen reply composer of a CRM record's email with a draft), which looped with the dialog's focus trap into "Maximum call stack size exceeded". |
| `src/features/agent-screen/screen-reference.ts` | Not demo-specific, a fix: a screen link written as the app path alone (`/app/screen/<id>`) is read without the page's origin, which is `null` for a page opened from a file, so an agent's screen chip shows there too. |

## Feature flags

`flags.ts`: an explicit `VITE_<ENV>` wins, then `DEMO_FLAG_OVERRIDES`, then
the name (`enable-*`, `ENABLE_*`, `USE_*`, `SHOW_*`, `UNIFIED_*` on,
`disable-*`, `DISABLE_*` off). Overrides: browser cache off, one sync
transport, cookie auth, no pdf.js scripting, no vestigial AI generate hint,
no parked mobile dock views (a performance experiment), HTML code mode off as
in production (`enable-html-code-mode`, on only in dev builds: HTML artifacts
render as a plain sandboxed frame). Two product UI
changes are on in every demo, plain URL included: `demo-all-products-nav`
(every product in the sidebar, rail and dock, every favorite, one scroll
region) and `demo-compact-recents` (Recents' icon filter, hidden while empty).
`DEMO_FINANCE` (the [Finance pane](#finance-pane)) is on in every demo too,
plain URL included; `VITE_DEMO_FINANCE=false` leaves it out.
`enable-booking-quick-wins` shows only with `?demo-tools`, and so do the
shortcut profiles (`enable-hotkey-profiles`, on only in dev builds of
production: Settings → Shortcuts' profile section) and
`enable-upstream-preview-ports` (Mail's E on the hovered row, Drive's wide
create menu, the phone dock beside an agent session's inline preview; App
patches). So does Mail's Draft reply with its in-place Rewrite
(`enable-email-draft-reply`, a product feature this repository takes from
upstream; the demo writes the text itself). They are read once per page;
switching the tools needs a reload.

SyncLogin (`synclogin/`, `ENABLE_DEMO_SYNCLOGIN: DEMO_TOOLS`) shows only with
`?demo-tools`: a sign-in choice in Macro's own card (the known account, a
passkey prompt, company sign-in, what Macro receives) and Settings → SyncLogin
(what waits for approval, sign-in methods with a security key, apps with
access, devices, your data). `#/demo-synclogin/requests` lists what the agents
ask for and `#/demo-synclogin/approve/<id>` is one request's page
(`synclogin/requests/`): the parts and their order are SyncLogin's own (who
asks for what, the agent's statement, the risk, the code to compare, approve
once or for a time, who decided and when, take it back), the look is the
brand's. At its end the person can block the asking agent alone (`blockAgent`
in `requests/live.ts`, for this page load): its open requests are declined and
its running approvals end. The list differs on
purpose: what runs out first comes first, and settled requests stay below.
Both answer the row the channel's card shows
([Agent approvals](#agent-approvals-handlerschannels-calls-notificationsagent-approvalsts));
a brand without a request of its own gets two samples when SyncLogin opens.
With the tools on, the MCP server tab
is **SyncLogin MCP**, and the preset `synclogin` shows SyncLogin as its own
product. Settings → Integrations offers **+ SyncLogin** (`synclogin/connect/`):
the company's domain, a preview, then a connected row. Only the team's own
`.example` domain is set up; the check and the connection stay in the page.
Every step is simulated and labelled **Demo · simulated**; allowing signs in
the demo user through the demo's passwordless routes. The consent step shows
on every SyncLogin sign-in so it can be presented; settings changes live in
the page and reset on reload.

Team admins and owners can invite an agent in **Settings → Team → Members**.
The offer has real-looking prices (standard 49 €, large 89 € a month, in
minor units and EUR, `handlers/auth/computers-model.ts`); Add adds the agent
to the local roster, gives its computer a harness that names the agent
(`team_agent_user_id`) and opens a DM whose greeting links its screen
(`/app/screen/<harness id>`). Nothing is billed and no provider is contacted.
The Macro computers rollout is on in every demo, plain URL included
(`auth/computers.ts`): Settings → Machines lists the team's computers with a
usage chart, and Buy a computer, power, cancel and release work offline. The
seed `seed/agent-teammates.ts` hires one agent, Nova, with a ready computer and
a DM about a purchasing task.

An agent's **Screen** (DM header, member card, the chip in its messages) is
served by `handlers/ai-agents-routines-search/agents/screen.ts`: the ticket
route and a page socket (`registerSocket`) that speaks the harness's JSON
control (`state`, `error`, `ended`; `takeOver`, `handBack`, `stop`) and an
RFB 3.8 stream (`screen-rfb.ts`: security None, Raw dirty rectangles) to the
app's own noVNC viewer. The desktop is drawn on a canvas
(`screen-desktop.ts`, loaded when a screen opens, so there are no image
assets): a fictional supplier portal where the agent enters orders. Take over
pauses the agent and lets only the driving socket's keys and pointer reach the
desktop; Hand back resumes it, keeps what the person typed, and the agent
answers in its DM with the note. The live agent's chapter `agent-bildschirm`
walks through it (desktop only).

## Known gaps

- World packs, phase 2 (content): the Kira rewrite also words around gender
  (a title and surname becomes the first name, "Frau Steiner aus unserer
  Buchhaltung" becomes the person's first name, a name said twice in a row
  collapses), drops the default company's second office, home town and
  headcount (`SITE_PHRASES`, `rewrite.ts`), and turns the ticket prefix, the
  CI bot login, referral codes, the unfurl card of the team's site, calendar
  PRODIDs and the scripted AI greeting into the pack's (`DemoTeam.shortName`,
  `taskPrefix`, `DemoWorldPack.siteCard`). The same table drops private facts
  the seeds invented for the default cast (a birthday, leave reasons, an
  allergy, a plus-one), the default company's registered address and
  register entry, the Vienna venue of the party and a title a real person
  does not hold (CTO, head of sales); the default cast's phone numbers and
  signature roles become the stand-in's. Two seed keys that one person stands
  in for list that person once (`dedupeStandIns` for member, invitee and
  reaction lists, `onePerPerson` for sign-ups, polls and leave requests, the
  calendar's attendee list). What stays: external customers,
  venues and trade fairs in Wien, München, Graz or Linz (and the CRM city
  options built from them), the `Europe/Berlin` time zone and `+43` numbers,
  the default company's invented facts in the seeded prose that no phrase
  names, and literal old names in the agent scripts (`agent/scripts`), WebMCP
  tools, the live-edit adapters, the canvas, spreadsheet and artifact
  generators and the workspace personas' descriptions (the Kira `blurbs`
  replace the latter). Still invented for the real team and not named by a
  phrase: the default company's plans and figures (a new site and its lease,
  budget and revenue targets, hiring, a home-office policy, an open-position
  list), each person's menu choice in the party sign-up, hobbies in the chat
  (a running group) and who staffs which trade-fair shift (the same person
  can hold both shifts of a day). A content pass per seed would replace them
  with text written for the pack.
- World packs, phase 3 (binary assets): the seeded PDFs, PSD files and other
  binary samples still carry the default cast's names and company; only text
  seeds are rewritten.
- Kira gallery screenshots (`gallery/`) were taken in the default cast and show
  its people until they are retaken.
- A brand picked live in the Branding Studio changes the world only on the
  next load (the cast is read once per boot); the page keeps the previous
  cast until then.

- Some of Macro's own surfaces are not translated yet, so they stay English
  in a German demo: Drive's "This image couldn’t be displayed.", creating a
  channel, a channel's bots, the meeting page, version history, the saved
  views of Tasks, the date picker and the GIF and equation menus. The i18n
  rule translates such a surface whole.
- On a phone, desktop Drive addresses (`#/drive/image/<id>`,
  `#/drive/code/<id>`) opened directly show "couldn’t be displayed"; the
  phone's own routes (`#/image/…`, `#/code/…`) work. The phone has no
  sidebar favorites either (Macro's More sheet lists views only), so the
  overview's file cards are the phone's way to the new file types.

- Shortcuts on a keyboard layout that types `/` or `;` with Shift (German,
  French): in the app, as in production, Shift+7 (`/`) does not open the
  search and Control/Command+Shift+comma (`cmd+;`) does not open the
  settings, because the hotkey root reads the Shift; `#` (its own key on a
  German keyboard) does not delete, since the registry holds `shift+3`. The
  keyboard practice counts and replays those keys (Live agent, Keyboard
  shortcuts); the app itself is left as in main.

- Simulation: a session's answer text streams at its normal pace whatever
  the speed, and a pause takes hold between beats, not inside one. Nova's
  document section is appended at the end of the document.
- Scheduling in German: the booking agent's prompts and the Insights CSV
  export stay English (sent elsewhere); the team calendar sharing settings
  (behind a flag that is off in the demo) and the shared date picker's month
  buttons ("Go to next month") are not translated.
- Tailor the demo: account connections (the add-inbox flow and its many
  entry points) have no switch. The demo guide's chapters and the panel's
  live events do not follow hidden parts; the restart row still opens the
  start dialog when the greeting is hidden. Favourites and recents switch
  the desktop sidebar only; voice input, the composer and tutorials exist on
  desktop only anyway. A promotion or import card that the seeded world
  never shows is hidden by its switch but was not seen in the e2e run.
- The split router drops the first hash change after a redirect that lands
  on the entry before it (app redirects such as `#/component/documents` do
  the same); a hidden route reached twice in a row can need a second click.

- Plain demo versus macro main: the demo-only routes `#/branding-studio` and
  `#/booking-simulator` still open when typed without
  `?demo-tools` (no entry point leads there; suites open them directly).
  Feature flags follow the demo's name rule (`flags.ts`: every `enable-*` on),
  not production's PostHog values, so flagged features can show that
  production has off. Changing the language between German and any other
  reloads the page once (macro main switches in place), because the content
  of the other locale's world comes with it. A link to another site shows a
  toast that it cannot open offline, where macro main would open it. Under this worktree's dev server one Inter font file
  under the shared `node_modules` is refused (403, outside Vite's allowed
  folders); production builds bundle it.
- The CRM pipeline's table lists nine deals whose companies are not in
  `seed/world.ts` ("Unknown company"); only the companies of the world can be
  named by the command "move deal".
- A pipeline table that was shown, left for the board and shown again can
  come back without its rows (header and sums only), for a visitor too;
  leaving the pipeline and opening it again fills it. The cause is in the
  app's table, not in the demo backend, and is not patched; the CRM chapter
  and "move deal" reopen the pipeline when that happens (`dealTableSteps`).
- The discussion composer logs an editor error ("update listeners are
  endlessly enqueueing more updates") at the 101st typed character, with a
  real keyboard too; the chapters' notes and comments stay shorter.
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
  (`strayAppUrl`, `runtime/app-url.ts`), also when a window opened empty is
  sent there later (the Forms builder's Preview); a same-origin `fetch` of such a path
  still goes to the host and is counted as a stray request by the smoke check.
  Opened from disk (`file://`), only a form's respond and preview links
  (`file:///app/form/…`, or `null/app/form/…` where the file origin is
  `null`) land on the page's hash route (`demoWindowUrl`); other file URLs
  stay real files.
- Forms Preview: `POST /forms/:id/collaboration` publishes the builder's
  shared layout (its sync room) into the form, as the forms service does,
  and saves the world at once, so the preview and the respond page show the
  edited questions (`publishLayout`, `handlers/tasks-projects-databases/forms.ts`).
  The preview opens in a second tab, as in the product: a second demo
  instance with its own store, which boots slowly under the dev server.
  That tab and the builder share their writes over the world bridge on the
  forms channel (`forms-bridge.ts`, started in a page booted on
  `#/form/<id>/respond` and in the page that opens one), so a response sent
  through Open form shows in the builder's Responses without a reload and
  survives the builder's next save. Other demo tabs stay independent. A
  preview submission stays in the tab ("Preview complete"), as in the
  product. Open form in the single HTML file under Chromium does nothing:
  the app's `openExternalUrl` refuses its `file:///app/form/…` link
  (`file:` is not an openable scheme) before the demo sees it; Preview works
  there, and both work where the file origin is `null`. BroadcastChannel
  between two `file://` tabs is unverified.
- Storage is per origin, not per folder: on a host that serves several sites
  from one origin, a demo reset clears their storage too
  (docs/demo/HOSTING.md).
- Contracts sends no mail and shows none: a recipient's link is reached
  with Copy signing link. A party's view link of a completed packet is only
  mailed by the service, so the demo has no way to open one. Two tabs of the
  demo do not share live state, so open signing links in the same tab.
  Creating packets is desktop only, as in the app.
- Phone numbers: Macro has no SMS, so the demo sends none. Dial-in and
  dial-out of a Macro call exist only as the tools-only simulation, not in
  the product. The calls list draws no Dialpad badge on a row under GraphQL
  Soup (its call rows carry no provider; the call detail does), and
  WhatsApp's call lines stay English in German, like the rest of the
  untranslated Messenger surface. A CRM record's Calls list is not narrowed
  to the record (no handler evaluates `crmAssociation`; `crm/soup.ts`, which
  has that logic, is not imported), so a phone call is not matched to a
  contact by number there; only the contact's numbers list matches it.
