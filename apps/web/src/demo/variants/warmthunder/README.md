# Warmthunder: a UI kit on top of Macro

Warmthunder is an example of a different interface built on Macro: it takes
over Macro's navigation. Its launcher (the rail) lists every module Macro
pins, grouped. It is offered as two variants of one kit (`../shells.ts`):
`warmthunder`, a calm desktop where Macro's modules open as windows (layout
`windows`), and `warmthunder-tabs`, a large stage that shows one tab, or two
side by side (layout `tabs`). Phones get the tab layout's phone shell in
both. A module's own navigation (its folders, filters and lists) stays in
the module's Macro side panel inside the frame. It shows the two ways of
building on Macro side by side, on the same data. The shared API every kit
builds on is in `../kit/README.md`.

## Open it

- **Shareable link, no demo tools:** `http://localhost:3071/?demo-ui=warmthunder`
  (the window desktop) or `?demo-ui=warmthunder-tabs` (the tabs). The
  installer reads `?demo-ui` once (`variants/ui-request.ts`), removes it,
  remembers the kit under the world prefix and moves the page to
  `#/variants/<id>`, so the address stays clean and a reload stays in the
  kit. `?demo-ui=macro` forgets it, and `?demo-reset` forgets it with the
  worlds. It combines with the other link parameters, e.g.
  `?demo-ui=warmthunder&demo-brand=kira&demo-locale=de` for Warmthunder in the
  Kira brand. **Tailor the demo → Link for the next visitor** builds it
  (**Interface**, or the ready-made **Warmthunder** link).
- **With the demo's tools:** `?demo-tools#/variants/warmthunder` or
  `#/variants/warmthunder-tabs`, or **Demo controls → UI kit variants →
  Warmthunder** / **Warmthunder (tabs)**.

Without either the route sends the page home and the panel entry does not
exist (`variants/access.ts`: tools for every variant, a `?demo-ui` link for
the one it named); the gate check (`agent/e2e/gate.ts`, `--gate`) asserts
this for the plain page. Macro's own screens are unchanged either way.

## Genre and ideas

The genre is a calm desktop workspace: a launcher down the left, a
landscape wallpaper, and the work in windows that fly out of the launcher,
snap to halves and stack, with an assistant that walks a business process
through them. The ideas come from public AI-workspace desktops: a launcher
with running-window marks, windows that fly from and back into their entry,
a desktop that is calm when empty, a strip to cycle windows while Alt is
held, and an overview of every window.

