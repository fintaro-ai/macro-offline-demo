# UIX (UI kit)

UIX is a UI kit over the offline Macro demo, scaffolded by
`demo/scripts/new-ui-kit.ts` and built with the `demo-ui-kit` skill. The
shared kit API is `../kit/README.md`.

## Open it

- `?demo-ui=uix` (no demo tools; remembered until `?demo-ui=macro`)
- `?demo-tools#/variants/uix`
- Demo controls → UI kit variants → UIX

## Genre and ideas

The plainest possible app bar: one row of buttons along the top, the content
below it, nothing else. Every control on the bar is one of Macro's own basic
buttons from the design system (`buttonClasses` in
`@ui/components/Button`): the module in front is a `secondary` button, the
others `ghost`, Search `secondary`, New `primary`, the exit `outline`. The
kit places them and never restyles them (on a phone it only sizes their
touch target to 44 px), so the bar is a live sample of
Macro's button set. Deliberately not taken: a sidebar, windows, a dock, any
motion of its own, or a button style of the kit's own.

## Layout and motion

Layout `pane` (`../shells.ts`).
The live frame fills the pane below a 48 px top bar; a launcher press
switches the module in it. The bar's module groups scroll sideways when they
do not fit; the brand name sits at its start and the commands at its end.
The kit adds no motion: the frame fades in once, and Macro's own button
transitions are the only other movement.

## Launcher

Macro's modules as the frame reports them (`VARIANT_NAV`), grouped by
`moduleGroups`, with Macro's names and icons, then the kit's own views. On a
desktop only the entry in front carries its label (a `secondary` button);
the others are `icon-sm` ghost buttons named and titled by their label, so
every module fits on one bar (`entryVariant`, `entrySize`). A
click opens (or raises) a module, a click on the one in front takes it
home, Shift-click or a middle click opens it as well (a pane has one
module at a time), a 120 ms rest
preloads, Alt+1…9 open entries by number. Every entry carries
`data-kit-launch` and `data-kind`.

## Content

One live frame per session (`LiveFrame`, `createFrameEngine`), never a
lookalike of a Macro screen.
The kit's own view Today (`native-views.tsx`, `data-kit-view`) lists
today's agenda and the open tasks over Macro's API (`createKitBackend`) and
reads again on the variant bridge's revision.

## Brand and assistant

UIX has no colours of its own. Its paper, panels, text, lines and accent are
Macro's own theme tokens (`--color-page`, `--color-panel`, `--color-ink`,
`--color-ink-muted`, `--color-edge`, `--color-accent`), and its light or
dark mode is Macro's live theme mode (`liveThemeMode`), so the bar always
matches Macro in the frame. The **colour menu** at the bar's end (Macro's
own `Dropdown`, its trigger a ghost button) lists every Branding Studio kit
by its full name and applies the one picked (`studio.activate`): the page
recolours at once and Macro in the frame follows through the studio's
storage sync. With follow on (the default) an applied kit also lends its
accent and fonts (`useKitBrand`); under Original Macro the accent is Macro's
own. The colour menu is desktop only; a phone changes brands in the demo
controls. The assistant is the applied brand's house AI, always labelled
an AI.

## Phone and tablet

Phones (700 px and narrower) get the frame in Macro's phone layout above a
bottom bar of the same buttons, icon-only (`icon-md`) on 44 px targets: four modules, the kit's
views, Search and the exit; the
frame loads once more when the width crosses 700 px.

## Keys

Alt+1…9 open launcher entries by number (also pressed inside the frame);
Escape inside the frame leaves a kit view. Typing in a field keeps its keys.

## State

`STORAGE_KEY` in `state.ts` (`macro-demo:world:variant-uix`), schema 1:
the entry shown last and whether the brand is followed. `?demo-reset`
clears it.

## Measured

Static build (`VITE_DEMO_BASE=./ bunx vite build --mode demo`), served by a
plain static server, headless Chrome, 16 December 2026, `kit-check.ts
--strict --plain --budgets`: every run passed, no request left the page, no
page or console error, one live frame, no Macro navigation in it, the plain
URL shows no kit. No `KIT_BUDGET_OVERRIDES` entry. Times in ms, heap in MB.

| Viewport | Locale | Theme | Painted | Ready | Slowest module to front | Today painted | Heap |
| --- | --- | --- | --- | --- | --- | --- | --- |
| desktop | de | light | 2401 | 3503 | 489 | 26 | boot 133 / four 145 / end 178 |
| desktop | en | light | 2322 | 3405 | 455 | 25 | boot 132 / four 144 / end 176 |
| desktop | de | dark | 2267 | 3406 | 518 | 25 | boot 133 / four 145 / end 178 |
| desktop | en | dark | 2598 | 3935 | 568 | 26 | boot 131 / four 143 / end 176 |
| phone | de | light | 2267 | 3186 | 254 | 32 | boot 123 / four 152 / end 153 |
| phone | en | light | 2315 | 3394 | 216 | 33 | boot 121 / four 150 / end 150 |
| phone | de | dark | 2253 | 3255 | 225 | 43 | boot 123 / four 153 / end 153 |
| phone | en | dark | 2515 | 3379 | 200 | 44 | boot 122 / four 151 / end 151 |

The eight runs above predate moving the count badges onto the button
corner and resizing the phone bar to `icon-md` buttons on 44 px
targets; desktop and phone (DE, light) passed again after both (painted
2608 / 2893 ms, ready 3963 / 4283 ms).

After the switch to Macro's theme tokens and the colour menu (17 December
2026): desktop and phone, light and dark (DE) passed again with
`--budgets` (painted 2335 to 3007 ms, ready 3444 to 4381 ms). In a real
browser the colour menu listed all 22 kits, and picking Kira and Alpenblick
recoloured the page and the frame alike (same `--color-page` and
`--color-accent` in both), light and dark, with no page error.

Not measured here: `tsc` over the whole app (the machine's memory ended
it; the kit's tests and the build compile it). Biome, type-aware oxlint and
the repository's ast-grep rules ran clean on `variants/uix`, and
`agent-e2e.ts --gate` passed: the plain page cannot open the kit.

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: `KitRoot`, launcher, the one live frame, keys, the 700 px restart |
| `launcher.tsx` | The launcher entries and their gestures |
| `catalog.ts` | The kit's own views, which entries are Macro's, its own look |
| `icons.tsx` | Inline SVG glyphs drawn for the kit |
| `state.ts` | Saved state (`createKitStore`) |
| `native-views.tsx` | The kit's own views over Macro's API |
| `uix.css` | Every style, scoped under the kit's root |
| `kit.test.ts`, `shell.test.tsx` | Pure logic, and the shell over a stand-in frame |
| `launcher.test.tsx` | The buttons each entry wears, the gestures and the bar's commands |
