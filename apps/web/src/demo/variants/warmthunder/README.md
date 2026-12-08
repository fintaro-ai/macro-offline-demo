# Warmthunder: a UI kit on top of Macro

Warmthunder is an example of a different interface built on Macro: it takes
over Macro's navigation. Its launcher (the rail) lists every module Macro
pins, grouped. In `warmthunder` the modules open as windows on a calm
desktop (see Window desktop); in `warmthunder-tabs` a large stage shows one
tab, or two side by side (see Tabs and stage). A module's own
navigation (its folders, filters and lists) stays in the module's Macro side
panel inside the frame. It exists to show the two ways of building on Macro,
side by side, on the same data. Use it as a template for further variants.

Open it in a demo build:

- **Shareable link, no demo tools:** `http://localhost:3071/?demo-ui=warmthunder`.
  The installer reads `?demo-ui` once (`variants/ui-request.ts`), removes it,
  remembers the kit under the world prefix and moves the page to
  `#/variants/warmthunder`, so the address stays clean and a reload stays in
  the kit. `?demo-ui=macro` forgets it, and `?demo-reset` forgets it with the
  worlds. It combines with the other link parameters, e.g.
  `?demo-ui=warmthunder&demo-brand=kira&demo-locale=de` for Warmthunder in the
  Kira brand. **Tailor the demo → Link for the next visitor** builds it
  (**Interface**, or the ready-made **Warmthunder** link).
- **With the demo's tools:** `?demo-tools#/variants/warmthunder`, or **Demo
  controls → UI kit variants → Warmthunder**.
- **Two variants, one kit:** `warmthunder` and `warmthunder-tabs`
  (`?demo-ui=warmthunder-tabs`, `#/variants/warmthunder-tabs`, **Warmthunder
  (tabs)** in the panel) are the same kit in two layouts (`../shells.ts`):
  `warmthunder` is the window desktop (layout `windows`), `warmthunder-tabs`
  the tab layout (`tabs`). Phones get the tab layout's phone shell in both.
  Both share one saved state.

Without either the route sends the page home and the panel entry does not
exist (`variants/access.ts`: tools for every variant, a `?demo-ui` link for
the one it named); the gate check (`agent/e2e/gate.ts`, `--gate`) asserts
this for the plain page. Macro's own screens are unchanged either way.

## Brand and assistant

Warmthunder keeps its own name, layout, wallpapers and shapes. A Branding
Studio kit other than Original Macro lends it (`brand.ts` over the shared
`../kit/brand.ts`, read from the studio's active kit, so it follows a kit
switched while the kit is open):

- the mode's lead colour as the accent and the colour on it
  (`--accent`, `--accent-ink`),
- the kit's body and heading fonts (`--wt-font-body`, `--wt-font-heading`;
  the Warmthunder wordmark keeps its own type),
- the kit's mark in the rail's brand button,
- the floating windows' chrome on the desk: the kit root carries the brand
  as `--kit-accent`, `--kit-on-accent`, `--kit-font-body`,
  `--kit-font-heading` and `--kit-radius` (`../kit/brand-tokens.ts`), which
  the frame copies onto its own root (`../kit/float/frame-surface.ts`) for
  `float.css`: the active window's tint, the snap ghost, the window radius
  and the title font.

**Settings → Appearance → Follow the … brand** (`followBrand`, on by default)
turns it off; under Original Macro the switch is not shown and Warmthunder
looks as it always did.

