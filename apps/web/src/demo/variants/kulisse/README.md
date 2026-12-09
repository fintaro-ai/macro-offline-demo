# Kulisse (UI kit)

Kulisse is a UI kit over the offline Macro demo: a calm single stage. It was
scaffolded by `demo/scripts/new-ui-kit.ts` and built with the `demo-ui-kit`
skill. The shared kit API is `../kit/README.md`.

## Open it

- `?demo-ui=kulisse` (no demo tools; remembered until `?demo-ui=macro`)
- `?demo-tools#/variants/kulisse`
- Demo controls → UI kit variants → Kulisse

## Genre and ideas

The genre is the calm, single-stage desktop: one window large and centred
with generous margins, every other window waiting as a small card at the side,
a soft landscape behind, and almost no chrome. It is drawn here in the kit's
own design (a warm paper grey, deep ink, one burnt-orange accent) and
copies no product.

Taken from the genre:

- **Centre stage.** The front window (or two windows side by side as a pair)
  fills a rounded plate inset from the edges.
- **A strip of title cards.** Every other window is a card at the left edge:
  Macro's icon, the window's title and a tiny route hint, stacked with a
  little overlap and shaded by depth in plain colour. There are no live
  thumbnails: there is one frame, and nothing may filter or transform it.
- **Swapping.** A click on a card swaps it with the window on the stage; the
  old front takes the card's place. Shift-click (or the card's button, or a
  drop on the stage) shows the card beside the front window as a pair, and the
  strip shows a pair as one grouped card. Shift-click on a grouped card, the
  top line's Separate button or Alt+← separates it again. Hovering a card
  shows its full title.
- **A dock** of Macro's modules (grouped by `moduleGroups`) with Search, New
  and a way back to Macro, which can slide away while idle.
- **A stage switch.** Off, the windows float freely over the landscape
  through the shared float layer; on, the stage places them.

Not taken: live window thumbnails, a clock, a menu bar, per-app menus.

## Layout and motion

Layout `windows` (`../shells.ts`). On desktop and tablet Macro's panes are
the windows of one see-through desk (`?demo-layout=float`, `../kit/float/`);
the kit draws its own title bar (`window-chrome.tsx`, registered in
`../chromes.ts`).

The spatial model is a **deck** kept by the page (`stage.ts`): the group on
the stage (one pane, or two as a pair) and the strip (groups waiting, in a
stable order). Two pure functions join it to the frame:

- `syncDeck`: the frame's window report to the deck (closed panes drop out, a
  new window takes the stage and the old front goes to the top of the strip,
  the window the frame made active takes the stage, a front minimized from
  outside steps aside).
- `planStage`: the deck to window ops. The front fills the stage (a lone pane
  `max`, a pair `left` and `right`), every other shown window is minimized.
  Every op is safe to send twice (`focus`, `snap`, `minimize`), so a stale
  report costs a message, never a flicker.

The stage is centred by insetting the frame's host with CSS (never by moving
it in the DOM; one frame per session). A short follow lock (`FOLLOW_LOCK_MS`)
after the page's own ops, a debounced re-plan (`PLAN_DEBOUNCE_MS`) for
geometry-only reports and a repeat limit for identical plans keep the page
and the frame from chasing each other.

Motion is the kit layer's (`kit/float/motion.ts`): transform and opacity, at
most 420 ms, a 120 ms fade under reduced motion. A swap flies the windows
from or to the card's box (`from` on the op). The page's own motion is the
dock sliding away (transform and opacity); there is no filter or
backdrop-filter anywhere, and no transition on a window's box.

With the stage on, the title bar shows the name (a module's own name in
the interface language, `localWindowTitle`, since Macro names its panes in
English), "Move aside" (to the strip) and Close, and starts no drag: the page places every window. It learns of the
stage from the `ku-stage` class on the page root, which it reads through its
frame element and `PAGE_LOOK_EVENT`.

## Launcher

