---
name: demo-ui-kit
description: Build a new UI kit (a whole other interface over the offline Macro demo, in apps/web/src/demo/variants) in one pass, in the window layout (Macro's panes as floating windows) or the pane layout (one fixed content pane), from the new-ui-kit scaffold to a checked, documented kit. Use when asked for a new UI kit, a new look, theme or shell for the demo ("make it feel like a classic desktop", "like a mail client", "a kiosk"), or a second kit beside Warmthunder. Any model can follow it.
---

# Build a UI kit over Macro in one pass

A UI kit is another interface over the same demo world: its own launcher,
layout, motion and views, with **Macro's own screens as the content**. This
skill fixes the frame: which files you may touch, which bridge drives Macro,
and which checks prove the result. The look and the experience inside that
frame are yours. Warmthunder (`apps/web/src/demo/variants/warmthunder/`) is
the reference kit, in both layouts.

Paths below are relative to `apps/web/src/demo/` unless they start with
`apps/`, `docs/` or `.agents/`.

## 1. Read first

1. The `demo-ui` skill, section "Variants / UI kits" (and its design rules).
2. `README.md`, section "UI kit variants (`variants/`)".
3. `variants/kit/README.md`: the model, the frame engine, window ops, the
   shared pieces, the rules and the budgets.
4. `variants/warmthunder/README.md`: both layouts in use.

## 2. Inputs

| Input | Example | Used for |
| --- | --- | --- |
| Id | `nordlicht` (`^[a-z][a-z0-9-]{2,23}$`) | Folder, `?demo-ui=<id>`, `data-kit`, CSS root |
| Name | `Nordlicht`: invented, never a real product or company | Panel, launcher, README |
| Layout | `windows` (Macro's panes float as windows over the kit's desk) or `pane` (the frame in one fixed pane of the kit's layout) | Scaffold skeleton |
| Brief | "a calm desk with a dock on the left and overlapping windows" | Shell, launcher, motion, tokens |
| Brand | own tokens (default), following an applied Branding Studio kit | `OWN_LOOK`, `useKitBrand` |
| Own views | up to 3, e.g. "a today board" | `native-views.tsx` over Macro's API |

Ask once for what is missing, then work. When the request is a voice
transcript, state your reading of the brief in one line and go.

## 3. The fixed frame

### Genre, never a product

- A brief that names a product is read as its **genre**: "a classic desktop
  OS", "a mail client with a folder tree and a reading pane". Build the
  genre's ideas in your own design.
- Never take the product's name, logo, icons, wallpapers, sounds, fonts,
  colour scheme, exact measurements, window controls, text, CSS or code.
  Nothing may pass for that product or its maker. No third-party name appears
  in the interface, code, comments, tests, commits or docs.
- Fetch nothing about it: no screenshots, CSS, SVGs or fonts, and no request
  to its site. Work from memory or public descriptions only.
- The kit's name is invented.

### Persona

- The house AI is the active brand's AI persona (`kitAssistant`,
  `PersonaAvatar`, `assistantLabel` in `variants/kit/`). It is always
  labelled an AI, never a person.
- A persona never wears another brand's colours (Kira never in Fintaro's).

### Files you may touch

| Path | What |
| --- | --- |
| `variants/<id>/**` | All of the kit |
| `variants/registry.ts`, `variants/shells.ts` | One entry each; the scaffold writes them |
| `variants/chromes.ts` | One entry for a windows kit's title bar; the scaffold writes it |
| `variants/kit/contract.ts` | Optional: one `KIT_BUDGET_OVERRIDES` entry for the kit's id, nothing else |
| `apps/web/src/lib/i18n/locales/en/demo-variants.ts`, `apps/web/src/lib/i18n/locales/de.ts` | The kit's `demoVariants` keys, all starting with its camel id (`nordlichtSearch`) |
| `settings/link.ts` | Optional: one ready-made link preset (`ui: '<id>'`) |
| `README.md` ("UI kit variants") | One line for the kit |
| `docs/demo/STATUS.md` | One row for the kit |

