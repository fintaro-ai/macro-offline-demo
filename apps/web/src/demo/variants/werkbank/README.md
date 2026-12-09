# Werkbank (UI kit)

Werkbank is a UI kit over the offline Macro demo, scaffolded by
`demo/scripts/new-ui-kit.ts` and built with the `demo-ui-kit` skill. The
shared kit API is `../kit/README.md`.

## Open it

- `?demo-ui=werkbank` (no demo tools; remembered until `?demo-ui=macro`)
- `?demo-tools#/variants/werkbank`
- Demo controls → UI kit variants → Werkbank

## Genre and ideas

The genre is a desktop operating system with a global menu line along the
top and a dock along the bottom: one menu line that belongs to whichever
window is in front, a floating shelf of application icons that grow towards
the pointer, a running mark under the icons that have a window, windows that
are put away into the shelf and come back out of it, and one gesture that
spreads every window out at once. The ideas taken from the genre are exactly
those: a menu line whose first entry names the front window's module, menus
whose items act on that window, a shelf with magnification, a divider between
what is installed and what is put away, a stack that stands for "all
windows", and an overview key.

Not taken: any other product's name, logo, wordmark, icons, wallpapers,
sounds, fonts, colour scheme, exact measurements, window controls, texts, CSS
or code. The name is invented, the mark and every glyph are drawn for the kit
as inline SVG (`icons.tsx`), the type is Inter (or an applied Branding Studio
kit's fonts), the palette is a warm light grey with deep graphite and a burnt
orange accent, and the three round window buttons are violet, teal and rose
(deliberately not the colours such buttons usually have). Nothing is loaded
from outside the page.

## Layout and motion

Layout `windows` (`../shells.ts`).
On desktop and tablet Macro's panes are the windows of a see-through desk
(`?demo-layout=float`, `../kit/float/`); the kit draws its own title bar
(`window-chrome.tsx`, registered in `../chromes.ts`). Motion is the kit
layer's (`kit/float/motion.ts`): transform and opacity, at most 420 ms, a
120 ms fade under reduced motion.

**Spatial model.** From top to bottom: the menu line (`topline.tsx`, at least 34 px),
the desk (the one see-through live frame, `?demo-layout=float`, Macro's panes
as windows over a calm warm-grey desktop), and the dock (`launcher.tsx`), a
rounded shelf with a 12 px margin to the page's foot. The page is a three-row
grid (menu line, desk, dock), so the desk ends where the dock row starts and
no window can sit behind the shelf.

- **Menu line:** the kit's mark, the front window's module name in bold
  (`appName`), then the menus **File**, **Edit**, **View** and **Window**
  (`menus.ts`), and on the right Search (Macro's command menu), a controls
  flyout and the clock (`clock.ts`, ticking on the full minute, in the
  interface language's own format). Menus open on a press, follow the pointer
  from one title to the next while one is open, and take the arrow keys, Home,
  End, Enter and Escape.
  - File: New window (the front module in another window), New… and Search
    (Macro's own menus, in the frame), Close window, Back to Macro.
  - Edit: undo and redo of the window arrangement.
  - View: All windows (Alt+O), Show desktop (Alt+D), and Arrange: cascade, tile,
    halves, fill the desk.
  - Window: Minimize, Zoom, Snap left, Snap right, and the open windows (the
    one in front is checked).
- **Controls flyout:** the appearance (Auto, Light, Dark; the kit's own,
  separate from Macro's), the language (it names Macro's interface language
  and follows it; there is no second language switch) and, when a Branding
  Studio kit is applied, whether the kit uses its colours.
- **Dock:** one icon per Macro module, grouped as the demo groups its
  navigation (`DEMO_NAV_GROUPS`), the number of icons that fit chosen by the
  page's width (`dockLayout`: the icon size steps down from 52 to 34 px, and
  modules that still do not fit wait in a **More apps** tray). A running dot
  sits under a module that has a window (accent-coloured while its window is
  in front, grey otherwise). After a divider comes the part for **windows
  put away**: each minimized window is a tile with its module's icon, which
  the window flew into and which a press flies it back out of. The last slot
  is the **stack**: a press shows every window at once (the overview), and a
  count says how many there are.
- **Windows** (`window-chrome.tsx`, in the frame): a title bar with three
  round buttons at the left (Close, Minimize, Zoom; violet, teal and rose;
  their glyphs show while the pointer is on the group, and they dim in an
  inactive window), the window's name in the
  middle, a soft layered shadow and no `backdrop-filter`. A press on the bar
  drags the window, a double-click zooms it. Zoom is dimmed where windows fill
  the desk anyway (tablets). Resize zones and snapping stay the kit layer's.
- **Overview:** Alt+O (works from inside a window), F3 (page focus only), the
  stack and View → All windows lay every window out as tiles (`overview` op);
  Escape or the same key leaves.

**Motion.** Every window moves through `../kit/float/motion.ts` (transform and
opacity, at most 420 ms, a 120 ms fade under reduced motion): opening flies
out of the module's dock icon, minimizing flies into the dock's right part
(the stack's box, which the page tells the front window once the desk is quiet
for `TELL_QUIET_MS`, `panesToTell`), restoring flies out of the tile the
window waits in. The only motion the kit draws itself is the dock's
magnification: each icon's tile gets `transform: scale(var(--wb-scale))`
(`dockScales` over `magnifyScale`, a cosine falling off to 1 at 84 px, at most
1.34, mouse only, one animation frame per move, never under reduced motion),
with a 90 ms ease on the scale. Nothing filters, blurs or animates a layout
property, and nothing re-parents the frame.

## Launcher

The dock (`launcher.tsx`, `entry.tsx`, `dock-parts.tsx`). Macro's modules as
the frame reports them (`VARIANT_NAV`, `liveModules`), grouped by
`moduleGroups`, with Macro's names and icons (`MacroIcon`, `moduleMeta`) and
Macro's unread counts as small badges. Werkbank has no views of its own, so
the dock holds only Macro's modules. A click opens (or raises, or restores) a
module's window, a click on the one in front takes it home, Shift-click or a
middle click opens a new window, a 120 ms rest preloads its code, Alt+1…9
open entries by number (`aria-keyshortcuts`). Every entry carries
`data-kit-launch` and `data-kind` (`macro`). Search and New live in the menu
line (the Search button and File → New…) and call `engine.command`; the exit
is File → Back to Macro and, on a phone, the bar's last button. The name of a
dock icon shows as a tip above it.

## Content

One live frame per session (`LiveFrame`, `createFrameEngine`), never a
lookalike of a Macro screen: every window is a Macro pane in that frame, with
all of Macro inside it, and the frame draws none of Macro's navigation
(`?demo-chrome=none`). Werkbank draws no views of its own (`NATIVE_VIEWS` is
empty; the brief asked for none), so `kit-check.ts` finds no kit view to time.
Spans: `werkbank.frame_boot` (the frame's start, from `LiveFrame`) and
`werkbank.window_open` (`../kit/window-open.ts`: from a dock press or key to the
frame reporting the window in front; `window.view`, `window.outcome`,
`window.count` only, never a title or a route).

## Brand and assistant

The kit's own accent and radius (`OWN_LOOK` in `catalog.ts`) as `--kit-*`
tokens; an applied Branding Studio kit lends its accent and fonts
(`useKitBrand`, followed by default). The house AI, where the kit shows
one, is the brand's AI persona (`kitAssistant`, `PersonaAvatar`), always
labelled an AI.

## Phone and tablet

Phones (700 px and narrower) get the frame in Macro's phone layout (no menu
line, no windows) above a bottom bar (`PhoneBar`): four of Macro's modules
(`phoneModules`), Search, New and the exit, each a 44 px target; the demo
controls island is hidden (`data-demo-trigger-hidden`) since the bar has the
exit. The frame loads once more, in the other layout, when the width crosses
700 px (once per crossing).

Tablets (701 to 1199 px) keep the menu line, the dock and the window
desktop, every window maximized (halves from 1024 px, `fitPolicy`); Zoom is
dimmed there, and the title buttons get 44 px hit areas (also under a coarse
pointer). The dock's icons get smaller before they wait in the tray
(`dockLayout`), and the magnification is for a mouse only.
Tablets keep the window desktop, every window maximized (halves from
1024 px, `fitPolicy`).

## Keys

All keys are read by `event.code`, on the page and passed on from inside the
frame (`VARIANT_KEY`), except F3, which only the page sees (the frame forwards
no function keys; once focus is in a window, use Alt+O. Forwarding F3 is a
change to the shared frame key layer, not to this kit).

| Key | Effect |
| --- | --- |
| F3 | The overview of every window (again: leave it); page focus only |
| Alt+1…9 | Open the dock's entry by number |
| Alt+\` / Alt+Shift+\` | Bring the next / previous window forward |
| Alt+← / Alt+→ | Snap the front window to a half |
| Alt+↑ / Alt+↓ | Zoom (restore) / restore a placed window, minimize a free one |
| Alt+M, Alt+W | Minimize, close the front window |
| Alt+O, Alt+D | The overview (the menus' key, works from inside a window), show the desktop |
| Escape | Close the open menu or flyout, then leave the overview |

Typing in a field keeps its keys (`typingIn`): Option+digit types `[`, `|` and
`{` on a German Mac.

## State

`STORAGE_KEY` in `state.ts` (`macro-demo:world:variant-werkbank`), schema 1:
the entry shown last (`active`, checked against an entry id's shape), whether
the brand is followed (`followBrand`, default on) and the kit's appearance
(`theme`: `auto`, `light`, `dark`; default `auto`). Each field of a save is
checked on its own, a save from another schema starts fresh, and nothing here
is Macro data. The windows themselves are Macro's panes: the frame keeps them.
`?demo-reset` clears the state.

## Measured

`demo/scripts/kit-check.ts --strict --plain --budgets` on a static demo build
(`bunx vite build -c vite.config.ts --mode demo --base ./` of 5b009e7ce3 plus
this kit's uncommitted files, served locally), cold context, 2026-12-09. Times
run from the frame's address being set (painted, ready), from the dock press
to the frame reporting the module in front (opening), or from a window op sent
to the frame's report showing it; heap after a forced GC. Werkbank has no
views of its own, so there is no kit view time, and no entry in
`KIT_BUDGET_OVERRIDES`: it is held to the floor.

| Run | Painted | Ready | Opening a module | Heap boot / 4 / 8 / end |
| --- | --- | --- | --- | --- |
| desktop 1440x900, DE, light | 3.36 s | 4.77 s | 145 ms to 1.9 s (median 480 ms) | 131 / 184 / 206 / 216 MB |
| desktop 1440x900, EN, dark (earlier build, before the window-name and touch-size changes) | 3.32 s | 4.46 s | 119 ms to 903 ms | 129 / 182 / 204 / 216 MB |
| phone 390x844, EN, dark | 2.95 s | 4.40 s | 121 to 500 ms (4 tabs) | 122 / 151 / – / 151 MB |
| phone 390x844, DE, light (earlier build) | 2.04 s | 3.09 s | 79 to 200 ms (4 tabs) | 123 / 153 / – / 153 MB |

Window ops on the desktop (a window behind the front one, then the whole
desk), from the op to the frame's report, across the three desktop runs: focus
56-69 ms, minimize 98-114, restore 50-106, maximize 55-108, snap left 39-188;
overview on 127-800, overview off 5-238 and show desktop 6-137 are recorded,
not budgeted. **Remounts: 0** in every window run. Every run: one live frame,
none of Macro's navigation in it, no request left the page, no page or console
errors, every dock entry came to the front; the plain URL showed no kit.

Over budget, on a machine shared with other builds and browsers (load average
6 to 10 on 4 cores, and out-of-memory kills of other processes during the
session): painted and ready on the desktop once (3.6 s / 5.1 s against 3.5 s
/ 5.0 s), Calendar, Documents, Tasks and Reviews opening 0.8 to 1.9 s against
0.8 s (the cold load of Macro's own module code, not the kit), and single
window ops of 100 to 190 ms against 100 ms. A control run of Warmthunder
(`--kit=warmthunder`, same build, same minute) was just as slow: painted
4.1 s, ready 5.9 s, minimize 124 ms, snap left 190 ms, modules opening up to
1.7 s. The numbers therefore say the machine, not the kit; they were not
re-measured on a quiet machine, so `--budgets` is **not** recorded as passing
on the desktop. The phone runs passed `--budgets`.

Not measured: the dock's magnification frame rate and the motion durations
(the window motion is the kit layer's and unit-tested in `../kit/float/`), a
Macro window's content paint, and a real touch tablet (the tablet width was
checked at 1100 and 820 px with a mouse).

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: `KitRoot`, menu line, dock, the one live frame, window ops and keys, the 700 px restart |
| `topline.tsx` | The menu line: mark, front module's name, menus, Search, controls flyout, clock |
| `menus.ts` | The menus' model and what an item asks of the frame (pure) |
| `launcher.tsx`, `entry.tsx`, `dock-parts.tsx` | The dock (and the phone's bar): entries with their gestures, the put-away tiles, the stack, the tray |
| `dock.ts` | Icon size, how many fit, the magnification (pure) |
| `desk.ts` | The front window, the window cycle, snap keys, Zoom, the tell for the minimize target (pure) |
| `keys.ts` | The page's keys by `event.code` (F3, Escape, Alt keys, window keys) |
| `clock.ts` | The menu line's clock text and tick (pure) |
| `catalog.ts` | Which entries are Macro's (all), the kit's own look |
| `icons.tsx` | Inline SVG glyphs and window-button marks drawn for the kit |
| `state.ts` | Saved state (`createKitStore`) |
| `window-chrome.tsx` | The window title bar inside the floating frame |
| `werkbank.css` | Every style, scoped under the kit's root |
| `*.test.ts(x)` | One per module: state and catalog, dock layout and magnification, desk rules, menus, keys, clock, the dock's gestures, the shell over a stand-in frame |
