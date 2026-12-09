# Fensterbank (UI kit)

Fensterbank is a UI kit over the offline Macro demo, built with the
`demo-ui-kit` skill from the scaffold made by `demo/scripts/new-ui-kit.ts`.
The shared kit API is `../kit/README.md`.

## Open it

- `?demo-ui=fensterbank` (no demo tools; remembered until `?demo-ui=macro`)
- `?demo-tools#/variants/fensterbank`
- Demo controls → UI kit variants → Fensterbank

## Genre and ideas

Genre: a classic desktop operating system: a wallpaper with shortcut tiles,
a taskbar along the bottom edge, a start menu, a tray with a clock, and
free windows with a title bar. The kit is its own design (own icons, shapes
and measurements, a neutral blue-grey with one amber accent, light and
dark); it does not copy or name any product.

Ideas taken from the genre:

- A taskbar at the bottom: a start button, the pinned modules, one button
  per open window (the one in front is marked, a press on it minimizes it,
  a press on a minimized one brings it back), a tray (notifications, quick
  settings, clock) and a thin show-desktop strip at the far right.
- A start menu with a search field, the pinned modules as tiles, the recent
  ones, every module by Macro's groups with a pin toggle, and a foot with
  New, Search and the way back to Macro.
- Windows with a title bar and three buttons at the right (minimize,
  maximize or restore, close), drawn in the kit's own shapes.
- Snapping: dragging a window to an edge shows a preview (the float layer's
  own), and a "snap layouts" flyout opens over the maximize button.
- A window switcher on Alt+` (and Ctrl+Alt+Tab): hold Alt, step through the
  windows, let go to pick.
- A plain desktop behind the windows with a few shortcut tiles.

Deliberately not taken: a second window manager (the float layer's window
ops are used as they are), any lookalike of a Macro screen, and any
product's names or marks.

## Layout and motion

Layout `windows` (`../shells.ts`).
On desktop and tablet Macro's panes are the windows of a see-through desk
(`?demo-layout=float`, `../kit/float/`); the kit draws its own title bar
(`window-chrome.tsx`, registered in `../chromes.ts`, keeping the shared
`kit-float-title` class). Motion is the kit layer's (`kit/float/motion.ts`):
transform and opacity, at most 420 ms, a 120 ms fade under reduced motion.
The kit's own motion is a 150 ms opacity fade of the desktop tiles, none
under reduced motion.

The page is a column: the desk (one live frame over a wallpaper) and the
taskbar (48 px, `--fb-bar-h`). Two things need care:

- The frame is an iframe and swallows pointer events, so the shortcut tiles
  sit above it on the page and go away (`data-away`, inert) while a window
  shows; they show on the plain desktop and under "show desktop". Windows
  hide the wallpaper behind the frame's see-through desk, so it is drawn
  only on a desk.
- The title bars are drawn inside the frame (the chrome loads there), so the
  snap flyout and its preview cannot reach the page directly. The chrome
  sends `CustomEvent`s to its `window.frameElement` (`fensterbank:snap`,
  `:snap-preview`, `:switch`, `:switch-end`; `page-link.ts`) and the shell
  answers with the engine's `snap` window op, and draws the preview as a
  page-level rectangle (`snapRect`) over the frame. Kit window ops only.

Colour mode: the kit's own light/dark choice (System, Light, Dark in the
quick settings) colours what the page draws: taskbar, menus, wallpaper,
switcher. The windows themselves, and the title bars drawn with Macro's
tokens inside the frame, follow Macro's theme (the demo's theme control),
because a window's bar should match the window under it. The two can differ
(a dark taskbar over light windows); that is by design, not a bug.

Window names: the taskbar buttons, the switcher and the title bar name a
window on its module's home route by the module's own name in the interface
language ("Start", "E-Mail", "Aufgaben" in a German run). The title bar draws
inside the frame, where the language is known, so `window-title.ts` maps the
English root name Macro reports to the module's label (`SIDEBAR_NEXT_NAV_ITEMS`
and `inEnglish`); nothing reaches into the frame's DOM. Deeper in (a document,
a thread) every name is the title Macro reports.

## Launcher

Macro's modules as the frame reports them (`VARIANT_NAV`), grouped by
`moduleGroups`, with Macro's names and icons: pinned ones on the taskbar,
all of them in the start menu. A click opens (or raises) a module in a
window, a click on the one in front minimizes it, Shift-click or a middle
click opens a new window, a 120 ms rest preloads, Alt+1…9 open entries by
number, Search and New go through `engine.command`. Every entry carries
`data-kit-launch` and `data-kind="macro"`. Up to eight windows; past that a
short notice says so (`WINDOW_SOFT_CAP`).

## Content

One live frame per session (`LiveFrame`, `createFrameEngine`), never a
lookalike of a Macro screen. The kit has no views of its own: the desktop
tiles, the start menu and the taskbar are launchers and chrome over the
frame's real modules.

## Brand and assistant

The kit's own accent and radius (`OWN_LOOK` in `catalog.ts`) as `--kit-*`
tokens; an applied Branding Studio kit lends its accent and fonts
(`useKitBrand`, followed by default; "Follow brand" in the quick settings).
The kit shows no house AI.

## Phone and tablet

Phones (700 px and narrower) get the frame in Macro's phone layout above a
bottom bar with four modules, Search and Start (44 px targets). Start opens
a sheet with the same search, pinned and all modules, the colour mode and
the way back to Macro; the frame loads once more when the width crosses
700 px (`engine.restart`).
Tablets keep the window desktop, every window maximized by the float layer
(halves from 1024 px, `fitPolicy`). The root is one `minmax(0, 1fr)` column, so
many open windows never widen the page: the taskbar buttons shrink (a basis of
180 px, 140 px at 1100 px and below, down to 40 px) and then scroll behind the
tray and the show-desktop strip, which stay in view. The snap flyout is
therefore only on windows that may be moved, and touch gets it by a long press
on the maximize button.

## Keys

| Key | Does |
| --- | --- |
| Alt+1…9 | Open the entry with that number (also pressed inside the frame) |
| Alt+S | Start menu |
| Alt+` / Shift+Alt+` , Ctrl+Alt+Tab | Window switcher (Alt up picks, Esc cancels, arrows and Enter pick by hand) |
| Alt+←, Alt+→ | Snap the front window to the left or right half |
| Alt+↑, Alt+↓ | Maximize or restore; restore or minimize |
| Alt+M, Alt+W | Minimize, close the front window |
| Alt+O, Alt+D | All windows (overview), show desktop |
| Esc | Close the open menu or flyout |

Keys are matched on `event.code`, so they work on every layout. Typing in a
field keeps its keys. The switcher's Alt release inside the frame arrives as
the bridge's `cycle-end`.

## State

`STORAGE_KEY` in `state.ts` (`macro-demo:world:variant-fensterbank`), schema
1: the module shown last, the colour mode, the pinned modules, the recent
ones, and whether the brand is followed. `?demo-reset` clears it. Windows
and their positions are the float layer's, not saved here.

## Measured

2026-12-09. `kit-check.ts --kit=fensterbank --strict` against a vite dev
server (not a static build) on a shared four-core machine at load 6 to 18,
headless Chromium, cold module cache. Dev-server numbers are not budget
numbers: the painted and ready times and the heap include unminified
modules and the dev server's cold transforms, so `--budgets` is not claimed
(it is meant for a static build, which was not made here). No
`KIT_BUDGET_OVERRIDES` entry is added.

| Run | Result |
| --- | --- |
| Desktop 1440x900, en, light, `--strict` | No failures. Every entry (8 modules) came to the front in 111 to 1437 ms (calendar slowest, first open); 0 remounted windows over focus, minimize, restore, maximize, snap left, overview and show desktop; one live frame, no Macro navigation in it, no outside request, no page error. Window ops 10 to 276 ms (minimize 118, snap left 218). Heap 486 / 548 / 590 MB with 1 / 4 / 8 windows. Painted 37 s, ready 39 s from the frame's address (cold dev server). |
| Phone 390x844, en, dark, `--strict` | No failures. Home, mail, chat, tasks reach the front in 2 to 262 ms; one frame, no Macro navigation, no error. Painted 34 s, ready 37 s (cold dev server). |
| Desktop de, light | Two earlier runs on a cold server left the first two to four launches (mail, tasks, calendar, home) timing out at the 8 s limit while later ones took 369 to 1792 ms; they passed once the modules were cached. |

By hand with Playwright screenshots (de light, en dark, phone de light): the
plain desktop with tiles, the start menu, three windows, the snap layouts
flyout and its page preview, the Alt+` and Ctrl+Alt+Tab switcher, quick
settings, the phone bar and start sheet; the plain demo URL shows Macro and
no kit root.