Leave everything else alone, in particular:

- Macro's components and routes;
- `Layout.tsx`, `SplitLayout.tsx` and the `frame-*` files;
- `variants/kit/**` (apart from the one budget entry above);
- other kits' folders.

When a kit needs a new bridge message or shared piece, stop. Propose it as
its own change to `variants/kit/`, with tests, and build the kit on it
afterwards.

### Content is always the real app

- **Macro's content** is the real app in exactly **one** chromeless, same-origin
  frame per session (`LiveFrame` driven by `createFrameEngine`).
  - Never draw a lookalike of a Macro screen.
  - Never reach into the frame's DOM, and never restyle Macro inside it.
  - Windows are Macro's own split panes, floating in that one frame
    (`float: true`). There is never a frame per window or per view.
- **Your own views** run over Macro's API (`createKitBackend()`). They read
  again on the variant bridge's revision (`startVariantBridge(...).onApplied`).
- **The launcher** shows Macro's modules from the frame's report
  (`liveModules(engine.state.nav, isLive)` grouped by `moduleGroups`), with
  Macro's names and icons (`moduleMeta`, `MacroIcon`). Your own views follow
  as their own group. Never keep a module list of your own.

### Speed

- **One frame per session.** Never move it in the document, because that
  loads it again. Hide it with `visibility` and `inert`.
- No `filter` or `backdrop-filter` on the frame or on windows.
- Move windows only through `variants/kit/float/motion.ts`:
  - transform and opacity only;
  - at most 420 ms;
  - a 120 ms fade under reduced motion;
  - never a CSS transition on a window's box.
- Budgets: `kitBudgets(<id>)` in `variants/kit/contract.ts`. The floor is:

  | Measure | Budget |
  | --- | --- |
  | First paint | 3.5 s |
  | Ready | 5 s |
  | A module to the front | 0.8 s |
  | Own view painted | 150 ms |
  | One window op | 100 ms |
  | Heap: 1 window / 4 windows / 8 windows | 220 / 280 / 400 MB |

  A kit may hold itself to tighter numbers with its own entry in
  `KIT_BUDGET_OVERRIDES` (`variants/kit/contract.ts`).
- A windows desk has a soft cap of 8 windows (`WINDOW_SOFT_CAP`).

### Self-contained and offline

- **CSS:** one file, `variants/<id>/<id>.css`, with classes starting
  `<short>-`. Scope every rule:
  - page styles under `[data-kit='<id>']`; the root's own rules also name
    its class, because a floating frame's `<html>` carries `data-kit` too;
  - window chrome under `[data-kit-float][data-kit='<id>']`.

  Never use `data-demo-variant` in selectors, `@import`, or a remote `url()`.
- **Assets:** inline SVG only (`icons.tsx`) or Macro's own icons. No raster
  files and no emoji as icons.
- **Fonts:** Inter or a Branding Studio font (`--kit-font-body`).
- **Text:** every visible string goes through `t('demoVariants.<camel>…')`,
  in German (formal Sie, `apps/web/src/lib/i18n/glossary.md`) and in English.
- **Phone layout** (700 px and narrower): Macro's phone layout in the frame,
  your own bottom navigation outside it, and 44 px targets.
- **Tablets** (701 to 1199 px): a windows desk maximizes every window, with
  halves from 1024 px (`fitPolicy`).
- **Exit:** a way back to Macro (`onExit`) is always reachable.
- **Access:** demo builds only. `variants/access.ts` decides who may open
  the route, and the plain demo URL stays Macro.

## 4. The bridge API

Drive Macro only through the engine (`variants/kit/frame-engine.ts`). Never
post raw messages yourself or add listeners of your own.

