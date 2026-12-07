# Warmthunder: a UI kit on top of Macro

Warmthunder is an example of a different interface built on Macro: a calm
window manager with a rail, a dock, a stage of windows, a command bar, an
overview and a desktop. It exists to show the two ways of building on Macro,
side by side, on the same data. Use it as a template for further variants.

Open it in a demo build:

- **Shareable link, no demo tools:** `http://localhost:3071/?demo-ui=warmthunder`.
  The installer reads `?demo-ui` once (`variants/ui-request.ts`), removes it,
  remembers the kit under the world prefix and moves the page to
  `#/variants/warmthunder`, so the address stays clean and a reload stays in
  the kit. `?demo-ui=macro` forgets it, and `?demo-reset` forgets it with the
  worlds. It combines with the other link parameters, e.g.
  `?demo-ui=warmthunder&demo-brand=kira&demo-locale=de` for Warmthunder in the
  Kira brand. **Tailor the demo → Link for the next visitor** builds it
  (**Interface**, or the ready-made **Warmthunder** link).
- **With the demo's tools:** `?demo-tools#/variants/warmthunder`, or **Demo
  controls → UI kit variants → Warmthunder**.

Without either the route sends the page home and the panel entry does not
exist (`variants/access.ts`: tools for every variant, a `?demo-ui` link for
the one it named); the gate check (`agent/e2e/gate.ts`, `--gate`) asserts
this for the plain page. Macro's own screens are unchanged either way.

## Brand and assistant

Warmthunder keeps its own name, layout, wallpapers and shapes. A Branding
Studio kit other than Original Macro lends it (`brand.ts`, read from the
studio's active kit, so it follows a kit switched while the kit is open):

- the mode's lead colour as the accent and the colour on it
  (`--accent`, `--accent-ink`),
- the kit's body and heading fonts (`--wt-font-body`, `--wt-font-heading`;
  the Warmthunder wordmark keeps its own type),
- the kit's mark in the rail's brand button and its product name in the meta
  row.

**Settings → Appearance → Follow the … brand** (`followBrand`, on by default)
turns it off; under Original Macro the switch is not shown and Warmthunder
looks as it always did.

The command bar starts with the desktop's assistant: the brand's house AI
(`agent/persona`): Kira under the Kira kits, Fintaro under the Fintaro kits
and Fintaro, the demo's live agent, under every other kit. Its chip shows the
avatar, the name and the AI label (`assistant.tsx`); it never reads as a
person. The chip opens a card with the business process (`process.ts`): book
an appointment (booking links, Calendar window), write to the company (Mail
window), prepare the offer (Documents window), send the contract (Contracts,
Documents window). A step brings the Macro live space forward, puts the
window in front and opens the route in its frame, at once or as soon as the
frame is ready, so the process is played in the real Macro screens (the same
ones the main demo and its live agent use). A step whose part the demo
settings hide is left out. The palette and the command bar find the
assistant and every step too ("vertrag", "booking", the persona's name).
Nothing here calls a model or the network.

## Two ways to build on Macro

| | Shell around Macro | Macro as the backend |
| --- | --- | --- |
| Space | **Macro live** (Mail, Documents, Channels, Tasks, Calendar) | **Macro as backend** (Task board, Notes, Agenda) |
| What draws the content | The Macro app itself, in a same-origin frame | The kit's own components (`native-views.tsx`) |
| How it gets data | Like the app: the frame *is* the app | Macro's API: the endpoints the app calls (`data/macro-backend.ts`) |
| What you own | Window chrome, layout, motion, commands | All of the UI; Macro owns the data |
| Cost per window | A whole app instance (frames load one at a time, at most 3 on desktop and 1 on a phone) | One component and a few requests |
| When to use | Re-skin or re-arrange Macro without rewriting its views | A focused surface of your own (a board, a widget, a kiosk) |

Both work on one world: a task ticked off on the board shows as done in the
live Tasks window at once, and a task completed there moves on the board.

### Shell around Macro (`live-frame.tsx`)

A live window is the app at a route, framed: `liveFrameUrl('/mail', phone)`
gives this page's address with
`?demo-variant-frame=warmthunder&demo-clean=1&demo-chrome=none` (plus
`&demo-frame=phone` on a phone) and `#/mail`. The frame:

- boots without demo chrome and joins the variant bridge
  (`variants/frame-env.ts`, `startVariantBridge`): every write in any frame or
  in the page reaches the others;
- draws none of Macro's navigation chrome (`?demo-chrome=none`,
  `demoFrameChromeless` in `mode.ts`): no single sidebar, rail or phone dock,
  and the content card fills the frame. Two guarded lines in `Layout.tsx` and
  one in `SplitLayout.tsx` do it, inert outside a framed demo with the
  parameter;
