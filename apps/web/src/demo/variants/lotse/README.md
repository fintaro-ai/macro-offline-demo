# Lotse (UI kit)

Lotse is a UI kit over the offline Macro demo, built with the `demo-ui-kit`
skill from the scaffold made by `demo/scripts/new-ui-kit.ts`. The shared kit
API is `../kit/README.md`.

## Open it

- `?demo-ui=lotse` (no demo tools; remembered until `?demo-ui=macro`)
- `?demo-tools#/variants/lotse`
- Demo controls → UI kit variants → Lotse

## Genre and ideas

Genre: an agent-first desk, an AI operating layer. A virtual desktop where an
AI pilot works beside you in plain sight. The kit is its own design (own
icons, shapes, measurements, graphite with a soft teal accent); it does not
copy or name any product.

Ideas taken from the genre:

- A slim agent panel on the right, collapsible, with a running task list
  ("Lotse is doing…"), a prompt field, suggestion chips and a visible
  watch / take over switch.
- The pilot works on the same windows you do: it opens, raises and snaps
  Macro's real windows, and a small cursor label sits on the window it is
  working on.
- A bottom strip with what the pilot did, newest first, with undo.
- A toolbar along the foot of the desk (below): an activity switch, a dock of
  the open windows with the window tools, and a command field.
- A "Today" board as the kit's one own view.

