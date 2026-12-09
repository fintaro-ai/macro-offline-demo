# Live editing (`src/demo/live-edit`)

Agents write into real files while the visitor watches: one agent typing a
note into the real editor, or several at the same time, each with a name, a
colour, a chip and a cursor like a collaborator. Everything stays in the page:
no request leaves it, and a build without `VITE_DEMO_MODE` carries none of it.

This file is for people who add an editor adapter (a file type) or a scene.

## What is where

| File | Role |
| --- | --- |
| `types.ts` | `LiveScene`, `EditorAdapter`, `PlanStep`, `EditOp`, the overlay API. |
| `registry.ts` | `registerLiveScene`, `LIVE_SCENES`, `liveScene(id)`, `liveSceneCards()` (data for the demo gallery, no editor code), `registerLiveAdapter`. |
| `session.ts` | The runner: start, pause, resume, stop, reset, restart, speed. No DOM, no Solid; tested with fake timers. |
| `cadence.ts` | How typing looks: bursts, thinking pauses, punctuation pauses, slips that are taken back. Seeded, so a test is exact. |
| `presence-model.ts`, `presence.tsx`, `layer.tsx` | Chips (a polite live region), cursors and selections, the control bar and where its dock sits. |
| `live.ts` | The one session of the page, with real dependencies; `startLiveScene`, `stopLiveScene`, `setLiveSpeed`, `window.__MACRO_DEMO__.liveEdit`. |
| `request.ts`, `boot.ts` | The `?demo-live=` link. `request.ts` is import-free, the installer reads it; `boot.ts` plays it once the app is shown. |
| `control.tsx` | The "Live editing" section of the demo controls. |
| `adapters/` | One adapter per editor kind (`markdown.ts`, `sheet.ts`, `canvas.ts`, `slides.ts`), loaded on first use. |
| `scenes/**/*.scene.ts` | One scene each (also in subfolders such as `scenes/sheet/`); `catalog.ts` imports them all. |

## Using it

- Link: `?demo-live=<scene>[&demo-live-agents=<n>][&demo-live-speed=slow|normal|fast]`
  starts the scene once the app is shown, with or without `?demo-tools`. The
  parameters are removed from the address, so a reload does not play it again.
- Demo controls (needs `?demo-tools`, or a page opened with `?demo-live`):
  the "Live editing" section lists the scenes with Start and Stop, and, for a
  scene with several agents, how many take part.
- Console and tests: `__MACRO_DEMO__.liveEdit.start('markdown-single')`,
  `.stop()`, `.reset()`, `.state()`.
- Speed is 0.5, 1 or 2, and shared with the live agent: the bar's speed and the
  agent's speed are one setting.

## The run

`start` loads the scene's adapter, calls `prepare` (the file exists and holds
its seed), `open` (the real app shows it), then plays each agent's timeline
(`PlanStep`s: `wait`, `status`, `move`, `op`, `type`). Agents of a `parallel`
scene run their timelines at once, otherwise one after the other. Starting the
scene that already plays is the same run (idempotent). `stop` cancels every
timer and aborts waits through `env.signal`; what was written stays. `reset`
and the next `prepare` put the seed back, so a second run never doubles
content. A real keystroke or click in an editable place pauses the run
(`user-input.ts`); Resume continues. Scrolling and reading never pause it.

One OpenTelemetry span `demo.live_edit.run` covers a run (scene, kind, agent
count, speed, outcome, edits, pauses). Never put typed text in it.

## Adding an adapter

An adapter implements `EditorAdapter` for one `LiveSceneKind` and registers a
loader, so its code loads only when a scene of that kind starts:

```ts
// adapters/index.ts
registerLiveAdapter('sheet', async () => (await import('./sheet')).createSheetAdapter());
```

Rules an adapter keeps:

1. **No request.** Edits go to the demo's own backend (the store, a sync room)
   and the editor shows them the way it shows a collaborator's edit. Never drive
   the editor with synthetic key events: they move focus, fight the visitor's
   own typing and break on a phone.
2. **Idempotent `prepare`.** A file that exists is restored to its seed.
3. **Attribute the write to the agent** (its `userId`, or a stand-in account),
   so history and blame show who wrote.
4. **`open` resolves when the editor is on screen.** Use `waitFor` from
   `adapters/dom.ts`, pass it `env.signal`, and navigate with `showRoute`.
5. **`apply` takes one op.** `insert` and `delete` come from typed text (at the
   end of `target`, where a typing agent is); every other op kind is the
   adapter's own (`block`, `cell`, `line`, ...) and is written in its
   documentation next to the adapter.
6. **`presence`** places a caret, selection or box with
   `env.overlay.place(agent.id, { kind, rects })`. `rects` is a function: the
   layer asks again as the page scrolls and reflows. `undefined` hides it.
7. **`finish`** drops everything the adapter holds (editor references, anchors).

Write the adapter's pure part (building the new document state from an op) as
its own exported functions and test it without a page, as
`adapters/markdown.test.ts` does.

## Adding a scene