| Call | Message | Meaning |
| --- | --- | --- |
| `show(id, route?)` | `VARIANT_VIEW` / `VARIANT_ROUTE` | Press a module as its sidebar row would, or open a route there. Returns false if it was shown already. |
| `preload(id)` | `VARIANT_VIEW` + `preload` | Load a module's code. Use it on a 120 ms pointer rest; after ready, the remaining modules load one per idle callback. |
| `command('search' \| 'create')` | `VARIANT_COMMAND` | Macro's command menu or New menu |
| `send(message, to?)` | any | Post now, or hold until the first `VARIANT_NAV`; the latest held navigation wins |
| `window(op, { trace })` | `VARIANT_WINDOW` | A window op (`open`, `route`, `focus`, `minimize`, `restore`, `maximize`, `close`, `snap`, `arrange`, `overview`, `desktop`, `undo`, `redo`, `restore-layout`, `native`) |
| `window('native', …)` | `VARIANT_WINDOW` | Only Warmthunder's own views (`VariantNativeView`: board, notes, agenda), drawn in the frame by `warmthunder/native-window.tsx`. A new kit never uses it: it draws its own views on the page, above the frame, as the scaffold does |
| `windows()` | `VARIANT_WINDOWS` | The floating frame's windows, back to front |
| `nav`, `location` | `VARIANT_NAV`, `VARIANT_LOCATION` | The frame's report of modules and route |
| `painted`, `ready` | `VARIANT_PAINTED`, `FRAME_READY` | Lift the poster at painted; treat ready as settled |
| `reload` | `pagehide` | The frame's document went away |
| `restart(phone, tab, href, route?)` | | A new frame in the other layout, once per 700 px crossing |
| `onKey` (a `LiveFrame` prop) | `VARIANT_KEY` | Alt+1…9, Alt+F, Escape and the window keys, pressed inside the frame |

## 5. One-shot procedure

1. **Scaffold.** From `apps/web`:

   ```sh
   bun src/demo/scripts/new-ui-kit.ts --id <id> --name "<Name>" --layout pane|windows \
     [--short <2-3 letters>] [--hint-en "…"] [--hint-de "…"] [--native today|none] [--dry-run]
   ```

   - Start with `--dry-run` to see the plan.
   - A real run writes a working kit and registers it: launcher, the one live
     frame, phone layout, state, a Today view, CSS, README and tests.
   - It edits the shared files only at their anchors and changes nothing
     when an anchor is missing (exit 3).
   - Open `?demo-ui=<id>` once and see the skeleton work before changing
     the look.
2. **Shell** (`shell.tsx`). Build the brief's spatial model around the
   frame host. Keep these exactly as scaffolded:
   - `KitRoot`;
   - the engine and its wiring;
   - the keyed `LiveFrame`, inside `<Show when={engine.start()} keyed>`;
   - the 700 px restart.
3. **Launcher** (`launcher.tsx`). Draw the groups your way: a dock, a start
   menu, a folder tree. Keep the gestures and attributes:
   - a click opens or raises an entry;
   - a click on the window in front takes it home;
   - Shift-click or a middle click opens a new window;
   - a 120 ms rest preloads;
   - Alt+1…9 open entries by number;
   - Search and New call `engine.command`;
   - every entry carries `data-kit-launch` and `data-kind`.
4. **Windows** (windows layout only). Draw your title bar in
   `window-chrome.tsx`. It receives `FloatChromeProps`, keeps
   `kit-float-title` for the shared hit areas, and is registered in
   `variants/chromes.ts`. Placement, snapping and motion stay the kit layer's.
5. **Own views.** At most three, each over `createKitBackend()`. Each root
   carries `data-kit-view="<id>"`. A write shows in Macro's live view, and
   Macro's changes show in yours. Draw them on the page, above the frame
   (the frame host goes `inert` meanwhile), on a windows desk too, as the
   scaffold does: the `native` window op covers only Warmthunder's views.
   The launcher entry is `aria-current="page"` while its view shows; that
   and the root on the page are what `kit-check.ts` takes as in front.
