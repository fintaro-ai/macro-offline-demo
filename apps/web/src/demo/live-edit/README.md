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
| `adapters/` | One adapter per editor kind (`markdown.ts`), loaded on first use. |
| `scenes/*.scene.ts` | One scene each; `catalog.ts` imports them all. |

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
| `markdown-single` | `markdown` | 1 (Mara) | One note in Drive | The proof scene; `adapters/markdown.ts`. |
| `lead-hunt` | `email` | 3 to 6 (Mara, Elias, Pavel, then Noor, Tilda, Ines) | An agent session, Mail's Drafts, a "Leads" database | 70-90 s; composite adapter `adapters/lead-hunt.ts`, code in `../lead-hunt/`. |
| `lead-hunt-lite` | `email` | 3 (Mara, Elias, Pavel) | The same three | About 50 s, three leads. |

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