A scene is data. Put it in `scenes/<kind>-<name>.scene.ts` and call
`registerLiveScene`; the catalog loads every `*.scene.ts`. It needs an id
(kebab case), a kind, `titleKey` and `descriptionKey` (add them to
`lib/i18n/locales/en/demo-live-edit.ts` and the German file, and the hashes
to `translated-from.json`), its agents (a given name, a colour from
`AGENT_COLORS`, a role), their timelines, the file it edits and whether the
agents are `parallel`.

Text an agent types is a `LiveText { de, en }`, written in the world's
language (`getDemoStore().locale`), because it is content, not interface.
Names are given names and are not translated. Use no real person, company or
product, and no contact data.

`liveSceneCards()` returns what a list needs (title and description keys, agent
count, mode, file type) without loading any editor code; the demo gallery uses
it for its compact list with small screenshots.

## The markdown adapter, and why it works this way

The markdown editor keeps its document in a Loro CRDT, shared through a sync
room that the demo hosts in the page. The adapter is another collaborator of
that room:

1. fork the room's document, give the fork the agent's own peer id,
2. rebuild the blocks the op changes (`markdownToStableState` for the shape,
   text as a `LoroText`, so a keystroke is one small diff),
3. commit, export the update since the last version,
4. register the peer and apply and broadcast the update to the room.

The open editor merges it exactly like a remote collaborator's edit: no reload,
no focus change, no request, and two agents write at once without losing a
character (tested with a second document standing in for the editor).

Driving Lexical's commands (`editor.update`, `dispatchCommand`) was the other
option. It needs the editor mounted and focused, moves the visitor's caret, and
cannot write as a second author. The sync room can.

### What the markdown adapter can write

Beyond typing into a block, a scene can (documented in `adapters/markdown.ts`,
pure parts in `adapters/markdown-blocks.ts`):

- add blocks, lists (`'- '`, `'1. '`, `'- [ ] '`) and tables, at the end or right
  behind another block (`after`), so agents that write at the same time each
  fill their own place; `LiveFileRef.seed` gives a created note an outline to
  fill, and its blocks are `seed:<n>`;
- type into one table cell (`name#row,col`) or list item (`name#item`), tick a
  checklist item (`check`);
- suggest an edit: `select` shows the agent's selection over a phrase (a
  `LiveText`), `strike` strikes it through and puts the caret behind it so the
  next typed text lands there, `accept` takes the block's suggestions over. The
  editor has no suggestion mode, so a suggestion is struck text with its
  replacement beside it.

Scene helpers (`scenes/markdown/plan.ts`) build these steps; the scene tests
(`scenes/markdown/markdown-scenes.test.ts`) check each plan and play it through
the adapter with the agents interleaved, in both languages.

## Tests

`bun run test -- src/demo/live-edit` from `apps/web`. The session is tested
with a fake adapter and fake timers (state machine, parallel timelines,
idempotence, cleanup); cadence, the registry, the request reader, the dock
placement, visitor-input detection and the components have their own tests.
A new adapter needs tests for its pure part and for what it writes into a
second document.

## Scenes

| Scene id | Kind | Agents | Surfaces | Notes |
| --- | --- | --- | --- | --- |
| `markdown-single` | `markdown` | 1 (Mara) | One note in Drive | A project brief: headings, bullets, a table typed cell by cell, a checklist she ticks; the editor's own word count follows. About 70 s. `scenes/markdown/`. |
| `markdown-parallel` | `markdown` | 2 or 3 (Mara, Jonas, Lena) | One note in Drive | One report with an outline; each agent fills its section at the same time (summary, risk table, checklist). Needs at least 2 agents. |
| `markdown-review` | `markdown` | 2 (Mara, Jonas) | One note in Drive | A rough draft: Jonas selects phrases, strikes them through and types the replacement behind them, then takes the suggestions over, while Mara adds a section below. |
| `sheet-revenue` | `sheet` | 1 (Mara) | One spreadsheet in Drive | A revenue table built cell by cell: header, four product lines with `SUM` formulas, a total row, a share column, then number and percent formats, header and total styling and column widths. Every written cell flashes in her colour. `scenes/sheet/`. |
| `sheet-team` | `sheet` | 2 or 3 (Mara, Elias, Noor) | One spreadsheet in Drive | A quarterly plan: Mara fills the revenue block, Elias the cost block at the same time; with 3 agents Noor adds a result block and a column chart. Needs at least 2 agents. |
| `canvas-architecture` | `canvas` | 1 or 2 (Mara, Jonas) | One canvas in Drive | A system overview: Mara draws six boxes one by one, types their labels and connects them with arrows bound to the boxes; with 2 agents Jonas sticks four review notes on the board at the same time. `scenes/canvas/`. |
| `slides-deck` | `slides` | 1 (Mara) | One presentation in Drive | A short deck from the first slide of a sample: title slide, agenda with typed bullets, a chart slide (columns appear, a second series is added, a callout and a note are typed), a closing slide and speaker notes. `scenes/slides/`. |
| `lead-hunt` | `email` | 3 to 6 (Mara, Elias, Pavel, then Noor, Tilda, Ines) | An agent session, Mail's Drafts, a "Leads" database | 70-90 s; composite adapter `adapters/lead-hunt.ts`, code in `../lead-hunt/`. |
| `lead-hunt-lite` | `email` | 3 (Mara, Elias, Pavel) | The same three | About 50 s, three leads. |