Deliberately not taken: a model backend (the pilot is scripted demo data over
the demo world, no network), any lookalike of a Macro screen, a second window
manager (the engine's window ops are used as they are).

## Layout and motion

Layout `windows` (`../shells.ts`).
On desktop and tablet Macro's panes are the windows of a see-through desk
(`?demo-layout=float`, `../kit/float/`); the kit draws its own title bar
(`window-chrome.tsx`, registered in `../chromes.ts`, keeping `kit-float-title`).
Motion is the kit layer's (`kit/float/motion.ts`): transform and opacity, at
most 420 ms, a 120 ms fade under reduced motion.

The shell is a grid: launcher (232 px; 200 px under 1100 px), the desk
(the frame, the timeline strip, the toolbar), and the panel (collapsible,
280 px). The corner Demo button is hidden (`data-demo-trigger-hidden`), so it
never sits over the panel's Send button; the rail has its own Demo button
(`DemoEntry`, beside Search, New and Pilot) and the phone bar one more. The
rail's commands and its exit stay in view while only the module list scrolls;
the exit label stays on one line (an ellipsis cuts a long brand name) and the
list fades out at its bottom edge until it is scrolled to the end, so a
half-cut row reads as "more below" (scroll-driven animation, `lo-fade-end`).
Below 1100 px the panel opens folded (Alt+F opens it). The
pilot cursor is a page-level overlay above the frame (`pointer-events: none`,
`data-kit-pilot-cursor`); it moves with a transform transition of 0.38 s and
fades under reduced motion. It sits inside the working window, below its title
bar, and is not drawn while a kit view covers the desk, while the panel says
you took over, or when the window is minimized.

The pilot's plans (`pilot-plans.ts`):

| Plan | Steps |
| --- | --- |
| Prepare the week | Calendar (left half), Tasks (right half), Mail, a summary in Calendar |
| Clear the inbox | Mail (left), Tasks (right), a summary in Mail |
| Plan today | Calendar (left), Tasks (right), a summary in Tasks |

A prompt is matched on its words, not on a fixed phrase (`text.ts`: case and
accents folded, `ä`/`ae` alike, German and English; `pilot-plans.ts`).

Each step is scripted (1.5 s per step, `PILOT_STEP_MS`), opens or raises the
module through the engine's window ops and reads its figure from the world
(`pilot-world.ts`: open tasks, events today and this week from
`createKitBackend()`, unread mail from the frame's `VARIANT_NAV`). Snaps are
only sent when the desk itself holds two windows side by side
(`desk-fit.ts`: the page is at least `HALVES_DRAG_MIN_WIDTH` wide and the
measured desk at least two minimum windows and the gap), so an open panel on a
1280 px page no longer half-snaps into a desk that is too narrow. A window
already in its half is left alone. The world is read again whenever the demo store applies a
change (`startVariantBridge(...).onApplied`).

## Launcher

Macro's modules as the frame reports them (`VARIANT_NAV`), grouped by
`moduleGroups`, with Macro's names and icons, then the kit's own group
"Pilot" with the Today board. A click opens (or raises) a module, a click on
the one in front takes it home, Shift-click or a middle click opens a new
window, a 120 ms rest preloads, Alt+1…9 open entries by number. Every entry
carries `data-kit-launch` and `data-kind` (`native` for the Today board).
Commands: Search and New go through `engine.command`, the Pilot button
(`data-kit-pilot-toggle`) toggles the panel, Exit returns to plain Macro.

## Toolbar

The foot of the desk (`toolbar.tsx`, logic in `toolbar-model.ts`), three
parts on a desktop or tablet:

- Left: the activity switch (`aria-expanded`, `aria-controls`) that shows or
  hides the pilot's timeline strip above the toolbar.
- Middle: the dock, one ARIA toolbar. One button per window the frame reports
  (the module's name, a dot under it: wide and accent for the front window,
  small for open, hollow for put away; `aria-current` on the front one), a
  rule, then five window tools: overview, show desktop (both real toggles with
  `aria-pressed`), left half, right half, tidy. A press on a window button
  focuses it, restores a minimized one, minimizes the front one. Order follows
  the launcher's, new windows after it. A tool that cannot run (no window, no
  room for halves, fewer than two windows to tidy) stays focusable with
  `aria-disabled` and gives the reason in its name; it does nothing. Hover
  magnifies a button and, less, its neighbours (transform only) and shows a
  name tooltip; no `filter` anywhere.
- Right: the command field with the `Alt K` hint and a go button, and a short
  status line after a command. It reads what you type against windows, tools
  and modules in German and English ("links", "uebersicht", "mail", "ask the
  pilot ..."): an app opens, a tool runs, the pilot is asked, an empty or
  unknown text goes to Macro's search.

Keyboard: Tab enters the dock once; arrows, Home and End move inside it
(roving tabindex); Enter or Space presses. Container queries on the desk give
up the key hint under 940 px, the activity label under 760 px and the halves
and tidy tools under 620 px. On a phone there are no windows, so only the
command field remains (48 px row above the bottom bar; 44 px targets).

## Content

One live frame per session (`LiveFrame`, `createFrameEngine`), never a
lookalike of a Macro screen. The one own view, Today
(`today-view.tsx`, `data-kit-view="lotse-today"`), is drawn on the page above
the frame (the frame stays mounted and is `inert` while it shows): three
figures, the agenda and the open tasks from `createKitBackend()`. Checking a
task calls `setTaskDone`; the board and the pilot's figures read again on
`onApplied`. Escape, also pressed in the frame, leaves the board.

## Brand and assistant

The kit's own accent and radius (`OWN_LOOK` in `catalog.ts`) as `--kit-*`
tokens; an applied Branding Studio kit lends its accent and fonts
(`useKitBrand`, followed by default). The pilot is the brand's AI persona
(`kitAssistant`, `PersonaAvatar`) and is always labelled an AI
(`assistantLabel`): in the panel header and on the cursor.

## Phone and tablet

Phones (700 px and narrower) get the frame in Macro's phone layout above a
bottom bar (four modules, Today, Pilot, Search and the exit; 44 px targets).
The panel becomes a sheet above the bar, the timeline is hidden, and the
pilot shows modules with `engine.show` instead of window ops (there are no
windows to arrange). The frame loads once more when the width crosses 700 px.
Tablets keep the window desktop, every window maximized (halves from
1024 px, `fitPolicy`), so the pilot does not snap below 1024 px.

## Keys

Alt+K focuses the toolbar's command field (left alone in text fields).
Alt+1…9 open launcher entries by number (also pressed
inside the frame).
Alt+F opens and closes the panel (the frame already forwards it as `focus`);
it is left alone in text fields. Escape leaves the Today board (and closes
the phone sheet). Typing in a field keeps its keys.

## State

`STORAGE_KEY` in `state.ts` (`macro-demo:world:variant-lotse`), schema 2:
the entry shown last, whether the brand is followed, whether the panel is
open, whether you are watching, and the last 12 finished pilot tasks (plan and
time). Schema 1 is migrated (entry and brand kept, the rest reset); invalid
log entries are dropped. `?demo-reset` clears it.

Undo semantics: the frame has one undo stack for all window changes, so the
pilot undoes only its own. It counts the snaps it actually sent; the
timeline's undo sends that many window `undo` ops (redo the same with
`redo`); a window that opened into a free half is not an arrangement and is not
undone. When you arrange windows yourself while a task is running or done
(`arrangement-watch.ts` sees a window's box, state or snap change that the
pilot did not send, or you use a toolbar tool), the pilot's undo is withdrawn
rather than undoing your work.
Taking over stops the pilot's clock at once; handing back resumes the running
step. Asking for a new task while taken over hands the desk back.

## Measured

2026-12-09, `kit-check.ts --kit=lotse --strict --budgets` on a **static build**
(`bunx vite build -c vite.config.ts --mode demo --base ./` of 8d5d25e5ed plus
the uncommitted working tree, served by a plain static file server), headless
Chromium, fresh context, German, light, desktop 1440x900 and phone 390x844, on
a machine with no other build or browser running. Times run from the frame's
address being set (painted, ready), from the press to the frame reporting the
entry in front (a module to the front), or from a window op sent to the
frame's report showing it; heap after a forced GC. No `KIT_BUDGET_OVERRIDES`
entry is set: the kit is held to the floor.

| Measure | Floor budget | Desktop (run 1 / run 2) | Phone |
| --- | --- | --- | --- |
| First paint | 3.5 s | 2.53 s / 2.10 s | 2.23 s |
| Ready | 5 s | 3.53 s / 3.10 s | 3.18 s |
| A module to the front, median | 0.8 s | 169 ms / 222 ms (17 entries) | 124 ms (4 entries) |
| A module to the front, slowest | 0.8 s | **809 ms** / 759 ms (Documents) | 218 ms (Chat) |
| Own view (Today) painted | 150 ms | 35 ms / 42 ms | 19 ms |
| One window op, slowest budgeted | 100 ms | 62 ms / 73 ms (minimize) | no windows |
| Heap, 1 window | 220 MB | 132 MB / 132 MB | 124 MB |
| Heap, 4 windows | 280 MB | 187 MB / 187 MB | 152 MB |
| Heap, 8 windows | 400 MB | 209 MB / 209 MB (219 MB at the end) | no windows |

The phone run exits 0 with no budget over. **The first desktop run exits 1:
opening Documents took 809 ms against the 800 ms floor** (a first open of a
module's code; Calendar took 605 ms and Activity 463 ms in the same run). A
second, identical run of the same build exits 0 (Documents 759 ms, Calendar
622 ms). Both runs: one live frame, no Macro navigation in it, no request left
the page, no page or console error, 0 remounts, every window op reacted. The
budget was not loosened; the 9 ms miss is a cold-load sample that passed on
re-run, not a margin the kit has.

Layout spot checks on a dev server (2026-12-09, Kira, Playwright Chromium; not
the budget run above): at 1024x700 the rail's exit row sits at y 658 and
32 px high on one line (viewport 700), the module list is 466 px of a 797 px
scroll height and fades at its bottom edge; at 1440x900 (German) the exit row
is at y 850, 34 px high. On a 390x844 touch phone the Demo button is 40 px wide
and 44 px high (nine buttons share the bar), one button, and a tap opens the
gallery. Alt+Shift+D pressed with the focus in the Macro frame, about 4 s
after the frame first showed text at 1024x700, opened it after 385 ms.

`agent-e2e.ts --chapters= --commands= --gate` was run on a dev server earlier
(exit 0, the plain page cannot open the kit) and not again on the static build.

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: `KitRoot`, launcher, the one live frame, keys, the pilot host over the window ops, the toolbar's wiring, cursor overlay, the 700 px restart |
| `toolbar.tsx` | The toolbar: activity switch, dock with the window tools, command field |
| `toolbar-model.ts` | Pure toolbar logic: tool states and reasons, dock items and order, roving focus, command resolution |
| `desk-fit.ts` | Whether the measured desk holds two windows (halves) |
| `arrangement-watch.ts` | Tells the pilot's own window changes from yours, for scoped undo |
| `text.ts` | Case, accent and word folding for prompts and commands |
| `launcher.tsx` | The launcher entries, their gestures, the Pilot toggle |
| `catalog.ts` | The kit's own view (Today), which entries are Macro's, its own look |
| `icons.tsx` | Inline SVG glyphs drawn for the kit |
| `state.ts` | Saved state (`createKitStore`), validation and migration |
| `pilot-plans.ts` | The scripted plans and the prompt matching (en and de) |
| `pilot-world.ts` | The pilot's view of the demo world (tasks, events, mail) |
| `pilot.ts` | Pure task state: queue, steps, progress, undo counts, log |
| `pilot-runner.ts` | The timer-driven runner over an injected host; the `lotse.pilot_task` span |
| `pilot-cursor.ts` | Where the cursor label sits on the working window |
| `pilot-panel.tsx` | The agent panel: tasks, chips, prompt, take over |
| `timeline.tsx` | The bottom strip with undo and redo |
| `today-view.tsx` | The Today board over `createKitBackend()` |
| `window-chrome.tsx` | The window title bar inside the floating frame |
| `lotse.css` | Every style, scoped under the kit's root |
| `*.test.ts(x)` | Pure logic, the runner, the launcher gestures, the shell over a stand-in frame |