- mounts `FrameNavBridge` (`variants/frame-nav.tsx`) where the sidebar sat: it
  reports the modules the sidebar would list, the one shown and their unread
  state (`VARIANT_NAV`), presses a module as its sidebar row would
  (`VARIANT_VIEW`; Shift with `split`, `preload` on hover; the module already
  shown opens its home route, in the active split only when there are
  several), opens Macro's command menu or New menu (`VARIANT_COMMAND`), and
  forwards Alt+1…9, Alt+F and Escape pressed inside it (`VARIANT_KEY`; Alt+F
  is the page's here, not Macro's favorite key; Alt keys typed into a field
  or editor stay there, since Option+digit types `[`, `|`, `{` on a German
  Mac);
- says when its first view has drawn (`VARIANT_PAINTED`; the poster fades
  and the frame shows itself then) and when the demo backend has gone quiet as well (`FRAME_READY`;
  `variants/frame-readiness.ts`, files the route warm-up prefetches do not
  hold it back), and reports the route it shows (`VARIANT_LOCATION`); the
  shell opens routes in it with `VARIANT_ROUTE`. The whole message table is
  in `variants/frame-messages.ts`. Messages are taken only from the frame's
  own window.

`LiveFrame` takes `onPainted`, `onReady`, `onNav`, `onKey` and `onLocation`,
and hands `connect` a function that posts any of those messages to the
frame. The span `warmthunder.frame_boot` runs from the address set to ready,
with an event and `frame.painted_ms` at the first paint.

Before a frame starts, the page writes its world to storage
(`getDemoStore().flush()`), so the frame loads what the page shows.

Frames load one at a time (`mayStart` in `shell.tsx`): a frame starts only
while no other is still loading, also when a window both spaces show keeps its
frame across a space switch. Two copies of the app loading at once have
requests refused ("insufficient resources", see `booking/frame-ready.ts`). A
frame that has drawn nothing after 12 s loads once more; one that never says
it is ready is shown after 20 s.

Moving an iframe in the document loads it again, so the window layer renders
every window of every space in one fixed slot each (`.wt-window-slot`,
`display: contents`) and a space change only shows and hides windows. A frame
whose document goes anyway (`pagehide`) is marked not ready again
(`onReload`), so its poster returns and no other frame starts beside it.
Frames no longer wait for the page's own files first: the page sets the first
frame's address right after it wrote its world.

### Macro as the backend (`data/`)

`createMacroBackend(transport)` is the kit's whole data layer: list tasks, tick
one off, list and create notes, read the agenda. It knows nothing of
Warmthunder's look. `httpTransport()` posts to the app's service hosts
(`SERVER_HOSTS`), signed in by the session cookie as the SDK is; in the offline
demo the demo network answers the same URLs from the handlers the app's own
requests reach, so nothing leaves the browser. Tests pass a stand-in transport
(`data/macro-backend.test.ts`).

When Macro's data changes elsewhere (a live window, another tab), the bridge's
`onApplied` bumps a revision and the native views read again
(`createMacroRead` in `native-views.tsx`).

## Introduction and focus