The foot of the rail holds the kit's assistant: the brand's house AI
(`agent/persona`): Kira under the Kira kits, Fintaro under the Fintaro kits
and Fintaro, the demo's live agent, under every other kit. Its chip shows the
avatar, the name and the AI label (`assistant.tsx`); it never reads as a
person (the shared avatar and label are `../kit/assistant.tsx`, and Kira
never wears another brand's colours: the tokens are the applied kit's). The
chip opens a card beside the rail with the business process (`process.ts`
over `../kit/process.ts`): book an appointment (the Booking links tab),
write to the company (Mail), prepare the offer (Documents), send the
contract (Contracts). A step brings the module's window (or tab) to the
front and opens the step's route in the frame (`VARIANT_ROUTE`, held until
the frame's bridge is alive), so the process is played in the real Macro
screens (the same ones the main demo and its live agent use). The card is a
checklist: the step opened last is marked **Now**, and a step is ticked off
**Done** once the next one starts. **Play the whole process** (also in the
palette) lays the steps out one after another every 2.6 s
(`PROCESS_PLAY_MS`): on the desk the second step's window snaps right with
the first one's on the left, once the frame reports it
(`../kit/window-wait.ts`); any other press, Escape or **Stop** ends it. A
step whose part the demo settings hide is left out.
The palette finds the assistant and every step too ("vertrag", "booking",
the persona's name). Nothing here calls a model or the network.

## Two ways to build on Macro

| | Shell around Macro | Macro as the backend |
| --- | --- | --- |
| Tabs | **Live**: every module Macro pins (Home, Email, Chat, Calendar, Tasks, Documents, …), as the frame reports them | **Warmthunder views**: Task board, Notes, Agenda |
| What draws the content | The Macro app itself, in one same-origin frame | The kit's own components (`native-views.tsx`) |
| How it gets data | Like the app: the frame *is* the app | Macro's API: the endpoints the app calls (`../kit/data/macro-backend.ts`) |
| What you own | Navigation, stage, motion, commands | All of the UI; Macro owns the data |
| Cost | One app instance for every live tab; a switch presses the module in it | One component and a few requests |
| When to use | Re-skin or re-arrange Macro without rewriting its views | A focused surface of your own (a board, a widget, a kiosk) |

Both work on one world: a task ticked off on the board shows as done in the
live Tasks tab at once, and a task completed there moves on the board. Open
them side by side: in the tab layout Shift-click a tab, or use the split
button in the stage bar; on the desktop open both as windows.

## Window desktop (`warmthunder`)

On desktop and tablet (wider than 700 px) the page draws the launcher, the
wallpaper and one see-through live frame loaded with `?demo-layout=float`
(`shell.tsx`, layout `windows`). Inside it Macro's split panes are the
windows (`../kit/float/`): one frame for every window, so a window is a
Macro pane with all of Macro inside it. On a tablet every window fills the
desk (`fitPolicy` in `../kit/float/float-store.ts`, following the float
core's `DragPolicy`): from 1024 px a window may take a half instead (a drag
to an edge, a quarter becomes its side's half), below it every window is
maximized, and Maximize/Restore leaves the title bar. A window fitted that
way gets its free box (or its quarter, `fitSnap`) back at a desktop width.
The frame reports a fitted window's place before the fit as `unfit`, and
the page saves that, so opening the desk on a tablet never overwrites the
desktop arrangement. The title buttons get 44 px hit areas there (and under
a coarse pointer), 44 px apart so no area reaches over its neighbour, as do
the launcher's rows and buttons on a touch tablet.

- **Launcher marks** (`launcher.tsx`, `windowMarks` in `../kit/launcher.ts`,
  from the frame's `VARIANT_WINDOWS`): a bar beside the module whose window
  is in front, a dot while one of its windows shows, a ring while all of
  them are minimized, and a second dot for more than one window; the tooltip
  says how many. An **All windows** row (Alt+O) toggles the overview.
- **Pressing an entry** (`launchAction`): with no window it opens one, flying
  out of the entry (`from`, the entry's box in the frame's pixels); with a
  window behind or minimized it raises (restores) it; a second click on the
  window in front takes that window to the module's home route. Shift-click
  or a middle click opens another window. Alt+1…9 act on the entries by
  number the same way. A Warmthunder view (Task board, Notes, Agenda) opens
  as a window inside the frame too (the `native` op): each has its own
  Macro pane route, `/wt-native/board|notes|agenda` (`native-route.ts`,
  registered under `DEMO_MODE` in `componentRegistry.tsx` and
  `app-router-view.tsx`), and the frame draws it with `native-window.tsx`,
  reading the frame's own demo world and the page's tokens and colour
  scheme, read again on every change around the frame element (the frame
  surface's `kit:page-look` event: accent, font, brand). The frame loads that chunk once idle, so a board window paints
  without waiting for it.
- **Saved windows** (`../kit/desk-layout.ts`): the desk saves its windows
  (route, box as shares of the desk, state, snap, stacking, the active one)
  300 ms after each window report settles. The next load starts the frame
  at every window's route at once (`#/mail/~/tasks/~/wt-native/board`) and
  sends `restore-layout` after the frame's first `VARIANT_NAV`; the frame
  puts the boxes back by pane order, without motion or an undo step, and
  places windows without a box as new ones. Until the saved windows are
  back (or 4 s after the first report) nothing is saved over them.
  Crossing back from the phone width, or a frame that loads again, puts
  them back the same way (kit views at `/wt-native/<view>` on every path);
  crossing to the phone width saves the windows reported last at once. A
  link naming no window that can be routed keeps the saved ones.
- **Soft cap**: at 8 windows, opening one more asks to close the least
  recently used minimized window first (`DeskCapPrompt`: close it and open,
  open anyway, cancel); it takes focus on Close and open and hands it back
  to the launcher entry. With none minimized it opens anyway with a notice.
- **Empty desktop** (`DeskEmpty`): while no window shows (none open, or all
  minimized), a card with the assistant, a greeting and three starts: Mail
  (or the first module), the process's first step and the agenda.
- **Window keys** (one table, `windowKeyOf` in `../kit/keys.ts`, read by
  `keys.ts` and by `frame-nav.tsx`, which passes them on from inside the
  frame): Alt+` and Alt+Shift+` step a strip through the windows most
  recently used first (`recentWindows`, `CycleStrip`) while Alt is held;
  nothing in the frame moves until Alt is let go (on the page, or passed on
  by the frame as `cycle-end`), which focuses the chosen window once, so a
  minimized window stepped past stays minimized. Escape drops the strip. If
  the page loses focus mid-cycle the choice commits after 900 ms. Alt+← /
  Alt+→ snap the front window to a half, Alt+↑ maximizes
  (restores), Alt+↓ restores a placed window and minimizes a free one
  (`snapKeyAction`); Alt+M minimizes, Alt+W closes, Alt+O the overview,
  Alt+D shows the desktop, Alt+F (Focus) maximizes the front window until
  Escape. Escape ends the strip, then the overview, before the rest.
- **Palette** (`windowCommands` in `commands.ts`): next window, overview,
  show desktop, minimize, maximize, left and right half, close, the four
  arrangements (cascade, tile, halves, maximize all) and undo and redo of
  the window arrangement (⌘Z stays the page's history).
- **Following the front window**: the window desktop's front tab
  (`state.active`, saved for the phone width) follows the module of the
  window in front, and routes (process steps, the palette) open in that
  module's last window, or a new one.
- **Span** `warmthunder.window_open` (`../kit/window-open.ts`): from a
  launcher press or key until the frame reports the module's window active
  and not minimized (a new window only once its own pane is in front), or
  5 s (`timeout`); a kit view's window counts once the frame reports it
  (`native`). Attributes: `window.view`, `window.kind` (`macro` |
  `native`), `window.from` (`launcher` | `key` | `process`),
  `window.outcome` (`opened`, `focused`, `restored`, `timeout`, `replaced`,
  `gone`) and `window.count`. A press on the window in front already (the
  frame reports nothing then) records at once. Ids and
  counts only. The span's `traceparent` rides in the `VARIANT_WINDOW`
  envelope (`trace`, never in the op), and the frame continues it as
  `warmthunder.window_paint` (`window.op`, `../kit/float/float-bridge.ts`)
  until it has painted the change, so a slow open splits into page and
  frame time.
- **Resizing**: the desk does not animate its left edge when Focus or the
  rail changes its width (it holds every window's frame, which would
  re-lay out each window on every animation frame); it changes size once.

## Tabs and stage (`warmthunder-tabs`)

- **Launcher** (`launcher.tsx`): the brand button (collapses the rail to icons;
  below 1200 px it is collapsed anyway), **Search** and **New** (Macro's own
  command menu and New menu, in the frame, which comes to the front first),
  then the tabs. The live tabs are the modules the frame's `FrameNavBridge`
  reports (`VARIANT_NAV`: the single sidebar's pins, minus what the account
  or the demo settings hide), in that order and grouped as the demo groups
  its navigation (`DEMO_NAV_GROUPS` in `demo/nav-order.ts`: Home, then
  communication, planning, work, customers, more). The modules scroll; the
  Warmthunder views stay pinned below them, and the tab in front scrolls
  into view. Under 1000 px of height a pointer gets denser rows (touch keeps
  its larger ones), so at 1440x900 only the last module group needs the
  scroll. Until the first report the rail shows `DEMO_NAV_ORDER` without
  what `demoNavShown` hides, so it paints at once. Names and icons are
  Macro's (`SIDEBAR_NEXT_NAV_ITEMS`) on Warmthunder's colours (`LIVE_STYLE`
  in `catalog.ts`). Unread counts show as pills, as Macro's rows show them: an ongoing call
  on Chat shows Macro's call icon instead, Calendar the next meeting's time; the first nine tabs open
  with Alt+1…9 (`keys.ts`; while a text field or editor has focus the Alt
  keys and ⌘Z stay the field's, as in the frame).
- **Pressing a tab**: a click brings it to the front; a second click on the
  module in front takes it to its home route; Shift-click opens it beside (a
  live tab beside a live one is Macro's own split inside the frame; every
  other pair stands side by side on the stage; Shift-click on the tab beside
  closes the split). Resting the pointer on a module for 120 ms loads its
  code (`VARIANT_VIEW` with `preload`).
- **Stage** (`stage.ts`, `pane-frame.tsx`): one pane, or two from 1024 px (a
  live tab with a native one, or two native ones: there is one frame). Each
  pane has a bar with the tab's name, its kind, the frame's route and its
  actions: open beside (a menu of the tabs that may), Focus (Alt+F; the rail
  steps aside, Escape leaves) and close the split. The bars mount once and
  read their tabs where they render (`StageBars`), so a swap or a new split
  relabels them in place. With focus depth on, a
  veil dims the pane out of focus; a click on it focuses that pane.
- **One frame**: the stage keeps exactly one live frame in one place in the
  document for the whole session. It moves between the panes' grid areas and
  is hidden (`visibility: hidden`, `inert`) when no live tab shows; nothing
  re-parents, filters or transforms it, since either would load or composite
  it again. Native views stay mounted once shown. Once the frame is ready,
  every other module's code loads at idle, one per idle callback, so a first
  switch is as quick as a later one.
- **Switching**: a tab press posts `VARIANT_VIEW`, held until the frame's
  first `VARIANT_NAV` (the latest press wins). The span
  `warmthunder.tab_switch` (`tab.id`, `tab.kind`, `tab.from`,
  `tab.outcome`) runs from the press to the frame reporting the module, or
  ends after 5 s with `timeout`; a native view or the module the frame shows
  already ends it at once (`native`, `cached`). When the frame moves to
  another module by itself (Macro's command menu, a link), the stage follows.
- **State** (`state.ts` over `../kit/persist.ts`, `localStorage` under
  `macro-demo:world:variant-warmthunder`, schema `…/v3`): the collapsed
  rail, the wallpaper and the settings, shared by both layouts, and each
  layout's own arrangement: the tab layout's tab in front and the one
  beside it; the window desktop's front tab (for the phone width) and its
  windows (`DeskLayout`, see Saved windows). Switching layout never moves
  the other's. The world prefix keeps it through `?demo-locale` and
  `?demo-start` and clears it with `?demo-reset`; a save under the old key
  (`macro-demo-variant-warmthunder`, which every boot parameter wiped) is
  read once and removed. A `…/v2` save (one arrangement for both) gives
  both layouts its tabs and the desk its tab in front as window 0 and the
  tab beside it as window 1, snapped left and right. A `…/v1` save of the
  old window desktop keeps its introduction mark, settings, wallpaper, front
  window and the front space's windows with their free boxes. Undo and redo
  (⌘Z, ⇧⌘Z, `../kit/history.ts`) cover the arrangement (split, rail,
  wallpaper, settings, reset), not tab switches or windows (the frame keeps
  its own window undo); History lists both.

### Shell around Macro (`../kit/live-frame.tsx`)

The live frame is the app at a route, framed:
`liveFrameUrl('warmthunder', '/mail', { phone })` gives this page's address with
`?demo-variant-frame=warmthunder&demo-clean=1&demo-chrome=none` (plus
`&demo-frame=phone` on a phone) and `#/mail`. The frame:

- boots without demo chrome and joins the variant bridge
  (`variants/frame-env.ts`, `startVariantBridge`): every write in the frame
  or in the page reaches the other;
- draws none of Macro's navigation chrome (`?demo-chrome=none`,
  `demoFrameChromeless` in `mode.ts`): no single sidebar, rail or phone dock,
  and the content card fills the frame. Two guarded lines in `Layout.tsx` and
  one in `SplitLayout.tsx` do it, inert outside a framed demo with the
  parameter;
- mounts `FrameNavBridge` (`variants/frame-nav.tsx`) where the sidebar sat: it
  reports the modules the sidebar would list, the one shown and their unread
  state with the rows' marks (Chat's ongoing call, Calendar's next meeting:
  `VARIANT_NAV`), presses a module as its sidebar row would
  (`VARIANT_VIEW`; Shift with `split`, `preload` on hover; the module already
  shown opens its home route, in the active split only when there are
  several), opens Macro's command menu or New menu (`VARIANT_COMMAND`), and
  forwards Alt+1…9, Alt+F, Escape and, in a floating frame, the window keys
  pressed inside it (`VARIANT_KEY`; Alt+F
  is the page's here, not Macro's favorite key; Alt keys typed into a field
  or editor stay there, since Option+digit types `[`, `|`, `{` on a German
  Mac);
- says when its first view has drawn (`VARIANT_PAINTED`; the poster fades and
  the frame shows itself then) and when the demo backend has gone quiet as
  well (`FRAME_READY`; `variants/frame-readiness.ts`, files the route warm-up
  prefetches do not hold it back), and reports the route it shows
  (`VARIANT_LOCATION`, shown in the stage bar; in the window desktop the
  front window's); the shell opens routes in it with `VARIANT_ROUTE` (in
  the window desktop, in the front window). The whole message table is in
  `variants/frame-messages.ts`. Messages are taken only from the frame's own
  window.

`LiveFrame` takes `onPainted`, `onReady`, `onNav`, `onKey` and `onLocation`,
and hands `connect` a function that posts any of those messages to the
frame. The span `warmthunder.frame_boot` (`frame.route`, `frame.phone`,
`frame.cause`: `start`, or `layout` after crossing the phone width) runs
from the address set to ready, with an event and `frame.painted_ms` at the
first paint.

Measured on a static build at 1440x900, cold, 13 runs (DE/EN, brands,
tablet, phone): painted 2.2–3.1 s after the address was set, the mail list
3.1–4.1 s, ready 3.4–4.5 s (it was 9.5–10.6 s with the window desktop).
Painted stays above 1.5 s because the frame parses and starts the whole
app bundle a second time (from the HTTP cache) before Macro draws its first
view. Tab switches show the first change in the frame after 15–755 ms,
never the poster. The JS heap after visiting every module is about 181 MB,
against 158 MB for plain Macro over the same views: the page itself runs
the app bundle and its own copy of the world (for the kit's views and the
bridge), about 45 MB with no frame. Macro's own split inside the frame
mounts a second pane (about 280 MB).

Before the frame starts, the page writes its world to storage
(`getDemoStore().flush()`), so the frame loads what the page shows. It starts
at the live tab of the saved arrangement (else the first module) and takes
the phone layout on a phone-sized page (see Tablet and phone). A frame that has
drawn nothing after 12 s loads once more; one that never says it is ready is
shown after 20 s. A frame whose document goes (`pagehide`) is marked not
ready again (`onReload`): its poster returns, a pending switch ends with
`reload`, and the stage's live tab is pressed again once the bridge is back.

### Macro as the backend (`../kit/data/`)

`createMacroBackend(transport)` is the kit's whole data layer: list tasks, tick
one off, list and create notes, read the agenda. It is shared by every kit
(`createKitBackend()` in `../kit/data/kit-backend.ts` gives the HTTP one) and
knows nothing of Warmthunder's look. `httpTransport()` posts to the app's service hosts
(`SERVER_HOSTS`), signed in by the session cookie as the SDK is; in the offline
demo the demo network answers the same URLs from the handlers the app's own
requests reach, so nothing leaves the browser. Tests pass a stand-in transport
(`../kit/data/macro-backend.test.ts`).

When Macro's data changes elsewhere (the live frame, another browser tab), the
bridge's
`onApplied` bumps a revision and the native views read again
(`createMacroRead` in `native-views.tsx`). A kit view drawn as a window in the
frame (`native-window.tsx`) reads the frame's own demo world instead: every
write to the frame's demo store reads it again (debounced 120 ms).

## Introduction and focus

When the kit opens fresh in a browser, an introduction ("Einstieg") runs on
the real tabs: a calm start, the rail, the first four live tabs one by one
(each really pressed in the frame and timed from the frame showing it,
`INTRO_TAB_MS`), a native view (the Task board), and a last card that offers
the split: **Show split** ends the introduction with Tasks (or the first
module) and the Task board side by side, **Start** ends it as it is. Steps
move on by themselves (`INTRO_CALM_MS`, `INTRO_RAIL_MS`, `INTRO_TAB_MS`,
`INTRO_NATIVE_MS`); the card has Next and Skip, Escape skips, and a tab press
or any change of arrangement takes over. The introduction saves nothing of
its own: the stage shows `introView(…)` instead of the arrangement while it
runs, and only marks it seen (`introSeen`) when it ends; the frame then goes
back to the arrangement's live tab. Undo and Reset keep that mark;
**Settings → Focus → Show the introduction again** or the palette command
**Show the introduction** runs it again.

On the window desktop the introduction opens real windows instead
(`deskIntroSteps`): a calm desktop (any window shown is minimized quietly),
the launcher's groups come in, Mail flies in from its entry, Calendar snaps
right while Mail moves left, the Task board flies in, a short overview, and
a last card: **Keep these windows** ends it and saves them as the desk,
**Start empty** minimizes them into the launcher first. Mail and Calendar
fall back to the first modules the demo lists. Below 1024 px, where a
tablet fills the desk with each window, Calendar opens as a plain window
step, and the play-through snaps nothing beside. A window step's clock starts
once the frame reports that window (`INTRO_WINDOW_WAIT_MS`, 5 s at most);
Skip, Escape or any launcher press ends it and keeps the windows. Crossing
the phone width ends a running introduction.

Focus depth: with two panes side by side, the one out of focus steps back
under a veil (`paneDepth` in `stage.ts`); a click on it focuses it. Nothing
filters the live frame. With reduced motion (the system's or the kit's
setting) everything switches at once. The settings:

| Setting | Default | What it does |
| --- | --- | --- |
| Dim the pane out of focus (`focusBlur`, Focus) | on | The veil above |
| Follow the brand (`followBrand`, Appearance) | on | An applied kit's colour, fonts and mark (see Brand and assistant) |
| Build the rail step by step (`introReveal`, Focus) | on | Off: the introduction starts with every tab in the rail and walks the light through them |

Link parameters (before the hash, or in the hash's query), read by
`readIntroLink` in `intro.ts`:

| Parameter | Effect |
| --- | --- |
| `wt-intro=1` / `wt-intro=0` | Run the introduction on this load / never on this load |
| `wt-reveal=1\|0` | Writes `introReveal` into the kit's settings |
| `wt-focus=1\|0` | Writes `focusBlur` into the kit's settings |
| `wt-tab=<id>` | Puts that tab in front (a module's nav id such as `tasks`, or `board`, `notes`, `agenda`); on the window desktop, its window (added when missing) |
| `wt-split=<id>` | Puts that tab beside it (dropped when both are live); on the window desktop, its window snapped right with the front one snapped left |
| `wt-windows=<id>,<id>,…` | Window desktop: opens these windows (at most 8), the first in front |
| `wt-layout=free\|halves\|quarters\|max` | Window desktop: lays them out (halves snap the first two, quarters the first four into corners, max maximizes all) |

The arrangement a link sets is saved into the layout it opens. Examples:
`?demo-tools&wt-intro=0&wt-tab=tasks&wt-split=board#/variants/warmthunder-tabs`,
`?demo-tools&wt-intro=0&wt-windows=mail,calendar,board&wt-layout=halves#/variants/warmthunder`.
Under automation (`navigator.webdriver`) the introduction does not start by
itself; `wt-intro=1` starts it there too. The demo-wide focus mode
(`?demo-focus`, `demo/focus`) also reaches the kit, for the load only and
below any `wt-*` parameter (`introFromFocusMode`): `focus` and `stage` turn
the depth on, `reveal` builds the rail up step by step, `classic` and `quiet`
leave the kit's settings as they are.

## Tablet and phone

`railMode` in `stage.ts` picks the navigation by width:

- **Desktop (1200 px and wider):** the full rail; its brand collapses it to
  icons (saved, undoable).
- **Tablet (701–1199 px):** the rail shows icons only. Its brand lays the
  full rail over the stage behind a scrim (`overlay`, not saved); a tab,
  Search, New, a system button, the scrim or Escape closes it. Two panes
  stand side by side only from 1024 px on (`SPLIT_MIN_WIDTH`). The frame
  keeps Macro's desktop layout.
- **Phone (700 px and narrower):** no rail and no stage bar: Macro's mobile
  header inside the frame names the view, so there is one header. The stage
  runs from the top safe area (`--safe-top`) to the tab bar, 8 px above it.
  The tab bar (`tab-bar.tsx`, 64 px plus `--safe-bottom`) holds the first
  four of Home, Mail, Chat, Tasks and Calendar the frame lists
  (`phoneTabs`), then **Windows** with how many are open; every target is at
  least 44 px. Windows opens a sheet (a modal `<dialog>`: dragging its handle
  down past 96 px or flicking it, the backdrop, Escape and Android's Back
  close it, a shorter drag snaps back, focus returns to Windows) with the
  open windows as cards (the modules and kit views opened on the phone, the
  one showing first, at most 8; every way a tab comes forward adds it, the
  assistant's steps included; a tap shows one, its × closes it and closing
  the one showing shows the next; a lone card has no ×), then Search and New, every tab in its
  group, the assistant, Settings, History and the way out. Search there is Macro's
  mobile search, New Macro's create menu, both in the frame
  (`VARIANT_COMMAND`). Phones get no split, no Focus and no swipe; the demo
  controls island is hidden (`data-demo-trigger-hidden`), since the sheet has
  the exit.

The frame loads with `demo-frame=phone` on a phone (Macro's phone layout,
touch). Crossing 700 px loads a new frame once, in the other layout, at the
route the old one showed (`restartFrame`, a keyed `<Show>` around
`LiveFrame`; `warmthunder.frame_boot` carries `frame.cause=layout`); resizes
on either side of 700 px keep the frame. While a tab switch or a route is
still in flight (sent or held, not yet reported), the new frame starts where
it was asked to go instead (`restartRoute` in `../kit/frame-engine.ts`), so
a rotation right after a tap keeps the tap. Back at the desk width, the
saved desk comes back with the module the phone showed in front
(`withFront`).

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: state, the arrangement the frame follows, actions, keyboard, render (on `KitRoot`) |
| `../kit/live-frame.tsx`, `../kit/frame-engine.ts`, `../kit/kit-root.tsx` | Shared with every kit: the live frame, what the page knows of it (held messages, the switch span, idle preload, reload, the 700 px restart, a floating frame's window ops and report) and the root element |
| `../kit/float/` | Shared window desktop inside the frame (`?demo-layout=float`): geometry, window store with undo, pointer gestures (drag, resize, snap), motion, title bar and resize zones, frame surface, window bridge |
| `launcher.tsx` | The launcher (rail): brand, Search, New, the overview row, grouped entries with unread, window marks and preload, assistant and system buttons; a tablet's overlay |
| `desk.tsx` | The window desktop's page parts: empty-desktop card, poster, the soft cap's question, window strip |
| `native-route.ts`, `native-window.tsx`, `native-views.css` | The kit views' pane routes (`/wt-native/<view>`, registered in demo builds) and their idle preload; the view as a window in the frame; the views' styles on the page and in the frame |
| `../kit/desk-layout.ts`, `../kit/native-window.ts` | Shared with every kit: a window desktop's saved windows, start route, `restore-layout` op, link layouts and soft cap; native window routes |
| `../kit/launcher.ts`, `../kit/macro-icon.tsx` | Shared with every kit: the launcher's modules, groups and numbers, window marks, what a press does, most recently used order; Macro's nav icon |
| `../kit/keys.ts`, `../kit/window-open.ts` | Shared with every kit: Alt keys by position and the typing rule; the `<kit>.window_open` span |
| `tab-bar.tsx` | The phone's tab bar and Windows sheet (open windows as cards) |
| `pane-frame.tsx` | The panes' stage bars: name, kind, route, split menu, Focus, close split |
| `keys.ts` | The shell's page keys (window keys on the desktop), what a snap key does, and the keys it leaves to a field being typed in |
| `tabs.ts` | The tabs from the frame's report (or the demo order), their groups, numbers and looks, the phone's tab bar (`phoneTabs`) |
| `stage.ts` | Pure placement: rail mode, which tabs may split, the panes and where the frame goes, picking a tab, the pane depth |
| `native-views.tsx` | Task board, Notes and Agenda over `MacroBackend` |
| `dialogs.tsx` | Settings, History and the command palette |
| `intro.ts`, `intro-card.tsx` | The introduction's steps, view, link and start rule; its caption card |
| `state.ts`, `../kit/persist.ts`, `../kit/history.ts` | Persisted kit state per layout (`localStorage`, v2 and v1 migration) on the shared kit store; undo and redo |
| `commands.ts` | Command matching for the palette (DE and EN keywords), the window commands |
| `brand.ts`, `../kit/brand.ts`, `../kit/brand-tokens.ts` | What an applied brand kit lends the kit (and its `--kit-*` tokens), and which house AI is its assistant |
| `assistant.tsx`, `process.ts`, `../kit/assistant.tsx`, `../kit/process.ts`, `../kit/window-wait.ts` | The assistant's chip and checklist card; the business process steps, their modules and routes, progress and the play-through; waiting for a window the frame has not reported |
| `catalog.ts` | Native tabs, module colours, wallpapers, motion presets, accents, settings |
| `icons.tsx`, `landscape.tsx` | Inline SVG icons and wallpapers (no assets, no requests) |
| `warmthunder.css` | The page's styles, scoped under `[data-wt-root]`, classes prefixed `wt-` (the kit views' are in `native-views.css`) |
| `../kit/data/` | `MacroBackend`, its HTTP transport and `createKitBackend` |
| `kit.test.ts`, `tabs.test.ts`, `../kit/data/macro-backend.test.ts` | Unit tests for the stage, state per layout and migration, commands, tabs and groups, and the data adapter |
| `../kit/persist.test.ts`, `../kit/history.test.ts`, `../kit/desk-layout.test.ts`, `../kit/native-window.test.ts` | The kit store, undo and redo, saved windows (reading, report, route, restore op, match, link layouts, cap), native window routes |
| `../kit/frame-engine.test.ts`, `../shells.test.ts` | The frame engine (holding, switches, preload, reload, restart, `restartRoute`, window ops and reports); a shell for every registered variant |
| `desk-shell.test.tsx` | The whole shell on the window desktop over a stand-in frame: open, raise, home, Shift-click, Alt+n, marks, kit views as windows, saved windows put back and saved (also after a reload, across the phone width and against an unroutable link), link layouts, the soft cap and its focus, the window cycle committing on Alt release (page or frame) or blur, Focus, the introduction on windows, the phone module in front after a restart |
| `native-window.test.tsx`, `../kit/float/frame-surface.test.ts` | A kit view's window following the page's accent; the floating frame's surface and scheme |
| `launcher.test.tsx`, `desk.test.tsx`, `keys.test.ts` | The launcher: the pinned kit views, click, Shift-click, middle click, window marks, overview row, preload on rest, reveal, collapse; the desktop's parts; the page and window keys |
| `../kit/launcher.test.ts`, `../kit/window-open.test.ts` | Groups and numbers, window marks, presses, most recently used order; the window-open span's outcomes |
| `intro.test.ts`, `intro-card.test.tsx` | The introduction's sequence (tabs and desk), view, link and start rule, the focus option's state; the card's buttons |
| `../kit/process.test.ts`, `../kit/window-wait.test.ts`, `../kit/float/float-store.test.ts` | Process progress and play-through; window waits; the float store, `fitPolicy` included |
| `brand.test.ts`, `assistant.test.tsx` | The brand mapping per kit and mode, the persona per kit, the process steps; the assistant's chip and card |
| `../ui-request.test.ts` | `?demo-ui`: reading, removing and remembering it, and the access rule |

Text is in `src/lib/i18n/locales/en/demo-variants.ts` (German in `de.ts`).

## Add another variant

1. Register it in `variants/registry.ts`:

   ```ts
   export const VARIANTS: readonly VariantInfo[] = [
     // … warmthunder, warmthunder-tabs
     {
       id: 'focus',
       nameKey: 'demoVariants.panelFocus',
       hintKey: 'demoVariants.panelFocusHint',
     },
   ];
   ```

2. Name its shell, kit and layout in `variants/shells.ts` (the route draws it
   with `<Dynamic>`; `variant-shell.tsx` needs no change):

   ```ts
   focus: { kit: 'focus', layout: 'pane', component: FocusShell },
   ```

   The shell gets `KitShellProps` (`variant`, `kit`, `layout`, `onExit`) and
   draws `KitRoot` (`../kit/kit-root.tsx`) as its root.

3. Embed Macro where you want the app itself (shell around Macro): one
   `LiveFrame` driven by a frame engine.

   ```tsx
   import { createFrameEngine } from '../kit/frame-engine';
   import { LiveFrame } from '../kit/live-frame';

   const frame = createFrameEngine({
     spanPrefix: 'focus',
     startAt: 'mail',
     route: '/mail',
     phone: isMobile(),
     isLive: (id) => id !== 'today',
     kindOf: (id) => (id === 'today' ? 'native' : 'live'),
     liveIds: () => frame.state.nav?.items.map((item) => item.id) ?? [],
   });

   <Show when={frame.start()} keyed>
     {(start) => (
       <LiveFrame
         kit={props.kit}
         spanPrefix="focus"
         name={t('demoVariants.focusInbox')}
         route={start.route}
         phone={start.phone}
         cause={start.cause}
         ready={frame.state.ready}
         onPainted={frame.painted}
         onReady={frame.ready}
         onReload={frame.reload}
         onLocation={frame.location}
         onNav={frame.nav}
         connect={frame.connect}
       />
     )}
   </Show>
   ```

   Keep one frame for the whole session and drive it through the engine
   (`frame.show(id)`, `frame.command('search')`); never re-parent it.

4. Use Macro as the backend where you draw your own UI:

   ```tsx
   import { createKitBackend } from '../kit/data/kit-backend';

   const backend = createKitBackend();
   const tasks = await backend.listTasks();
   await backend.setTaskDone(tasks[0].id, true);
   ```

   Keep views current with the bridge:

   ```ts
   const bridge = startVariantBridge(getDemoStore());
   bridge.onApplied(() => setRevision((n) => n + 1));
   onCleanup(bridge.stop);
   ```

5. Put text in `demoVariants` (English in `en/demo-variants.ts`, German in
   `de.ts`, then `bun run i18n:status`), scope styles under your own root
   attribute, load nothing from outside the page, and give the variant a
   compact phone layout. The demo controls island sits in the bottom-left
   corner: leave it room, or mark the root `data-demo-trigger-hidden` where
   there is none (Warmthunder does on phones) and give the variant an exit.

## Rules

- Demo builds only, with `?demo-tools` or a `?demo-ui` link; the normal demo
  stays macro main.
- No requests outside the page: icons and wallpapers are inline SVG, no fonts
  or images are fetched.
- No third-party names or marks in the interface; the kit is called
  Warmthunder. Ideas from public AI-workspace desktops are fine, never
  another company's name, logo, wordmark, text, CSS or assets. The only
  marks it shows besides its own are the demo's brand kits'.
