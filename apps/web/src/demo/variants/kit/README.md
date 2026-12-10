# UI kit primitives (`variants/kit/`)

What every UI kit over the offline demo shares. A UI kit is another
interface over Macro (`variants/<kit>/`, Warmthunder is the first); a
variant is one entry of `../registry.ts` that draws a kit in one layout
(`../shells.ts`). This folder imports from no kit; `../kits.test.ts`
checks that.

## The model

- **One frame.** Macro's own content is always the real app in exactly one
  same-origin frame per session (`live-frame.tsx`): never a lookalike, never
  one frame per window or view, never reaching into the frame's DOM or
  restyling Macro. The frame draws no navigation of its own
  (`?demo-chrome=none`); the kit draws it from the frame's report
  (`VARIANT_NAV`) and drives the frame through messages
  (`../frame-messages.ts`).
- **Three layouts** (`KitLayout`):
  - `tabs`: one stage shows a module, or two side by side, in the one frame
    (`warmthunder-tabs`);
  - `windows`: Macro's split panes are the windows, floating in the one
    see-through frame (`?demo-layout=float`, `float/`): every window is live,
    a pane never remounts when it moves, minimizes or comes back
    (`warmthunder`);
  - `pane`: the frame sits in one fixed pane of the kit's own layout.
- **Phones** (700 px and narrower) take a tab layout in every variant, with
  Macro's phone layout in the frame (`?demo-frame=phone`); crossing 700 px
  loads the frame once more in the other layout (`FrameEngine.restart`).
  Tablets are 701-1199 px (`kitViewport`); there a window desktop maximizes
  every window, with halves from 1024 px (`fitPolicy` in `float/float-store.ts`).
- **Two ways to build on Macro**, side by side on one world: a shell around
  Macro (the frame) and Macro as the backend (`data/`, the kit's own views
  over the app's endpoints, answered by the demo's handlers).

## Register a variant

`bun src/demo/scripts/new-ui-kit.ts --id <id> --name <Name> --layout pane|windows`
(from `apps/web`, `--dry-run` first) writes a working kit folder from
`demo/scripts/ui-kit-template/` and every entry below at its anchor, and
changes nothing when an anchor is missing. The `demo-ui-kit` skill
(`.agents/skills/demo-ui-kit/SKILL.md`) takes it from there. By hand:

1. `../registry.ts`: `{ id, nameKey, hintKey }` (the panel and `?demo-ui`
   links list it). Ids match `^[a-z][a-z0-9-]{2,23}$`.
2. `../shells.ts`: `'<id>': { kit, layout, component }` above the
   `// new-ui-kit: shells` anchor. `../variant-shell.tsx` draws it with
   `<Dynamic>`, keyed, so two variants of one kit never share a mounted
   shell; it needs no change.
3. The shell gets `KitShellProps` (`variant`, `kit`, `layout`, `onExit`) and
   draws `KitRoot` as its root: `data-demo-variant` (the variant), `data-kit`
   (the kit), `data-kit-layout`, `data-kit-viewport` (`phone`, `tablet`,
   `desktop` from `KIT_PHONE_MAX_WIDTH` and `KIT_DESKTOP_MIN_WIDTH`) and
   `data-theme`. The gate check (`agent/e2e/gate.ts`) fails if a variant's
   route draws a `[data-kit]` root on the plain page.
4. A windows kit with its own title bar: `'<id>': () => import('./<id>/window-chrome')`
   in `../chromes.ts` above the `// new-ui-kit: chromes` anchor (below).
5. Texts in `demoVariants` with the kit's camel prefix, English in
   `src/lib/i18n/locales/en/demo-variants.ts` and German (formal Sie) in
   `de.ts`, then `bun run i18n:status --accept de`.

## Frame and engine

