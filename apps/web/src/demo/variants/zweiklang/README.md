# Zweiklang (UI kit)

Zweiklang is a UI kit over the offline Macro demo, built with the
`demo-ui-kit` skill. The shared kit API is `../kit/README.md`. Two voices
side by side: a conversation on the left, the work as tabs on the right.

## Open it

- `?demo-ui=zweiklang` (no demo tools; remembered until `?demo-ui=macro`)
- `?demo-tools#/variants/zweiklang`
- Demo controls → UI kit variants → Zweiklang

## Genre and ideas

The genre is the agent coding app: a list of chats and the open
conversation in a left column, the prompt box below it, and on the right
everything the conversation can work on, as tabs. Taken from it: the split
between talking and doing, a transcript with collapsed step rows, a prompt
box with suggestion chips, a scrollable tab strip with a "+" menu. Not
taken: any code-editing surface, diffs, a terminal, accounts and billing
chrome, a real model behind the prompt, and every name, mark, colour and
measurement of a product. Own choices: calm graphite with one accent,
generous line height, the assistant unboxed and the person boxed.

## Layout and motion

Layout `pane` (`../shells.ts`). Desktop (above 1200 px): the chat column
(340 to 420 px, saved, resized by its gutter with pointer or arrow keys,
Home and End jump to the limits) beside the right pane; Alt+C or the
header's toggle hides the column and the pane fills the page. Tablet (701
to 1199 px): the column is an overlay from the left with a scrim. Phone:
see below. The right pane is a tab strip, a header line (title, route,
pin, Search, New, column toggle, exit) and the stage. The stage holds the
one live frame; a kit view is drawn on the page above it and the frame is
`inert` and hidden while it shows. Motion is limited to the tablet overlay,
the tab-strip details and a fade of the frame; reduced motion removes it.

## Launcher

The tabs are the launcher. The "+" menu lists every Macro module as the
frame reports it (`VARIANT_NAV`), grouped by `moduleGroups`, with Macro's
names and icons, then the kit's three views. A click opens a tab (or shows
it), a click on the module in front takes it home, Shift-click or a middle
click on a menu entry opens a background tab, a middle click on a tab
closes it, a 120 ms rest preloads, Alt+1…9 select tabs by number. Every
entry carries `data-kit-launch` and `data-kind`; the tab in front also
`aria-current="page"`. Tabs drag to reorder (or Ctrl+Shift+Arrow), can be
pinned (pinned tabs stand first and show an icon only) and at most 12
stay open.

## Content

The kit's own views (`catalog.ts`, `native-views.tsx`) read Macro's data
through `createKitBackend()` and follow the frame's writes:

- Today: today's agenda, open tasks (tick one off) and the unread mail
  count.
- Notes preview: create a note, list notes, preview one, open it in
  Documents.
- Recent changes: tasks and notes by last change.

The conversation is scripted and offline. A rule table (`chat.ts`, German
and English stems) answers a message from real counts (open tasks, unread
mail, events today) and may open a view on the right with the same step as
a press. There are four scripted chats, new chats are kept in the kit's own
state (Macro's agent sessions are not readable through the kit backend).
Step rows are collapsed by default.

## Brand and assistant

The kit's own accent and radius (`OWN_LOOK` in `catalog.ts`) as `--kit-*`
tokens; an applied Branding Studio kit lends its accent and fonts
(`useKitBrand`, followed by default). The assistant is the house AI of the
applied brand (`kitAssistant`, `PersonaAvatar`) and is always labelled as an
AI (`assistantLabel`). Macro inside the frame keeps Macro's own colour
mode: with the kit in dark and Macro in light, the frame is a light panel in
a dark page (a known limit of the shared frame).

The visible colour is the brand's highlight (`--kit-highlight`: washes, bars,
the Demo button); its text colour is darkened in the light theme. The corner
Demo button is hidden (`data-demo-trigger-hidden`); the pane header has the
Demo button (`DemoEntry`) beside the exit, the phone's bottom navigation a
fourth item and the views sheet a row.

## Phone and tablet

Phones (700 px and narrower) show one panel at a time over a bottom
navigation: Chats, Views, Macro and Demo (four equal columns, one line each,
a long brand name is cut with an ellipsis; the pane header's Demo button is
hidden there so there is only one), 44 px targets. Views is the tab strip
and the stage; a second press on it opens a sheet with every view, Search,
New and the exit. The frame loads once more in Macro's phone layout when
the width crosses 700 px. Tablets get the overlay column described above.