6. **Brand.**
   - Set your own accent and radius in `OWN_LOOK` (`catalog.ts`) and the
     tokens in the CSS root, light and dark.
   - With follow on (the default), `useKitBrand` lends an applied Branding
     Studio kit's accent and fonts. Under Original Macro the kit keeps its
     own look.
7. **Texts.** Replace and extend the scaffold's keys in English and German
   together, then run `bun run i18n:status --accept de`.
8. **Tests.** Keep the scaffold's tests green. Add tests for your pure logic
   (layout rules, grouping, state validation and migration) and for the
   launcher's gestures.
9. **README** (`variants/<id>/README.md`). Write every `TODO(kit)`; the
   required headings are in section 7. Then add the kit's line to
   `README.md` and its row to `docs/demo/STATUS.md`.
10. **Commit** on the feature branch, staging paths explicitly:
    `feat(demo): add the <Name> UI kit`.

## 6. Acceptance checklist

Run these on the final code, from `apps/web`.

- [ ] `bunx vitest run --project demo src/demo/variants src/demo/scripts/new-ui-kit.test.ts`
      is green: your kit, `kits.test.ts` unchanged, `shells.test.ts`,
      `chromes.test.tsx`.
- [ ] `bun run i18n:status` shows nothing missing or stale for German.
- [ ] TypeScript reports no errors (`bunx tsc --noEmit`, or the worktree's
      own tsc wrapper).
- [ ] `just check` is clean: biome, oxlint and ast-grep.
- [ ] `bun src/demo/scripts/kit-check.ts <url> --kit=<id> --strict --plain`
      passes on desktop and on phone (`--viewport=phone`).
- [ ] It also passes with `--locale=de` and `--locale=en`, and with
      `--theme=light` and `--theme=dark`.
- [ ] `--budgets` passes on a static build
      (`bunx vite build -c vite.config.ts --mode demo --base ./`, served by
      any static server).
- [ ] `bun src/demo/agent/e2e/agent-e2e.ts <url> --chapters= --commands= --gate`
      passes: the plain page cannot open the kit.
- [ ] The plain demo URL in a fresh context still shows Macro.
- [ ] You opened and looked at every screenshot:
  - the launcher;
  - a module in a window or the pane;
  - an own view;
  - the phone layout;
  - dark mode;
  - Macro's navigation absent from the frame;
  - no third-party mark anywhere;
  - no English text in the German run.
- [ ] `git diff --stat` lists only the files from "Files you may touch".
- [ ] The README's Measured section records the numbers, with the date.

## 7. README headings

`variants/kits.test.ts` checks these `##` headings, in this order
(`KIT_README_HEADINGS` in `variants/kit/contract.ts`), and that no
`TODO(kit)` is left:

1. Open it
2. Genre and ideas: the genre in your own words, and what you deliberately
   did not take
3. Layout and motion
4. Launcher
5. Content
6. Brand and assistant
7. Phone and tablet
8. Keys
9. State: the storage key and schema
10. Measured: the `kit-check.ts` numbers, with the date
11. Map: a table of the files

## 8. Gotchas

- **A see-through frame takes the frame element's `color-scheme`.** Set
  `color-scheme` on the kit root for each theme (the scaffold does), or the
  frame paints an opaque background in the wrong mode.
- **The launcher paints before the frame reports.** `liveModules` draws from
  `DEMO_NAV_ORDER` until the first `VARIANT_NAV`, so the launcher paints at
  once. Held messages go out on that first report.
- **Restart once per crossing.** Crossing 700 px restarts the frame once in
  the other layout; never restart on every resize.
- **The kit page runs outside `AppProviders`.** Macro's contexts and its
  account language sync are absent there; `page-language.ts` keeps the
  language.
- **Read Alt keys by `event.code`**, because macOS changes `event.key` under
  Alt. A field being typed in keeps its keys (`typingIn`).
- **Keep the demo controls island's corner free**, or set
  `data-demo-trigger-hidden` on the root when the kit has its own exit.
- **A scaffolded README fails `kits.test.ts` on purpose** until every
  `TODO(kit)` is written.