`LiveFrame` (`live-frame.tsx`) is the one frame:
`liveFrameUrl(kit, route, { phone, float })` gives this page's address with
`?demo-variant-frame=<kit>&demo-clean=1&demo-chrome=none` (plus
`demo-frame=phone`, `demo-layout=float`) and the route as the hash. It
writes the page's world to storage first (`store.flush()`), records
`<spanPrefix>.frame_boot` (`frame.route`, `frame.phone`, `frame.layout`,
`frame.cause`, an event and `frame.painted_ms` at the first paint) and
loads once more when it stays blank for 12 s, unless it is still starting
(its document still loads its files, or the app has mounted and loads its
first view; event `frame.still_starting`), which it waits for up to 60 s:
a reload there only starts the same download again (a dev server serves the
app's modules for longer than 12 s). The ready limit waits the same way, so
the poster never gives way to an empty desk. It carries
`data-kit-live-frame=<kit>` and `data-kit-frame-layout`.

`createFrameEngine(options)` (`frame-engine.ts`) is what the page knows of
it. Wire `LiveFrame`'s callbacks to it and draw the frame inside
`<Show when={engine.start()} keyed>`, so a restart is a new frame.

| Call | Message | Meaning |
| --- | --- | --- |
| `show(id, route?)` | `VARIANT_VIEW` / `VARIANT_ROUTE` | Press a module as its sidebar row would (the module shown opens its home), or open a route there; records `<spanPrefix>.tab_switch` |
| `preload(id)` | `VARIANT_VIEW` + `preload` | Load a module's code (on a 120 ms rest; all modules load one per idle callback once ready) |
| `command('search' \| 'create')` | `VARIANT_COMMAND` | Macro's command menu or New menu (phone: mobile search) |
| `send(message, to?)` | any | Post, or hold until the frame's first `VARIANT_NAV`; the latest held navigation wins |
| `window(op, { trace })` | `VARIANT_WINDOW` | A window op (below); queued in order until the bridge is alive |
| `windows()` | `VARIANT_WINDOWS` | The floating frame's windows, back to front (an older `seq` is dropped) |
| `nav`, `location`, `painted`, `ready`, `reload` | `VARIANT_NAV`, `VARIANT_LOCATION`, `VARIANT_PAINTED`, `FRAME_READY`, `pagehide` | The frame's reports; lift the poster at painted, treat ready as settled |
| `restart(phone, tab, href, route?)` | | A new frame in the other layout where the old one was asked to be (`restartRoute`) |

Page keys pressed inside the frame (Alt+1…9, Alt+F, Escape and, in a
floating frame, the window keys and the Alt release) arrive as `VARIANT_KEY`
through `LiveFrame`'s `onKey`.

## Windows (`float/`)

Inside a floating frame `SplitLayout.tsx` renders `FloatingSplits` in place
of `TiledSplits` (a guarded `DEMO_MODE` seam): the same keyed
`[data-split-pane]` wrappers placed as windows. `geometry.ts` and
`float-store.ts` are pure (placement, cascade, snap zones, overview, tiles,
8-way resize, drag policy by page width, reconcile with Macro's panes, raise,
minimize, maximize, snap, arrange, show desktop, undo/redo of arrangements,
`restoreArrangement`, `fitPolicy`); `placement.ts` and `snap.ts` are pure
too (below); `pointer.ts` runs one gesture;
`motion.ts` moves windows with Web Animations, transform and opacity only,
at most 420 ms, a 120 ms fade under reduced motion; `float-chrome.tsx` is
the default title bar and resize zones, and `kitChrome(load)` swaps in a
kit's own title bar (the default export of `<kit>/window-chrome.tsx`, with
`FloatChromeProps`, listed in `../chromes.ts` and loaded lazily inside the
frame, the default bar showing until it arrives); `frame-surface.ts` makes the frame
transparent with the page element's `color-scheme` and copies the
`--kit-*` brand tokens; `float-bridge.ts` answers ops and reports.

