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

With the stage on, the title bar shows the name, "Move aside" (to the strip)
and Close, and starts no drag: the page places every window. It learns of the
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
bottom bar with four modules, Search and the exit, 44 px targets, no strip and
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

Not yet measured with `kit-check.ts`: on 8 December 2026 every complete run
on the shared dev server (not a static build) was cut off, by a full page
reload when another kit's files changed under it (`Execution context was
destroyed`), by the machine's load (load average above 20, one headless page
crashed) or by the plain-URL step timing out. A desktop run (German,
light) went through the launcher entries, the four-window and eight-window
passes and the window ops without an exception before the plain-URL step
timed out; it wrote no report, so its strict checks were never evaluated,
there are no numbers, and `--budgets` was not run. No `KIT_BUDGET_OVERRIDES` entry is needed so far. Run
`bun src/demo/scripts/kit-check.ts <static build url> --kit=kulisse --strict
--plain --budgets` (desktop, `--viewport=phone`, `--locale=de|en`,
`--theme=light|dark`) on a static build and put the numbers here.

Seen by hand in a headless browser on the dev server (1440x900, 390x844):
the stage with Mail, Tasks and Home (cards, swap, Shift-click pair, top line,
Separate), the stage switch off (free window with Minimize, Maximize, Close
over the landscape), light and dark, German and English, the phone bar, and
the plain URL showing plain Macro with no kit and no frame. One frame per
page and no Macro navigation in it were visible in each. Not checked: drag to
the stage, the dock's auto-hide in a browser, tablet width, reload with a
saved deck in a browser (the shell test covers the saved deck as modules).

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