## Keys

Alt+1…9 and Ctrl+1…9 select tabs by number (also pressed inside the
frame), Alt+W closes the tab in front, Alt+C shows or hides the chat column.
In the strip: arrows move focus, Home and End jump, Delete closes,
Ctrl+Shift+Arrow reorders. In the prompt: Enter sends, Shift+Enter adds a
line. Typing in a field keeps its keys.

## State

`STORAGE_KEY` in `state.ts` (`macro-demo:world:variant-zweiklang`), schema 2:
tabs and which are pinned, the tab in front, the chats with their messages
(reply ids and counts, never translated text, so a saved chat follows the
interface language), column width and visibility, the phone panel, theme and
whether the brand is followed. Schema 1 (the entry shown last) migrates to a
tab. `?demo-reset` clears it.

## Measured

2026-12-09, `kit-check.ts --kit=zweiklang --strict --budgets` on a **static build**
(`bunx vite build -c vite.config.ts --mode demo --base ./` of 8d5d25e5ed plus
the uncommitted working tree, served by a plain static file server), headless
Chromium, fresh context, German, light, desktop 1440x900 and phone 390x844, on
a machine with no other build or browser running. Times run from the frame's
address being set (painted, ready), from the press to the frame reporting the
entry in front (a module to the front), or from a window op sent to the
frame's report showing it; heap after a forced GC. No `KIT_BUDGET_OVERRIDES`
entry is set: the kit is held to the floor.

Zweiklang is a pane layout, so there are no windows: the window-op and
8-window rows do not apply.

| Measure | Floor budget | Desktop | Phone |
| --- | --- | --- | --- |
| First paint | 3.5 s | 2.50 s | 2.06 s |
| Ready | 5 s | 3.38 s | 2.93 s |
| A module to the front, median | 0.8 s | 219 ms (3 tabs) | 130 ms (3 tabs) |
| A module to the front, slowest | 0.8 s | 575 ms (Calendar) | 453 ms (Calendar) |
| Own view (Today) painted | 150 ms | 33 ms | 37 ms |
| Heap, boot | 220 MB | 132 MB | 124 MB |
| Heap, 4 modules visited | 280 MB | 174 MB | 150 MB |

Both runs exit 0 with **no budget over**: one live frame, no Macro navigation
in it, no request left the page, no page or console error. One sample per
viewport. This replaces the earlier dev-server notes (painted 37 to 48 s, heap
440 to 500 MB), which were dev-server numbers, and the two runs that failed
there on the frame's ready report coming after the check's limit; those
failures came from dev-server load, and the static build did not reproduce
them.

- Layout spot checks on a dev server (2026-12-09, Playwright Chromium, not
  the static build): on a 390x844 touch phone (Kira en light, Fintaro de dark)
  the bottom bar is one row, 53 px high with four buttons, and the only Demo
  button is 98x52 (the pane header's is hidden); a tap opens the gallery. At
  1024x700 (Fintaro, de, dark) the Demo button is the one in the pane header,
  84x34, and its click opens the gallery. With the Macro frame in front and
  the focus in it, Alt+Shift+D opened the gallery after 13 ms (5 s after the
  frame's first text) and 534 ms (at its first text).
- The plain demo URL in a fresh context shows Macro and no `[data-kit]` root
  (checked in the earlier dev-server runs; `--plain` was not set on the static
  build runs).
- No `KIT_BUDGET_OVERRIDES` entry.

## Map

| File | Role |
| --- | --- |
| `shell.tsx` | The shell: state, tabs, the chat flow, the one live frame, keys, the 700 px restart |
| `chat-column.tsx` | Chat list, transcript, prompt box |
| `chat.ts` | The scripted conversation: rule table, scripted chats, saving |
| `tab-strip.tsx`, `tabs.ts` | The tab strip and its pure list functions |
| `launcher.tsx` | The "+" menu, the views list and the entry gestures |
| `pane-header.tsx` | The right pane's header line |
| `phone.tsx` | The phone's bottom navigation and the sheet of views |
| `native-views.tsx` | Today, Notes preview, Recent changes |
| `catalog.ts` | The kit's own views, which entries are Macro's, its own look |
| `icons.tsx` | Inline SVG glyphs drawn for the kit |
| `state.ts` | Saved state (`createKitStore`) and its migration |
| `zweiklang.css` | Every style, scoped under the kit's root |
| `*.test.ts(x)` | Pure logic, gestures, and the shell over a stand-in frame |
