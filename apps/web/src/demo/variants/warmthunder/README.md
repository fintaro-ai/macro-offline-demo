# Warmthunder: a UI kit on top of Macro

Warmthunder is an example of a different interface built on Macro: a calm
window manager with a rail, a dock, a stage of windows, a command bar, an
overview and a desktop. It exists to show the two ways of building on Macro,
side by side, on the same data. Use it as a template for further variants.

Open it in a demo build with the demo's tools:
`http://localhost:3005/?demo-tools#/variants/warmthunder`, or **Demo controls
→ UI kit variants → Warmthunder**. Without `?demo-tools` the route sends the
page home and the panel entry does not exist (`variants/access.ts`); the gate
check (`agent/e2e/gate.ts`, `--gate`) asserts this.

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
gives this page's address with `?demo-variant-frame=warmthunder&demo-clean=1`
(plus `&demo-frame=phone` on a phone) and `#/mail`. The frame:

- boots without demo chrome and joins the variant bridge
  (`variants/frame-env.ts`, `startVariantBridge`): every write in any frame or
  in the page reaches the others;
- says when it has loaded (`FRAME_READY`) and reports the route it shows
  (`VARIANT_LOCATION`); the shell opens routes in it with `VARIANT_ROUTE`
  (`variants/frame-messages.ts`). Messages are taken only from the frame's own
  window.

Before a frame starts, the page writes its world to storage
(`getDemoStore().flush()`), so the frame loads what the page shows.

Frames load one at a time (`mayStart` in `shell.tsx`): a frame starts only
while no other is still loading, also when a window both spaces show keeps its
frame across a space switch. Two copies of the app loading at once have
requests refused ("insufficient resources", see `booking/frame-ready.ts`). A
frame still blank when its time is up loads once more before it is shown.

Moving an iframe in the document loads it again, so the window layer renders
every window of every space in one fixed slot each (`.wt-window-slot`,
`display: contents`) and a space change only shows and hides windows. A frame
whose document goes anyway (`pagehide`) is marked not ready again
(`onReload`), so its poster returns and no other frame starts beside it.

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
| `catalog.ts` | Windows, wallpapers, motion presets, accents, settings |
| `icons.tsx`, `landscape.tsx` | Inline SVG icons and wallpapers (no assets, no requests) |
| `warmthunder.css` | All styles, scoped under `[data-wt-root]`, classes prefixed `wt-` |
| `data/` | `MacroBackend` and its HTTP transport |
| `kit.test.ts`, `data/macro-backend.test.ts` | Unit tests for layout, state, history, commands and the data adapter |
| `intro.test.ts`, `intro-card.test.tsx` | The introduction's sequence, link and start rule, the focus option's state; the card's buttons |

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
     onReady={() => setReady(true)}
     onLocation={setLocation}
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

- Demo builds and `?demo-tools` only; the normal demo stays macro main.
- No requests outside the page: icons and wallpapers are inline SVG, no fonts
  or images are fetched.
- No third-party names or marks in the interface; the kit is called
  Warmthunder.