| Op | Effect |
| --- | --- |
| `open { viewId, newWindow?, from? }`, `route { path, newWindow?, from? }` | Open a module or route in its window (raise it), or in a new one; `from` is the launcher entry's box in the frame's pixels, which the window flies out of |
| `native { view, from? }` | A kit view as a window, at its pane route (`native-window.ts`, `/wt-native/<view>` today) |
| `focus`, `minimize`, `restore`, `maximize`, `close { pane, from? }` | One window, by Macro's pane id |
| `snap { pane, zone }`, `arrange { mode }`, `overview { on }`, `desktop { on }`, `undo`, `redo` | Placement; each records `<kit>.window_arrange` |
| `restore-layout { windows, order?, focused }` | Put saved windows back by pane order, without motion or undo (`desk-layout.ts`) |

Placement and snapping are pure functions of pixel boxes on the desk:

- **Opening** (`placement.openRect`): a new window takes the next cascade
  step (28 px) when it would cover at most 35 % of another window's title
  strip; otherwise it shrinks (to 85, 72, 60 %), then takes the nearest
  free spot, and only as a last resort the least covering one, so a title
  bar is never fully hidden and the tenth window does not land on the first.
  When a snapped window leaves a free half or quarter beside it
  (`freeZoneFor`, the zones a drag could take too: `neighbourOffers`), a new
  window opens snapped there.
- **Maximized or free** (`OPEN_MAXIMIZED_BELOW`, 1100 px): decided by the
  desk (stage) width, the frame's floating root after the kit's rail, never
  the page's. A 1440 px laptop with a 236 px rail has a 1204 px desk and
  opens free windows; a 1280 px page has 1044 px and opens them maximized.
  `place` and `reconcile` both read the desk width, so a new window and a
  restored one agree.
- **Magnets** (`snap.magnetMove`, `magnetResize`): a dragged or resized
  window's edges pull to the desk inset and to the aligned or facing edges
  (8 px gap) of the other windows that show, within 12 px per axis, and a
  1 px guide line (`data-kit-float-guide="x|y"`, a static line) shows what
  it took. Only moved edges pull, never below the minimum size. Hold Ctrl or
  Cmd (or Shift or Alt when resizing) to move freely: that turns off every
  magnet and the neighbour zones; the desk's own edge zones still take a drop.
- **Zones**: the screen-edge zones are 24 px wide (64 px in corners). Next
  to a snapped window the free half or quarter takes a drag within 72 px of
  the shared edge (`neighbourZoneAt`, `dragZoneFor`); the 1024-1199 px
  policy maps quarters to halves. A drag only counts snapped windows as
  taking a zone (it may drop onto a free window); a new window also goes
  around free ones.
- **Arrange**: cascade uses `cascadeRects` (the only cascade; `openRect`
  gives each step); tile (`tileLayout`) fills rows
  of equal windows and falls back to the cascade when the rows would be
  shorter than the minimum height.

The report (`VARIANT_WINDOWS`) lists each window's pane, module
(`viewId`) or kit view (`native`), title, route, box as shares of the desk,
state, snap, stacking and the active one, once per animation frame on
change. Window chrome styles are scoped under `[data-kit-float]`.

## Shared pieces

| Module | What it gives a kit |
| --- | --- |
| `launcher.ts`, `macro-icon.tsx` | Modules from the report or `DEMO_NAV_ORDER` (`liveModules`), groups (`moduleGroups`, `DEMO_NAV_GROUPS`), Alt numbers, Macro's names and icons, window marks, what a press does (`launchAction`: open, raise, home), most recently used order, the phone's modules |
| `keys.ts` | Alt keys by `event.code`, the typing rule (`typingIn`), the window key table (`windowKeyOf`) |
| `demo-entry.tsx`, `window-title.ts` | The kit's own Demo button and the Alt+Shift+D answer (`openDemoGallery`); a window's name in the interface language |
| `window-open.ts`, `window-wait.ts` | The `<kit>.window_open` span from press to the frame reporting the window; waiting for a window the frame has not reported |
| `desk-layout.ts`, `native-window.ts` | A window desktop's saved windows, start route, `restore-layout` op, link layouts, the soft cap (`WINDOW_SOFT_CAP`, 8); kit view routes |
| `persist.ts`, `history.ts` | A validated, migrating `localStorage` store that never throws (`createKitStore`); undo and redo stacks |
| `brand.ts`, `brand-tokens.ts`, `assistant.tsx`, `process.ts` | What an applied Branding Studio kit lends (`--kit-*` tokens), the brand's house AI as an AI persona (Kira never in another brand's colours), the business process and its play-through |
| `data/` | `createKitBackend()`: tasks, notes, agenda over Macro's endpoints |
| `contract.ts` | The README headings and budgets the checks below use (`kitBudgets`, `KIT_BUDGET_OVERRIDES`) |