Not taken: any other product's name, logo, wordmark, icons, fonts, colour
scheme, window controls, measurements, text, CSS or assets. The name is
invented, the icons and wallpapers are drawn for the kit as inline SVG
(`icons.tsx`, `landscape.tsx`), the type is Inter (or an applied Branding
Studio kit's fonts), and the window title bar is the shared kit chrome
(`../kit/float/float-chrome.tsx`). Nothing is loaded from outside the page.

## Layout and motion

**Window desktop (`warmthunder`).** On desktop and tablet (wider than
700 px) the page draws the launcher, the wallpaper and one see-through live
frame loaded with `?demo-layout=float` (`shell.tsx`). Inside it Macro's
split panes are the windows (`../kit/float/`): one frame for every window,
so a window is a Macro pane with all of Macro inside it.

- **Opening:** a new window flies out of its launcher entry (`from`, the
  entry's box in the frame's pixels); below 1100 px of desk width (the stage
  beside the rail, not the page: a 1440 px laptop has a 1204 px desk and
  opens free windows) it opens maximized. Minimize flies into the entry,
  restore back out; maximize,
  snap, arrange and undo move by FLIP; close drops away. Everything moves by
  transform and opacity only (`../kit/float/motion.ts`); with reduced motion
  (the system's or the kit's setting, `data-reduced-motion` on the root)
  everything is a 120 ms fade.
- **Placement and snapping:** a new window opens at the next cascade step
  unless that would hide most of another window's title bar; then it
  shrinks or takes the nearest free spot, and beside a snapped window it
  opens snapped in the free half or quarter. A dragged or resized window's
  edges pull to the desk edges and to other windows' edges within 12 px,
  with a thin guide line; Ctrl or Cmd moves freely. A drag near a snapped
  window's free side offers the half or quarter next to it. All rules are
  pure functions (`../kit/float/placement.ts`, `snap.ts`).
- **Soft cap:** at 8 windows, opening one more asks to close the least
  recently used minimized window first (`DeskCapPrompt`: close it and open,
  open anyway, cancel); it takes focus on Close and open and hands it back
  to the launcher entry. With none minimized it opens anyway with a notice.
- **Empty desktop** (`DeskEmpty`): while no window shows (none open, or all
  minimized), a card with the assistant, a greeting and three starts: Mail
  (or the first module), the process's first step and the agenda.
- **Following the front window:** the window desktop's front tab
  (`state.active`, saved for the phone width) follows the module of the
  window in front, and routes (process steps, the palette) open in that
  module's last window, or a new one.
- **Resizing the page:** the desk does not animate its left edge when Focus
  or the rail changes its width (it holds every window's frame, which would
  re-lay out each window on every animation frame); it changes size once.

**Tabs and stage (`warmthunder-tabs`).**

- **Stage** (`stage.ts`, `pane-frame.tsx`): one pane, or two from 1024 px (a
  live tab with a native one, or two native ones: there is one frame). Each
  pane has a bar with the tab's name, its kind, the frame's route and its
  actions: open beside (a menu of the tabs that may), Focus (Alt+F; the rail
  steps aside, Escape leaves) and close the split. The bars mount once and
  read their tabs where they render (`StageBars`), so a swap or a new split
  relabels them in place.
- **One frame:** the stage keeps exactly one live frame in one place in the
  document for the whole session. It moves between the panes' grid areas and
  is hidden (`visibility: hidden`, `inert`) when no live tab shows; nothing
  re-parents, filters or transforms it, since either would load or composite
  it again. Native views stay mounted once shown.
- **Focus depth:** with two panes side by side, the one out of focus steps
  back under a veil (`paneDepth` in `stage.ts`); a click on it focuses it.
  Nothing filters the live frame.

## Launcher

`launcher.tsx`, over `../kit/launcher.ts`: the brand button (collapses the
rail to icons; below 1200 px it is collapsed anyway), **Search** and **New**
(Macro's own command menu and New menu, in the frame, which comes to the
front first), on the window desktop an **All windows** row (Alt+O, the
overview), then the entries. The live entries are the modules the frame's
`FrameNavBridge` reports (`VARIANT_NAV`: the single sidebar's pins, minus
what the account or the demo settings hide), in that order and grouped as
the demo groups its navigation (`DEMO_NAV_GROUPS` in `demo/nav-order.ts`:
Home, then communication, planning, work, customers, more). The modules
scroll (a list that scrolls fades out at its bottom edge until it is
scrolled to the end, `wt-fade-end`); the Warmthunder views (Task board,
Notes, Agenda) stay pinned below them, and the entry in front scrolls into view. Under 1000 px of height a
pointer gets denser rows (touch keeps its larger ones), so at 1440x900 only
the last module group needs the scroll. Until the first report the rail
shows `DEMO_NAV_ORDER` without what `demoNavShown` hides, so it paints at
once. Names and icons are Macro's (`SIDEBAR_NEXT_NAV_ITEMS`) on
Warmthunder's colours (`LIVE_STYLE` in `catalog.ts`). Unread counts show as
pills, as Macro's rows show them: an ongoing call on Chat shows Macro's call
icon instead, Calendar the next meeting's time. Every entry carries
`data-kit-launch=<id>` and `data-kind` (`live` or `native`), as do the
phone tab bar's tabs.

- **Window marks** (window desktop, `windowMarks`, from the frame's
  `VARIANT_WINDOWS`): a bar beside the module whose window is in front, a
  dot while one of its windows shows, a ring while all of them are
  minimized, and a second dot for more than one window; the tooltip says
  how many.
- **Pressing an entry on the desktop** (`launchAction`): with no window it
  opens one; with a window behind or minimized it raises (restores) it; a
  second click on the window in front takes that window to the module's
  home route. Shift-click or a middle click opens another window. A
  Warmthunder view opens as a window inside the frame too (see Content).
- **Pressing a tab** (tabs): a click brings it to the front; a second click
  on the module in front takes it to its home route; Shift-click opens it
  beside (a live tab beside a live one is Macro's own split inside the
  frame; every other pair stands side by side on the stage; Shift-click on
  the tab beside closes the split).
- **Preload:** resting the pointer on a module for 120 ms loads its code
  (`VARIANT_VIEW` with `preload`); once the frame is ready, every other
  module's code loads at idle, one per idle callback, so a first switch is
  as quick as a later one.

## Content

| | Shell around Macro | Macro as the backend |
| --- | --- | --- |
| Entries | **Live**: every module Macro pins (Home, Email, Chat, Calendar, Tasks, Documents, …), as the frame reports them | **Warmthunder views**: Task board, Notes, Agenda |
| What draws the content | The Macro app itself, in one same-origin frame | The kit's own components (`native-views.tsx`) |
| How it gets data | Like the app: the frame *is* the app | Macro's API: the endpoints the app calls (`../kit/data/macro-backend.ts`) |
| What you own | Navigation, desktop or stage, motion, commands | All of the UI; Macro owns the data |
| Cost | One app instance for every window or live tab | One component and a few requests |
| When to use | Re-skin or re-arrange Macro without rewriting its views | A focused surface of your own (a board, a widget, a kiosk) |

Both work on one world: a task ticked off on the board shows as done in the
live Tasks window or tab at once, and a task completed there moves on the
board.

**The live frame** (`../kit/live-frame.tsx`):
`liveFrameUrl('warmthunder', '/mail', { phone, float })` gives this page's
address with `?demo-variant-frame=warmthunder&demo-clean=1&demo-chrome=none`
(plus `&demo-frame=phone` on a phone and `&demo-layout=float` on the
desktop) and `#/mail`. The frame:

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
  state with the rows' marks (`VARIANT_NAV`), presses a module as its sidebar
  row would (`VARIANT_VIEW`; Shift with `split`, `preload` on hover; the
  module already shown opens its home route), opens Macro's command menu or
  New menu (`VARIANT_COMMAND`), and forwards the page keys pressed inside it
  (`VARIANT_KEY`, see Keys);
- says when its first view has drawn (`VARIANT_PAINTED`; the poster fades and
  the frame shows itself then) and when the demo backend has gone quiet as
  well (`FRAME_READY`; `variants/frame-readiness.ts`), and reports the route
  it shows (`VARIANT_LOCATION`, the front window's on the desktop, shown in
  the stage bar in the tabs); the shell opens routes in it with
  `VARIANT_ROUTE` (on the desktop, in the front window). Messages are taken
  only from the frame's own window.

Before the frame starts, the page writes its world to storage
(`getDemoStore().flush()`), so the frame loads what the page shows. It starts
at the saved arrangement (the desk's windows, else the live tab, else the
first module) and takes the phone layout on a phone-sized page. A frame that
has drawn nothing after 12 s loads once more; one that never says it is
ready is shown after 20 s. A frame whose document goes (`pagehide`) is
marked not ready again: its poster returns, a pending switch ends with
`reload`, and the module is pressed again once the bridge is back.

**Switching** (tabs): a tab press posts `VARIANT_VIEW`, held until the
frame's first `VARIANT_NAV` (the latest press wins). When the frame moves to
another module by itself (Macro's command menu, a link), the stage follows.

**Kit views as windows** (desktop): each has its own Macro pane route,
`/wt-native/board|notes|agenda` (`native-route.ts`, registered under
`DEMO_MODE` in `componentRegistry.tsx` and `app-router-view.tsx`), opened
with the `native` window op. The frame draws it with `native-window.tsx`,
reading the frame's own demo world (every write to the frame's store reads
it again, debounced 120 ms) and the page's tokens and colour scheme, read
again on every change around the frame element (the frame surface's
`kit:page-look` event: accent, font, brand). The frame loads that chunk once
idle, so a board window paints without waiting for it.

**Macro as the backend** (`../kit/data/`): `createMacroBackend(transport)` is
the kit's whole data layer: list tasks, tick one off, list and create notes,
read the agenda. It is shared by every kit (`createKitBackend()`) and knows
nothing of Warmthunder's look. `httpTransport()` posts to the app's service
hosts (`SERVER_HOSTS`), signed in by the session cookie as the SDK is; in the
offline demo the demo network answers the same URLs from the handlers the
app's own requests reach, so nothing leaves the browser. When Macro's data
changes elsewhere (the live frame, another browser tab), the bridge's
`onApplied` bumps a revision and the page's native views read again
(`createMacroRead` in `native-views.tsx`).

**Spans:** `warmthunder.frame_boot` (`frame.route`, `frame.phone`,
`frame.layout`, `frame.cause`: `start`, or `layout` after crossing the phone
width) runs from the address set to ready, with an event and
`frame.painted_ms` at the first paint. `warmthunder.tab_switch` (`tab.id`,
`tab.kind`, `tab.from`, `tab.outcome`) runs from a tab press to the frame
reporting the module, or ends after 5 s with `timeout`; a native view or the
module shown already ends it at once (`native`, `cached`).
`warmthunder.window_open` (`../kit/window-open.ts`) runs from a launcher
press or key until the frame reports the module's window active and not
minimized (a new window only once its own pane is in front), or 5 s
(`timeout`); a kit view's window counts once the frame reports it.
Attributes: `window.view`, `window.kind` (`macro` | `native`), `window.from`
(`launcher` | `key` | `process`), `window.outcome` (`opened`, `focused`,
`restored`, `timeout`, `replaced`, `gone`) and `window.count`. A press on
the window in front already records at once. Its `traceparent` rides in the
`VARIANT_WINDOW` envelope (`trace`, never in the op), and the frame
continues it as `warmthunder.window_paint` (`window.op`,
`../kit/float/float-bridge.ts`), so a slow open splits into page and frame
time. `warmthunder.window_arrange` (`arrange.op`, `window.count`) records
snap, maximize, arrange, overview, desktop, undo and redo. Ids and counts
only.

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
looks as it always did. The kit's own theme (**Settings → Appearance**,
light by default, or dark, or following the system) is separate from
Macro's: the frame's windows follow Macro's colour mode. A `?demo-ui` link
with `?demo-theme` sets both: the shell takes the link's mode once
(`takeUiKitTheme` in `../ui-request.ts`) into its saved setting, so a dark
link opens a dark kit around a dark frame.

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
step whose part the demo settings hide is left out. The palette finds the
assistant and every step too ("vertrag", "booking", the persona's name).
Nothing here calls a model or the network.

## Introduction

When the kit opens fresh in a browser, an introduction ("Einstieg") runs.
In the tabs it runs on the real tabs: a calm start, the rail, the first four
live tabs one by one (each really pressed in the frame and timed from the
frame showing it, `INTRO_TAB_MS`), a native view (the Task board), and a
last card that offers the split: **Show split** ends the introduction with
Tasks (or the first module) and the Task board side by side, **Start** ends
it as it is. Steps move on by themselves (`INTRO_CALM_MS`, `INTRO_RAIL_MS`,
`INTRO_TAB_MS`, `INTRO_NATIVE_MS`); the card has Next and Skip, Escape
skips, and a tab press or any change of arrangement takes over. The
introduction saves nothing of its own: the stage shows `introView(…)`
instead of the arrangement while it runs, and only marks it seen
(`introSeen`) when it ends; the frame then goes back to the arrangement's
live tab. Undo and Reset keep that mark; **Settings → Focus → Show the
introduction again** or the palette command **Show the introduction** runs
it again.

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
the phone width ends a running introduction. Under automation
(`navigator.webdriver`) it does not start by itself; `wt-intro=1` starts it
there too.

| Setting | Default | What it does |
| --- | --- | --- |
| Dim the pane out of focus (`focusBlur`, Focus) | on | The focus depth veil (tabs) |
| Follow the brand (`followBrand`, Appearance) | on | An applied kit's colour, fonts and mark (see Brand and assistant) |
| Build the rail step by step (`introReveal`, Focus) | on | Off: the introduction starts with every tab in the rail and walks the light through them |

The demo-wide focus mode (`?demo-focus`, `demo/focus`) also reaches the kit,
for the load only and below any `wt-*` parameter (`introFromFocusMode`):
`focus` and `stage` turn the depth on, `reveal` builds the rail up step by
step, `classic` and `quiet` leave the kit's settings as they are.

## Phone and tablet

`railMode` in `stage.ts` picks the navigation by width (the shared
breakpoints of `../kit/kit-root.tsx`):

- **Desktop (1200 px and wider):** the full rail; its brand collapses it to
  icons (saved, undoable).
- **Tablet (701–1199 px):** the rail shows icons only. Its brand lays the
  full rail over the content behind a scrim (`overlay`, not saved); an
  entry, Search, New, a system button, the scrim or Escape closes it. The
  frame keeps Macro's desktop layout. In the tabs, two panes stand side by
  side only from 1024 px on (`SPLIT_MIN_WIDTH`). On the window desktop every
  window fills the desk (`fitPolicy` in `../kit/float/float-store.ts`,
  following the float core's `DragPolicy`): from 1024 px a window may take a
  half instead (a drag to an edge, a quarter becomes its side's half), below
  it every window is maximized, and Maximize/Restore leaves the title bar. A
  window fitted that way gets its free box (or its quarter, `fitSnap`) back
  at a desktop width. The frame reports a fitted window's place before the
  fit as `unfit`, and the page saves that, so opening the desk on a tablet
  never overwrites the desktop arrangement. The title buttons get 44 px hit
  areas there (and under a coarse pointer), 44 px apart so no area reaches
  over its neighbour, as do the launcher's rows and buttons on a touch
  tablet.
- **Phone (700 px and narrower), both variants:** no rail, no windows and no
  stage bar: Macro's mobile header inside the frame names the view, so there
  is one header. The content runs from the top safe area (`--safe-top`) to
  the tab bar, 8 px above it. The tab bar (`tab-bar.tsx`, 64 px plus
  `--safe-bottom`) holds the first four of Home, Mail, Chat, Tasks and
  Calendar the frame lists (`phoneTabs`), then **Windows** with how many are
  open; every target is at least 44 px. Windows opens a sheet (a modal
  `<dialog>`: dragging its handle down past 96 px or flicking it, the
  backdrop, Escape and Android's Back close it, a shorter drag snaps back,
  focus returns to Windows) with the open windows as cards (the modules and
  kit views opened on the phone, the one showing first, at most 8; every way
  a tab comes forward adds it, the assistant's steps included; a tap shows
  one, its × closes it and closing the one showing shows the next; a lone
  card has no ×), then Search and New, every tab in its group, the
  assistant, Settings, History and the way out. Search there is Macro's
  mobile search, New Macro's create menu, both in the frame
  (`VARIANT_COMMAND`). Phones get no split, no Focus and no swipe; the demo
  controls island is hidden (`data-demo-trigger-hidden`), since the sheet has
  the exit and a "Demo-Steuerung" row (`onDemo`) that opens the demo window.
  On a desktop the corner button is hidden too (`DemoEntry` in the rail's foot,
  icon only in the collapsed rail); only Focus, which hides the rail, brings
  the corner button back.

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

## Keys

- **Alt+1…9** act on the launcher entries by number: on the desktop as a
  press (open, raise, home), in the tabs as a tab press (`keys.ts`).
- **Window keys** (one table, `windowKeyOf` in `../kit/keys.ts`, read by
  `keys.ts` and by `frame-nav.tsx`, which passes them on from inside the
  frame): Alt+` and Alt+Shift+` step a strip through the windows most
  recently used first (`recentWindows`, `CycleStrip`) while Alt is held;
  nothing in the frame moves until Alt is let go (on the page, or passed on
  by the frame as `cycle-end`), which focuses the chosen window once, so a
  minimized window stepped past stays minimized. Escape drops the strip. If
  the page loses focus mid-cycle the choice commits after 900 ms. Alt+← /
  Alt+→ snap the front window to a half, Alt+↑ maximizes (restores), Alt+↓
  restores a placed window and minimizes a free one (`snapKeyAction`);
  Alt+M minimizes, Alt+W closes, Alt+O the overview, Alt+D shows the
  desktop.
- **Alt+F** (Focus): on the desktop it maximizes the front window until
  Escape; in the tabs the rail steps aside. Inside the frame Alt+F is the
  page's, not Macro's favorite key.
- **Escape** ends the strip, then the overview, before the rest.
- **⌘Z / ⇧⌘Z** undo and redo the page's arrangement (`../kit/history.ts`);
  undo and redo of the window arrangement are palette commands.
- **Palette** (`dialogs.tsx`, `commands.ts`, DE and EN keywords): the
  modules and views, the assistant and the process steps, and on the desktop
  the window commands (`windowCommands`): next window, overview, show
  desktop, minimize, maximize, left and right half, close, the four
  arrangements (cascade, tile, halves, maximize all) and window undo and
  redo. **Settings** lists every key.
- While a text field or editor has focus the Alt keys and ⌘Z stay the
  field's, on the page and in the frame (`typingIn`): Option+digit types
  `[`, `|`, `{` on a German Mac.

## State

`state.ts` over `../kit/persist.ts`, in `localStorage` under
`macro-demo:world:variant-warmthunder`, schema `…/v3`: the collapsed rail,
the wallpaper and the settings, shared by both layouts, and each layout's
own arrangement: the tab layout's tab in front and the one beside it; the
window desktop's front tab (for the phone width) and its windows
(`DeskLayout`, `../kit/desk-layout.ts`). Switching layout never moves the
other's. The world prefix keeps it through `?demo-locale` and `?demo-start`
and clears it with `?demo-reset`; a save under the old key
(`macro-demo-variant-warmthunder`, which every boot parameter wiped) is read
once and removed. A `…/v2` save (one arrangement for both) gives both
layouts its tabs and the desk its tab in front as window 0 and the tab
beside it as window 1, snapped left and right. A `…/v1` save of the old
window desktop keeps its introduction mark, settings, wallpaper, front
window and the front space's windows with their free boxes. Undo and redo
cover the arrangement (split, rail, wallpaper, settings, reset), not tab
switches or windows (the frame keeps its own window undo); History lists
both.

**Saved windows:** the desk saves its windows (route, box as shares of the
desk, state, snap, stacking, the active one) 300 ms after each window report
settles. The next load starts the frame at every window's route at once
(`#/mail/~/tasks/~/wt-native/board`) and sends `restore-layout` after the
frame's first `VARIANT_NAV`; the frame puts the boxes back by pane order,
without motion or an undo step, and places windows without a box as new
ones. Until the saved windows are back (or 4 s after the first report)
nothing is saved over them. Crossing back from the phone width, or a frame
that loads again, puts them back the same way; crossing to the phone width
saves the windows reported last at once. A link naming no window that can be
routed keeps the saved ones.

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
| `wt-theme=light\|dark\|auto` | Writes the kit's colour mode into its settings (`system` reads as `auto`) |

The arrangement a link sets is saved into the layout it opens. The kit keeps
its address current (`linkPairs`, `hashWithLink` in `intro.ts`): every
parameter that differs from a fresh kit goes into the variant route's hash
query (`#/variants/warmthunder?wt-tab=calendar`), written through the router
with replace, so a reload or a copied address opens the same arrangement. A
fresh kit writes nothing (on the window desktop, a lone front window placed
by the frame counts as fresh); a parameter left out keeps what this browser
saved. `wt-intro` is never written and goes once read, parameters before the
hash move into the hash query, and a framed kit (a gallery card) writes no
address. Examples:
`?demo-tools&wt-intro=0&wt-tab=tasks&wt-split=board#/variants/warmthunder-tabs`,
`?demo-tools&wt-intro=0&wt-windows=mail,calendar,board&wt-layout=halves#/variants/warmthunder`.

## Measured

`demo/scripts/kit-check.ts --budgets --strict` on a static demo build
(`bunx vite build -c vite.config.ts --mode demo --base ./` of ce2dc08117,
served locally), cold context, 2026-12-08. Times run from the frame's
address being set (painted, ready), from the launcher press to the frame
reporting the module in front (opening), from the press to a kit view's
`[data-kit-view]` root drawn plus two animation frames (kit view painted),
or from a window op sent to the frame's report showing it; heap after a
forced GC.

Warmthunder holds itself to its plan's targets, tighter than the floor
(`KIT_BUDGET_OVERRIDES.warmthunder` in `../kit/contract.ts`): painted ≤
3.1 s, ready ≤ 4.5 s, an op on one window ≤ 50 ms, heap ≤ 190 MB with one
window, ≤ 260 MB with mail, tasks, calendar and board, ≤ 330 MB with eight;
opening ≤ 0.8 s and a kit view painted ≤ 150 ms as the floor.

| Run | Painted | Ready | Opening a module | Kit view painted | Heap boot / 4 / 8 / end |
| --- | --- | --- | --- | --- | --- |
| `warmthunder`, desktop 1440x900, DE, light (two runs) | 2.08–2.18 s | 2.95–3.02 s | 73–602 ms (Calendar the slowest) | 143–219 ms | 128 / 170 / 201–202 / 211 MB |
| `warmthunder`, desktop, EN, dark, Kira | 2.13 s | 3.08 s | 81–705 ms | 122–206 ms | 127 / 168 / 200 / 210 MB |
| `warmthunder`, tablet 1100x820, DE | 1.99 s | 2.89 s | 73–540 ms | 119–142 ms | 128 / 167 / 199 / 208 MB |
| `warmthunder`, phone 390x844, DE | 1.90 s | 2.74 s | 82–149 ms (4 tabs) | | 122 / 154 / – / 154 MB |
| `warmthunder-tabs`, desktop, DE | 2.19 s | 3.07 s | 44–467 ms | 31–52 ms | 121 / 150 / – / 179 MB |
| `warmthunder-tabs`, phone, EN, dark | 2.08 s | 2.92 s | 76–151 ms (4 tabs) | | 122 / 153 / – / 153 MB |

Window ops on the desktop (a window behind the front one, then the whole
desk), from the op to the frame's report: focus, minimize, restore,
maximize, restore and snap left 15–48 ms; overview on and off and show
desktop on and off 92–337 ms (recorded, not budgeted). On the tablet the
same ops took 34–58 ms; every window is maximized there, so restoring to a
free box shows no change. **Remounts: 0** in every window run (every
`[data-split-pane]` wrapper, its title bar and its content root were the
same nodes after the ops).

Every run: one live frame, none of Macro's navigation in it (sidebar, rail,
phone dock), no request left the page, no page or console errors, every
entry came to the front; the plain URL showed no kit (`--plain`). On the
desktop the windows mail, tasks, calendar and board open first ("4"), then
windows up to eight ("8"); later ones are closed again ("end" holds eight
windows after visiting all 17 modules and 3 kit views).

Over budget: **a kit view as a window paints in 119–219 ms against 150 ms**
(the frame reports the window after 53–111 ms, the view's content follows;
notes and agenda, opened as the ninth window, are the slowest), and the
tablet's minimize took 58 ms once against 50 ms. In the tab layout a kit
view paints in 31–52 ms. `--budgets` therefore fails on the window desktop
until the kit view windows open faster.

Not measured by kit-check: drag and resize frame rates and motion
durations (unit-tested in `../kit/float/`), and a Macro window's content
paint (its open time ends at the frame's report, not at Macro's first
paint).

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: state, the arrangement the frame follows, actions, keyboard, render (on `KitRoot`) |
| `launcher.tsx` | The launcher (rail): brand, Search, New, the overview row, grouped entries with unread, window marks and preload, assistant and system buttons; a tablet's overlay |
| `desk.tsx` | The window desktop's page parts: empty-desktop card, poster, the soft cap's question, window strip |
| `native-route.ts`, `native-window.tsx`, `native-views.css` | The kit views' pane routes (`/wt-native/<view>`, registered in demo builds) and their idle preload; the view as a window in the frame; the views' styles on the page and in the frame |
| `tab-bar.tsx` | The phone's tab bar and Windows sheet (open windows as cards) |
| `pane-frame.tsx` | The tab stage's pane bars: name, kind, route, split menu, Focus, close split |
| `keys.ts` | The shell's page keys (window keys on the desktop), what a snap key does, and the keys it leaves to a field being typed in |
| `tabs.ts` | The tabs from the frame's report (or the demo order), their groups, numbers and looks, the phone's tab bar (`phoneTabs`) |
| `stage.ts` | Pure placement: rail mode, which tabs may split, the panes and where the frame goes, picking a tab, the pane depth |
| `native-views.tsx` | Task board, Notes and Agenda over `MacroBackend` |
| `dialogs.tsx` | Settings, History and the command palette |
| `intro.ts`, `intro-card.tsx` | The introduction's steps (tabs and desk), view, link and start rule; its caption card |
| `state.ts` | Persisted kit state per layout (v2 and v1 migration) on the shared kit store |
| `commands.ts` | Command matching for the palette (DE and EN keywords), the window commands |
| `brand.ts` | What an applied brand kit lends the kit, and which house AI is its assistant |
| `assistant.tsx`, `process.ts` | The assistant's chip and checklist card; the business process steps, their modules and routes |
| `catalog.ts` | Native tabs, module colours, wallpapers, motion presets, accents, settings |
| `icons.tsx`, `landscape.tsx` | Inline SVG icons and wallpapers (no assets, no requests) |
| `warmthunder.css` | The page's styles, scoped under `[data-wt-root]`, classes prefixed `wt-` (the kit views' are in `native-views.css`, under `[data-wt-native-window]` in the frame) |
| `../kit/` | Shared with every kit (`../kit/README.md`): `KitRoot`, the live frame and its engine, the window desktop in the frame, launcher model, keys, window spans and waits, saved desk, kit store and undo, brand, persona, process, data |
| `kit.test.ts`, `tabs.test.ts` | The stage, state per layout and migration, commands; tabs and groups |
| `desk-shell.test.tsx` | The whole shell on the window desktop over a stand-in frame: open, raise, home, Shift-click, Alt+n, marks, kit views as windows, saved windows put back and saved (also after a reload, across the phone width and against an unroutable link), link layouts, the soft cap and its focus, the window cycle committing on Alt release (page or frame) or blur, Focus, the introduction on windows, the phone module in front after a restart |
| `launcher.test.tsx`, `desk.test.tsx`, `keys.test.ts`, `tab-bar.test.tsx`, `pane-frame.test.tsx` | The launcher: the pinned kit views, click, Shift-click, middle click, window marks, overview row, preload on rest, reveal, collapse; the desktop's parts; the page and window keys; the phone's tab bar and sheet; the stage bars |
| `native-window.test.tsx` | A kit view's window following the page's accent |
| `intro.test.ts`, `intro-card.test.tsx` | The introduction's sequence (tabs and desk), view, link and start rule, the focus option's state; the card's buttons |
| `brand.test.ts`, `assistant.test.tsx` | The brand mapping per kit and mode, the persona per kit, the process steps; the assistant's chip and card |
| `../kits.test.ts`, `../shells.test.ts`, `../ui-request.test.ts` | The kit contract (README sections, texts, scoped styles, nothing remote); a shell for every variant; `?demo-ui` |

Text is in `src/lib/i18n/locales/en/demo-variants.ts` (German in `de.ts`).

## Rules

- Demo builds only, with `?demo-tools` or a `?demo-ui` link; the normal demo
  stays macro main.
- No requests outside the page: icons and wallpapers are inline SVG, no fonts
  or images are fetched.
- No third-party names or marks in the interface; the kit is called
  Warmthunder. Ideas from public AI-workspace desktops are fine, never
  another company's name, logo, wordmark, text, CSS or assets. The only
  marks it shows besides its own are the demo's brand kits'.
- A new kit starts from the scaffold (`demo/scripts/new-ui-kit.ts`) and the
  `demo-ui-kit` skill, on `../kit/README.md`, not by copying this folder's
  shell.