When the kit opens fresh in a browser, an introduction ("Einstieg") runs: the
desktop starts calm and empty, then the windows of the current space arrive
one by one, each with a short caption (what it is, live Macro or Macro data),
and a last card explains the two spaces. Steps move on by themselves
(`INTRO_CALM_MS`, `INTRO_WINDOW_MS`); the card has Next and Skip, Escape
skips, and arranging anything (a dock click, a layout, a space) takes over.
The introduction saves nothing of its own: the shell lays out
`introView(…)` instead of the space while it runs, and only marks it seen
(`introSeen` in the kit's state) when it ends. Undo and Reset keep that mark;
**Settings → Focus → Show the introduction again** or the palette command
**Show the introduction** runs it again.

Focus blur: windows that are shown but not in front (the stage thumbnails,
the second window of Duo, the other windows of Free) soften and dim like a
shallow depth of field (`frameDepth`, `[data-depth='back']` in the CSS);
hovering one with a pointer brings it half back. Phones get a lighter blur,
and with reduced motion (the system's or the kit's setting) everything
switches at once. Both are settings under **Settings → Focus**:

| Setting | Default | What it does |
| --- | --- | --- |
| Blur windows out of focus (`focusBlur`) | on | The depth of field above |
| Follow the brand (`followBrand`, Appearance) | on | An applied kit's colour, fonts and mark (see Brand and assistant) |
| Build the desktop step by step (`introReveal`) | on | Off: the introduction starts with every window on the stage and walks the focus through them |

Link parameters (before the hash, or in the hash's query), read by
`readIntroLink` in `intro.ts`:

| Parameter | Effect |
| --- | --- |
| `wt-intro=1` / `wt-intro=0` | Run the introduction on this load / never on this load |
| `wt-reveal=1\|0` | Writes `introReveal` into the kit's settings |
| `wt-focus=1\|0` | Writes `focusBlur` into the kit's settings |

Example: `?demo-tools&wt-intro=1&wt-focus=1#/variants/warmthunder`. Under
automation (`navigator.webdriver`) the introduction does not start by itself;
`wt-intro=1` starts it there too. The demo-wide focus mode (`?demo-focus`,
`demo/focus`) also reaches the kit, for the load only and below any `wt-*`
parameter (`introFromFocusMode`): `focus` and `stage` turn the blur on,
`reveal` builds the desktop up step by step, `classic` and `quiet` leave the
kit's settings as they are.

A live window beyond the live-frame limit (3 on desktop, 1 on a phone; Free
and phone Duo can show more) says it is resting and opens when clicked,
instead of showing "Opening …" for good. The window in focus always takes a
frame first (`frontIds` in `layout.ts`), whatever its stacking: phone Duo puts
the second window above it.

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: state, live-frame pool, actions, keyboard, render |
| `window-frame.tsx` | One window: title bar, controls, resize grip |
| `live-frame.tsx` | A live window's frame and its messages |
| `native-views.tsx` | Task board, Notes and Agenda over `MacroBackend` |
| `dialogs.tsx` | Settings, History and the command palette |
| `intro.ts`, `intro-card.tsx` | The introduction's steps, view, link and start rule, the focus depth; its caption card |
| `layout.ts` | Pure geometry: stage, duo and free layouts, snapping, constraints |
| `state.ts`, `history.ts` | Persisted kit state (`localStorage`), undo and redo |
| `commands.ts` | Command matching for the bar and the palette (DE and EN keywords) |
| `brand.ts` | What an applied brand kit lends the kit, and which house AI is its assistant |
| `assistant.tsx`, `process.ts` | The assistant's chip and card; the business process steps and their windows and routes |
| `catalog.ts` | Windows, wallpapers, motion presets, accents, settings |
| `icons.tsx`, `landscape.tsx` | Inline SVG icons and wallpapers (no assets, no requests) |
| `warmthunder.css` | All styles, scoped under `[data-wt-root]`, classes prefixed `wt-` |
| `data/` | `MacroBackend` and its HTTP transport |
| `kit.test.ts`, `data/macro-backend.test.ts` | Unit tests for layout, state, history, commands and the data adapter |
| `intro.test.ts`, `intro-card.test.tsx` | The introduction's sequence, link and start rule, the focus option's state; the card's buttons |
| `brand.test.ts`, `assistant.test.tsx` | The brand mapping per kit and mode, the persona per kit, the process steps; the assistant's chip and card |
| `../ui-request.test.ts` | `?demo-ui`: reading, removing and remembering it, and the access rule |

Text is in `src/lib/i18n/locales/en/demo-variants.ts` (German in `de.ts`).

## Add another variant

1. Register it in `variants/registry.ts`:

   ```ts
   export const VARIANTS: readonly VariantInfo[] = [
     // … warmthunder
     {
       id: 'focus',
       nameKey: 'demoVariants.panelFocus',
       hintKey: 'demoVariants.panelFocusHint',
     },
   ];
   ```

2. Render it in `variants/variant-shell.tsx`, lazily so it costs nothing until
   opened:

   ```tsx
   <Match when={shown() && params.variant === 'focus'}>
     <FocusShell onExit={() => navigate('/home')} />
   </Match>
   ```

3. Embed Macro where you want the app itself (shell around Macro):

   ```tsx
   import { LiveFrame } from '../warmthunder/live-frame';

   <LiveFrame
     name={t('demoVariants.focusInbox')}
     route="/mail"
     phone={isMobile()}
     ready={ready()}
     onPainted={() => setPainted(true)}
     onReady={() => setReady(true)}
     onLocation={setLocation}
     connect={(post) => (postToFrame = post)}
   />
   ```

   Generalize `liveFrameUrl`'s variant id when a second variant uses it.

4. Use Macro as the backend where you draw your own UI:

   ```tsx
   import { createMacroBackend } from '../warmthunder/data/macro-backend';
   import { httpTransport } from '../warmthunder/data/http-transport';

   const backend = createMacroBackend(httpTransport());
   const tasks = await backend.listTasks();
   await backend.setTaskDone(tasks[0].id, true);
   ```

   Keep views current with the bridge:

   ```ts
   const bridge = startVariantBridge(getDemoStore());
   bridge.onApplied(() => setRevision((n) => n + 1));
   onCleanup(bridge.stop);
   ```

5. Put text in `demoVariants` (English in `en/demo-variants.ts`, German in
   `de.ts`, then `bun run i18n:status`), scope styles under your own root
   attribute, load nothing from outside the page, and give the variant a
   compact phone layout. The demo controls island sits in the bottom-left
   corner: leave it room, or mark the root `data-demo-trigger-hidden` where
   there is none (Warmthunder does on phones) and give the variant an exit.

## Rules

- Demo builds only, with `?demo-tools` or a `?demo-ui` link; the normal demo
  stays macro main.
- No requests outside the page: icons and wallpapers are inline SVG, no fonts
  or images are fetched.
- No third-party names or marks in the interface; the kit is called
  Warmthunder. Ideas from public AI-workspace desktops are fine, never
  another company's name, logo, wordmark, text, CSS or assets. The only
  marks it shows besides its own are the demo's brand kits'.