## Rules

- Demo builds only; the route opens with `?demo-tools` or the one kit a
  `?demo-ui=<id>` link named (`../access.ts`). The plain demo URL stays Macro.
- Genre, never a product: no other product's name, logo, icons, fonts,
  colour scheme, window controls, text, CSS or assets; the kit's name is
  invented. Nothing is fetched: inline SVG only, Inter or a Branding Studio
  font, no raster files.
- One CSS file per kit, every selector under `[data-kit='<kit>']` (page) or
  `[data-kit-float][data-kit='<kit>']` (window chrome in the frame); no
  `@import`, no remote `url()`.
- No `filter` or `backdrop-filter` on the frame or windows, and never move
  the frame in the document (that loads it again).
- An exit back to Macro is always reachable.
- The Demo button is always reachable. A kit that fills the corners sets
  `data-demo-trigger-hidden` (the corner button then steps aside) and draws
  its own: `<DemoEntry class="…" />` (`demo-entry.tsx`) in its own chrome (top
  line, rail, taskbar tray, the phone's bar or sheet), 44 px tall on touch
  (Lotse's nine-button phone bar makes it 40 px wide), tinted
  with the brand's highlight, never over a window or a dock. It opens the
  same large demo window as the corner button and shows only where the demo's
  controls exist (`demoShellVisible`). Alt+Shift+D works in every kit, also
  with the focus inside the Macro frame: the frame passes it on
  (`VariantDemoKey`, `frameKeyOf`) and `LiveFrame` answers it for every kit
  (`openDemoGallery`, a toggle: the focus stays in the frame while the
  controls are open, so the next press closes them; a press before the shell
  has mounted is held for 60 s and answered at mount, `ui/visibility.ts`); the
  frame itself never opens the controls. Plain
  Shift+D is not a demo key: Macro's task view uses it for "set due date".
- Colour: `--kit-accent` is the brand's lead colour (Kira's and Fintaro's are
  ink-dark in light mode), `--kit-highlight` / `--kit-on-highlight` its
  accent and the ink on it (Kira's gold, Fintaro's sky blue) and
  `--kit-focus` its focus colour (set only under a brand; the kit's ring is
  ink otherwise). Kits use the highlight for fills, tints and bars (the
  active window and tab, the selected item, badges, the Demo button), never
  as text on the paper, and keep modest areas: no large surface is tinted.
  The floating windows' chrome reads it as `--kit-float-hl` (`float.css`).
- Window titles go through `localWindowTitle` (`window-title.ts`), also in
  the floating frame's overview, so a German page never shows "Tasks".

## Checks

- **`../kits.test.ts`** (vitest, `--project demo`), for every registered
  variant and kit folder: a shell, kit and layout; the variant's name and
  hint in English and German; every message key the folder names in full
  (any `<namespace>.<key>` literal whose namespace is one of the locale's:
  `demoVariants.*`, `demo.*`, `nav.*`, …) in both; the README's `##`
  headings `KIT_README_HEADINGS` in order (Open it, Genre and ideas, Layout
  and motion, Launcher, Content, Brand and assistant, Phone and tablet,
  Keys, State, Measured, Map) and no `TODO(kit)`; every CSS selector under
  the kit's root (Warmthunder keeps `[data-wt-root]` and
  `[data-wt-native-window]`): the root's attribute matched whole, in the
  subject's compound or an ancestor's, not inside `:not()` or `:has()` and
  not followed by a sibling combinator; no `@import`, remote `url()`,
  `http(s)://` host other than `demo.invalid` and `www.w3.org` (the SVG
  namespace), raster file, or import from another kit's folder. This
  folder: every text it names in both languages, no kit imports, styles
  under `[data-kit-float]`.