Tablet and window titles (2026-12-09, Playwright probe, dev server): with 3 to
9 windows open at 720 px (9, en), 900 px (7 en, 6 de dark) and 1440 px
(3 to 5) the page, the root, the taskbar and the desk are exactly the viewport
wide (no horizontal scroll), the tray's right edge is 18 px inside it and the
show-desktop strip ends at the edge. In the German run the title bars read
"Start", "E-Mail", "Aufgaben", "Chat", "Agenten", "Kunden", like the taskbar.

Over budget on this machine (budget in brackets): painted and ready
(3.5 s, 5 s), heap (220 / 280 / 400 MB), one window op (100 ms: minimize 118,
snap left 218), a first module open (800 ms: calendar 1437). Not measured:
frame rate while dragging, motion duration, `--budgets` on a static build,
`agent-e2e.ts --gate`, touch long press on Maximize, a real tablet or
touch device, Branding Studio brands.

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: `KitRoot`, desk, taskbar, popovers, switcher, snap preview, keys, the one live frame, the 700 px restart |
| `taskbar.tsx` | The taskbar (start, pinned, window buttons, tray, show-desktop strip), the clock, the phone bar |
| `start-menu.tsx` | The start menu and its phone sheet |
| `flyouts.tsx` | Quick settings and the notification list |
| `switcher.tsx` | The Alt+` window switcher overlay |
| `desktop.tsx` | The wallpaper and the shortcut tiles |
| `window-chrome.tsx`, `snap-flyout.tsx` | The title bar inside the floating frame and the snap-layouts flyout over its maximize button |
| `page-link.ts` | The chrome ↔ page channel (events on the frame element) and the Alt-release forwarding |
| `launcher.tsx` | The launcher entries and their gestures |
| `taskbar-model.ts`, `snap-layouts.ts`, `keys.ts` | Pure logic: window buttons and their names, pins and recents, snap layouts and cells, key mapping |
| `catalog.ts`, `state.ts` | Defaults (pinned, tiles, own look) and saved state (`createKitStore`) |
| `icons.tsx` | Inline SVG glyphs drawn for the kit |
| `fensterbank.css` | Every style, scoped under the kit's root |
| `*.test.ts(x)` | Pure logic, the chrome, the entries, and the shell over a stand-in frame |