Macro's modules as the frame reports them (`VARIANT_NAV`), grouped by
`moduleGroups`, as icon-only buttons in a dock at the bottom (the name and the
Alt number show on hover, one fixed label for the page, `tip.tsx`), then
Search and New (`engine.command`). A click brings the module's window to the
stage, or opens one if it has none; a click on the one on the stage takes it
home; Shift-click or a middle click opens a new window; a 120 ms rest
preloads; Alt+1…9 open entries by number. Every entry carries
`data-kit-launch` and `data-kind`, and `data-mark` for a module with windows.
The dock can auto-hide (top line button) and returns when the pointer reaches
the bottom edge or focus enters it.

## Content

One live frame per session (`LiveFrame`, `createFrameEngine`), never a
lookalike of a Macro screen. The kit has no views of its own
(`NATIVE_VIEWS` is empty): everything on the stage is Macro.

## Brand and assistant

The kit's own accent and radius (`OWN_LOOK` in `catalog.ts`) as `--kit-*`
tokens; an applied Branding Studio kit lends its accent and fonts
(`useKitBrand`, followed by default), and its name shows in the top line. The
kit shows no assistant. Light and dark follow the system scheme (the landscape
is one drawing, `landscape.tsx`, coloured by CSS variables).

## Phone and tablet

Phones (700 px and narrower) get the frame in Macro's phone layout above a
bottom bar with four modules, Search, New and the exit, 44 px targets, no strip and
no landscape; the frame loads once more when the width crosses 700 px.
Tablets keep the window desktop with every window maximized (halves from
1024 px, `fitPolicy`): the stage stays, a pair needs 1024 px, so below that a
card swaps instead of pairing and the strip is narrower, titles only.

## Keys

Alt+1…9 open dock entries by number; Escape goes back to the window that was
on the stage before; Alt+` and Alt+Shift+` bring the next or the previous
waiting window to the stage; Alt+→ shows the next waiting window beside the
front one, Alt+← separates a pair; Alt+M sends the front window aside, Alt+W
closes it, Alt+D turns the stage off and on again, Alt+O is the overview on
the free desktop. All keys are read by key position (`event.code`) and also work while
Macro has the focus (`VARIANT_KEY`). Typing in a field keeps its keys.

## State

`STORAGE_KEY` in `state.ts` (`macro-demo:world:variant-kulisse`), schema 2:
the entry shown last, whether the brand is followed, whether the stage is on,
the dock's auto-hide and the deck as modules (never pane ids, which change
with every load; ids checked, groups of one or two, at most 8 windows). A
schema 1 save keeps its first two fields and takes the defaults for the rest;
any other schema starts fresh. The next visit puts the saved windows back over
the first frame (`deckFromSaved`). `?demo-reset` clears it.

## Measured

9 December 2026, `kit-check.ts --strict --plain` on a **dev server** (Vite,
unbundled, headless Chromium, 1440x900 and 390x844) with the whole matrix: desktop and
phone, `--locale=de|en`, `--theme=light|dark`, eight runs. All eight pass
(no request left the page, no page error, one live frame, no Macro
navigation in it, no window remounted in the window ops, no kit on the plain
URL, every launcher entry came to the front). The one desktop run that did not
reach a report (the browser was killed by the machine running out of memory
at the plain-URL step) was run again and passed. Each desktop run logs one console
error, a 403 from the dev server for a font in the shared `node_modules`
(outside its file root); it comes from the dev setup, not the kit.

**Budgets: not measured (dev server).** `--budgets` needs a static build
(`bunx vite build -c vite.config.ts --mode demo --base ./`), which the machine
could not hold next to the other work. The dev server loads every module on
its own, so the numbers below are for orientation only; paint, ready and the
heap are over the floor budgets (paint and ready by 4 to 10 times, heap by
more than 2 times), which says nothing about the built kit. No
`KIT_BUDGET_OVERRIDES` entry is set.

