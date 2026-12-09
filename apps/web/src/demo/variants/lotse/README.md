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
280 px). The kit has its own exit, so the demo controls island is hidden
(`data-demo-trigger-hidden`) and no longer sits over the panel's Send button. The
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

2026-12-09, `kit-check.ts --kit=lotse --strict` against a vite dev server
(not a static build), headless Chromium, on a shared 16 GB machine with other
builds and a type check running. Desktop de/dark and desktop en/light
(`--plain`, so the plain demo URL showing Macro was checked too) and phone
en/light: exit 0, no failure. One live frame, no Macro navigation in the frame,
no request left the page, no page errors, 0 windows remounted, every window op
reacted (focus, minimize, restore, maximize, snap, overview, desktop). One
console message on desktop: a 403 on a resource request from the dev server
(none on the phone run). `agent-e2e.ts --chapters= --commands= --gate`: exit
0, the plain page cannot open the kit.

Times are dev-server times and over the budgets, as they are for every kit on
this server (desktop en/light: painted 17.7 s, ready 18.7 s, heap at boot
486 MB, with eight windows 574 MB; phone: painted 29.9 s, ready 33.7 s); the
cold module compile dominates. `--budgets` was therefore not meaningful and a
static build was not made (memory). Re-run on a static build before quoting
times. No `KIT_BUDGET_OVERRIDES` entry is set.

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
