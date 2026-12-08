# Fensterbank (UI kit)

Fensterbank is a UI kit over the offline Macro demo, scaffolded by
`demo/scripts/new-ui-kit.ts` and built with the `demo-ui-kit` skill. The
shared kit API is `../kit/README.md`.

## Open it

- `?demo-ui=fensterbank` (no demo tools; remembered until `?demo-ui=macro`)
- `?demo-tools#/variants/fensterbank`
- Demo controls → UI kit variants → Fensterbank

## Genre and ideas

TODO(kit): the genre in your own words (never a product name), the ideas
taken from it, and what was deliberately not taken.

## Layout and motion

Layout `windows` (`../shells.ts`).
On desktop and tablet Macro's panes are the windows of a see-through desk
(`?demo-layout=float`, `../kit/float/`); the kit draws its own title bar
(`window-chrome.tsx`, registered in `../chromes.ts`). Motion is the kit
layer's (`kit/float/motion.ts`): transform and opacity, at most 420 ms, a
120 ms fade under reduced motion.

TODO(kit): describe the spatial model and any motion of the kit's own.

## Launcher

Macro's modules as the frame reports them (`VARIANT_NAV`), grouped by
`moduleGroups`, with Macro's names and icons, then the kit's own views. A
click opens (or raises) a module, a click on the one in front takes it
home, Shift-click or a middle click opens a new window, a 120 ms rest
preloads, Alt+1…9 open entries by number. Every entry carries
`data-kit-launch` and `data-kind`.

## Content

One live frame per session (`LiveFrame`, `createFrameEngine`), never a
lookalike of a Macro screen.

## Brand and assistant

The kit's own accent and radius (`OWN_LOOK` in `catalog.ts`) as `--kit-*`
tokens; an applied Branding Studio kit lends its accent and fonts
(`useKitBrand`, followed by default). The house AI, where the kit shows
one, is the brand's AI persona (`kitAssistant`, `PersonaAvatar`), always
labelled an AI.

## Phone and tablet

Phones (700 px and narrower) get the frame in Macro's phone layout above a
bottom bar with four modules, the kit's views, Search and the exit; the
frame loads once more when the width crosses 700 px.
Tablets keep the window desktop, every window maximized (halves from
1024 px, `fitPolicy`).

## Keys

Alt+1…9 open launcher entries by number (also pressed inside the frame);
Escape inside the frame leaves a kit view. Typing in a field keeps its keys.

## State

`STORAGE_KEY` in `state.ts` (`macro-demo:world:variant-fensterbank`), schema 1:
the entry shown last and whether the brand is followed. `?demo-reset`
clears it.

## Measured

TODO(kit): the `kit-check.ts` numbers (desktop and phone, `--budgets` on a
static build) with the date, and any `KIT_BUDGET_OVERRIDES` entry.

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: `KitRoot`, launcher, the one live frame, keys, the 700 px restart |
| `launcher.tsx` | The launcher entries and their gestures |
| `catalog.ts` | The kit's own views, which entries are Macro's, its own look |
| `icons.tsx` | Inline SVG glyphs drawn for the kit |
| `state.ts` | Saved state (`createKitStore`) |
| `window-chrome.tsx` | The window title bar inside the floating frame |
| `fensterbank.css` | Every style, scoped under the kit's root |
| `kit.test.ts`, `shell.test.tsx` | Pure logic, and the shell over a stand-in frame |