| Measure | Floor budget | Dev server, desktop (4 runs) | Dev server, phone (4 runs) |
| --- | --- | --- | --- |
| First paint | 3.5 s | 13.8 to 36.5 s | 14.4 to 31.3 s |
| Ready | 5 s | 14.9 to 37.5 s | 16.4 to 34.3 s |
| A module to the front, median | 0.8 s | 184 to 214 ms | 121 to 127 ms |
| A module to the front, slowest | 0.8 s | 649 to 1789 ms (the 1.8 s one was Calendar, cold) | 154 to 180 ms |
| One window op, slowest | 100 ms | 77 to 129 ms (overview on 129 ms) | none (no windows) |
| Heap, 1 window | 220 MB | 485 to 487 MB | 477 to 480 MB (modules only) |
| Heap, 4 windows | 280 MB | 548 to 551 MB | 493 to 514 MB |
| Heap, 8 windows | 400 MB | 576 to 579 MB | none |

Desktop runs went through 17 launcher entries (all `front`), the four- and
eight-window passes and 11 window ops (8 with a measured reaction, 3 already
in place), 0 remounts. Phone runs went through the 4 entries of the bar
(3 `front`, Home already in front).

Seen by hand in a headless browser on the dev server (1440x900 and 390x844,
German and English, light and dark), with screenshots looked at:

- **Escape.** From inside Macro's content (a focused field in the frame, a
  click on a plain spot) the stage does not change. From the kit's own chrome
  (a focused top-line button, or the page body) it goes back to the window
  before, and again to the one before that. Two defects were found here and
  fixed: a window opened from the dock did not set the window to go back to,
  and a report that still had the new front minimized turned the step back
  into a rotation (`frontWasShown`).
- **Phone.** The bar has Home, Email, Chat, Tasks, Search, New and the exit,
  each 44x44 px; New is visible and opens Macro's "Create new" sheet (German:
  "Neu erstellen"), which Escape closes.
- **Dock zone.** The strip along the bottom edge passes every click to the
  frame, except the 140x14 px handle in the middle, which takes the pointer on
  purpose (the frame never sees a pointer move, so it must show the dock);
  there a click on content at the very bottom edge does not reach the frame.
  Checked with `elementFromPoint` at 15 points on the bottom 12 px, stage on
  and off, with the dock hidden.
- **German.** The kit's own text (dock, strip, top line, title bar buttons,
  tooltips) is German. The window title bar showed Macro's English names
  ("Tasks", "Home", "Email", "Channels") in the German run; it now shows the
  module's name in the interface language (`localWindowTitle`). Text inside
  Macro's own screens that Macro has not translated (for example "Filter by
  Compliance" or "Show reading pane") is Macro's, not the kit's.

`agent-e2e.ts --chapters= --commands= --gate` passes on the dev server on
desktop and phone, German and English: a page without `?demo-tools` shows
nothing of the agent, the demo shell or the kit route.

Not checked: tablet width, drag to the stage, the dock's auto-hide timing,
reload with a saved deck in a browser (the shell test covers the saved deck
as modules), `--budgets`.

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: `KitRoot`, the stage wiring (deck, reconcile, plan), dock, keys, the one live frame, the 700 px restart |
| `stage.ts` | Pure stage rules: deck, sync, plan, swap, pair, split, cards, saved deck |
| `keys.ts` | The page's keys by key position |
| `launcher.tsx` | The dock entries and their gestures |
| `strip.tsx` | The strip of title cards and their gestures |
| `topline.tsx` | The thin top line: name, stage titles, stage switch, dock auto-hide, exit |
| `tip.tsx` | The one hover label |
| `landscape.tsx` | The backdrop, inline SVG |
| `catalog.ts` | Which entries are Macro's (all of them), the kit's own look |
| `icons.tsx` | Inline SVG glyphs drawn for the kit |
| `state.ts` | Saved state (`createKitStore`), schema 2 with a migration from 1 |
| `window-chrome.tsx` | The window title bar inside the floating frame |
| `kulisse.css` | Every style, scoped under the kit's root |
| `kit.test.ts`, `stage.test.ts`, `launcher.test.tsx`, `strip.test.tsx`, `shell.test.tsx` | State and keys, the stage rules, the dock and strip gestures, the shell over a stand-in frame |