## The sheet adapter

The native spreadsheet is a Loro document in the demo's sync room. Like the
markdown adapter, each agent keeps a Loro fork with its own peer id, commits,
exports an update and hands it to the room (`registerPeer`, `applyUpdates`,
`broadcastUpdates`); the open editor merges it like a remote edit. Pure parts
are in `adapters/sheet-doc.ts` (ops, seed, reset), seeds in
`adapters/sheet-seeds.ts` (keyed by file id, registered by the scene).

- Ops: `insert` / `delete` (append to or trim a cell), `cell` (`ref`, `value`,
  `style`, `sheet`), `style` (`range`, `style`), `widths`, `chart` (`chart`,
  `range`, `orientation`, `at`, `title`, size). A target is `B3` or `1!B3`
  (tab number, so localized tab names do not matter).
- The cursor is a box over the grid cells' `data-address`; a written cell
  flashes in the agent's colour (skipped under reduced motion).
- Reset is a diff against the seed, so an open editor follows it.
- Only the native workbook is edited; uploaded `.xlsx` files are read-only.
- `scenes/sheet/plan.ts` has the step builders (`put`, `label`, `paint`,
  `widths`); `plan.test.ts` checks the plans.

## The canvas adapter

The canvas is a Loro document in the demo's sync room, read and written
through the graphics package's own backend (`createLoroGraphicsBackendFromDoc`,
the one the editor uses). Each agent keeps a fork with its own peer id; an op
reads the scene, changes it with the pure functions of `adapters/canvas-doc.ts`
and commits it, and the update goes to the room like an editor's.

- Ops: `box` (a rectangle or ellipse; `sticky` makes a note), `text-box`,
  `link` (a connector bound to two shapes, so it follows them when they move),
  `move`, `recolor`, and `insert` / `delete` on `label:<id>` (a shape's label)
  or `text:<id>` (a free text), written as the whole text.
- The cursor is a box around the item (`[data-graphics-item]`); a new shape
  flashes in the agent's colour. The camera is the visitor's own, so scenes
  draw inside about 860 by 620 units from the corner.
- Reset takes every item off the scene, through the room.
- `scenes/canvas/plan.ts` has the step builders (`drawBox`, `drawText`,
  `drawLink`); `canvas-scenes.test.ts` plays the plan in both languages.

## The slides adapter

The presentation is flat string maps on a Loro document (the layout the Rust
engine defines in `pptx_engine::collab`). Each agent keeps a fork with its own
peer id and its own instance of the real presentation engine (the page's
worker). An op becomes engine edits (`adapters/slides-doc.ts`); the entry
changes the engine reports are written into the fork and handed to the room;
changes of others reach the agent's engine as `applyCollabChanges`.

- Positions are fractions of the slide; slides and shapes are named by `ref`.
  Ops: `adopt` (name a slide of the file), `slide`, `shape` (text box, preset
  shape, chart, line), `format`, `fill`, `place`, `chart`, `notes`, and
  `insert` / `delete` on `text:<shape ref>` (written as the whole text).
- The stage follows the agent to a new slide by clicking its thumbnail once
  per move; the cursor is a box around the shape on the stage, or around the
  thumbnail while the stage shows another slide.
- The scene's file is `ids.uuid('doc:live-edit-slides-deck')`; its bytes are
  made in the page by `scenes/slides/base-deck.ts` (first slide of a shipped
  sample, through the engine). `prepare` seeds the sync room from them and a
  second run restores the entries by diff.

## Composite adapters

A scene has one `kind` and one `file`, so a scene that works across several
surfaces (a session, Mail, a database) cannot be described by the contract
alone. Until it grows a multi-surface hook, such a scene uses a composite
adapter: it takes the kind of its main surface, recognises its own file by
`file.id`, and sends every other file to the adapter it wraps.

- Name the extra ops with a prefix of their own (`lead-show`, `lead-found`, ...);
  `apply` handles them and passes every other op to the wrapped adapter. Steps
  that switch surface are ops too (`lead-show`), because `status` steps only
  feed the chips and never reach the adapter.
- `createLeadHuntAdapter(base?)` is the pattern: `adapters/index.ts` registers
  `'email'` exactly once, wrapped. `registerLiveAdapter` replaces a loader of
  the same kind silently, so a second `registerLiveAdapter('email', ...)`
  would remove either the generic email adapter or this one;
  `lead-hunt/adapter-registration.test.ts` fails on that.
- A composite adapter never writes a `database` adapter's files: the Leads
  database is written through the demo backend's own `applyOps`
  (`lead-hunt/database-writer.ts`), so no `'database'` registration is needed.
- The world a scene shows is chosen at `prepare` from `bootKitId()` and the
  interface language (`lead-hunt/profile.ts`); scene data stays world-neutral.
- If `types.ts` gains a multi-surface hook, migrate by deleting the `show` ops;
  the writers and profiles stay.