- **`demo/scripts/kit-check.ts`** (bun, Playwright, on `smoke.ts`): opens
  `?demo-ui=<id>` in a fresh context and measures painted and ready from
  the frame's address, every visible `[data-kit-launch]` entry (`data-kind`
  `native` for a kit view) from the press to the frame reporting it in
  front, and a kit view's paint: from the press to its root drawn with
  content plus two animation frames. **A kit view's root carries
  `data-kit-view="<id>"`** wherever the kit draws it (the stage's view host
  in a tab layout, the window's root in the frame); a hidden host
  (`hidden`) or a parked window does not count. On a window desktop it
  opens mail, tasks, calendar and board first (heap `four`), runs a
  window-op pass on a window behind the front one (focus, minimize,
  restore, maximize, restore, snap left, overview on and off, show desktop
  on and off, each timed from the op to the frame's report showing it)
  with every `[data-split-pane]` wrapper, its first child and its content
  root tagged before and checked after (`remounts`), then opens windows up
  to eight (heap `eight`) and closes later ones again. In a tab or pane
  layout the heap point `four` is after four modules. It checks one live
  frame, none of Macro's navigation in it (`[data-ui="single-sidebar"]`,
  `[data-ui="sidebar-rail"]`, `[data-float-region="dock"] [data-mobile-dock-island]`;
  `macroNavInFrame` names the one found), nothing leaving the page and no
  page errors, and `--plain` checks the plain URL shows no kit. `--strict`
  also fails on a remounted window and, on the desktop, on a window op
  that showed no effect.

  ```sh
  cd apps/web
  bun src/demo/scripts/kit-check.ts http://localhost:3006/app/ --kit=warmthunder \
    --viewport=desktop|tablet|phone --locale=de|en --theme=light|dark \
    [--brand=kira] [--plain] --strict --budgets --out=<dir> --json=<file>
  ```

  `--budgets` (on a static build: `bunx vite build -c vite.config.ts --mode
  demo --base ./`, served by any static server) compares with
  `kitBudgets(kit)` in `contract.ts`: the floor `KIT_BUDGETS` (painted ≤
  3.5 s and ready ≤ 5 s from the frame's address, another module in front
  ≤ 0.8 s, a kit view painted ≤ 150 ms, an op on one window ≤ 100 ms, heap
  ≤ 220 MB with one window, ≤ 280 MB with four, ≤ 400 MB with eight) with
  the kit's entry in `KIT_BUDGET_OVERRIDES` on top. Overview and show
  desktop times are recorded, not budgeted. A kit's README records its
  numbers and overrides under Measured.

## Map

| File | Role |
| --- | --- |
| `kit-root.tsx` | `KitRoot`, breakpoints, viewport, theme, `KitLayout`, `KitShellProps`, `createSystemDark` |
| `live-frame.tsx`, `frame-engine.ts` | The one frame and what the page knows of it |
| `float/` | The window desktop inside the frame (`placement.ts` and `snap.ts` are its pure placement and magnet rules) |
| `launcher.ts`, `macro-icon.tsx`, `keys.ts` | Launcher model, Macro's icons, Alt keys |
| `window-open.ts`, `window-wait.ts`, `desk-layout.ts`, `native-window.ts` | Window open span and waits, saved desk, soft cap, kit view routes |
| `persist.ts`, `history.ts` | Kit state and undo |
| `brand.ts`, `brand-tokens.ts`, `assistant.tsx`, `process.ts` | Brand, persona, business process |
| `data/` | Macro as the backend |
| `contract.ts` | README headings, budgets and per-kit overrides |
| `*.test.ts(x)` | One test file per module |
