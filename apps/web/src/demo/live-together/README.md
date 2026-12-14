# Live together (`live-together/`)

Two devices point things out together: a pointer and short notes, nothing
else. Content, files and data stay on each device. Demo builds only.

## Layers

| File | Owns |
| --- | --- |
| `public/demo-live/client.js` | The transport, plain JS (`window.MacroLive`): the only code that touches `RTCPeerConnection` and `/__macro_live`. Frozen API: `boot`, `mount`, `offer`, `answer`, `accept`, `send`, `close`, `status`. |
| `request.ts` | Whether the module should load (a link, the demo controls, the overview's `feature-live-together` card, the phone's More row, Alt+Shift+L), and whether the lasting entry points may offer it (`liveTogetherOffered`: the demo tools, or a session already asked for); imports nothing of the app but `../tools`, since the demo shell's mount reads it on every page. |
| `hotkey.ts` | Alt+Shift+L (`event.code === 'KeyL'`), ignored in text fields and on a plain page (`liveTogetherOffered`). |
| `netzplan.ts` | The start screen's and the demo controls' link to the [Netzplan](../netzplan/), offered only where its route opens (`?demo-map` or the demo tools). |
| `bridge.ts` | Mirrors the transport's status and events into one store, owns the spans and clears notes and pointer when a session ends. `createLiveTogether(api)` takes the transport, so tests pass `fake-live.ts`. |
| `host-guard.ts` | Once a tab has seen a host session: a lazy chunk that fails because the host stopped never reloads the tab into the browser's error page. It checks whether the page's origin answers; if it does, the app's own recovery (`recoverFromFailedLoad`) runs, otherwise the tab stays and says so (a short notice, once per burst of failed chunks). It takes `vite:preloadError` through `failed-load.ts`, a seat the demo installer adds before `index.tsx` adds its own listener (listeners run in the order added). |
| `app-shown.ts` | Holds a notice until the boot shell leaves: a guest link connects, or the host refuses a link, while the app still boots. |
| `notices.tsx` | The toasts (shown once the app is on screen): connected, a merged burst of notes (the sender as title, the note clamped to four lines) with **Reply**, ended with the reason (and **New invite** for direct sessions), link errors, and the host gone (a part of the app it served could not load). |
| `dialog.tsx` | S0 start, S1 invite (QR, link, reply field), S3a scanned invite, S3b pasted invite, S4 reply, S5 host invite (opened once the host has answered, so a refused link never shows it). The reply and paste fields live in the store and empty on every new invite, start and end; a reply pasted over another (any change of more than one typed character) connects at once. Each code field is named for what it holds (Invite link, Your reply), not for its copy button. Errors show inline on the screen that caused them: a wrong pasted text under its field (Connect and Join say why instead of staying grey), and an invite or reply that can no longer connect (expired, no path) shows only why in place of its QR code, with **New invite** on device A and **Paste a new invite** on device B. |
| `session-controls.tsx` | S6: who is live, the pointer switch, notes (the counter from 500 characters), End. Rendered by the rail popover, the phone sheet and the demo controls. |
| `rail-slot.tsx`, `rail-button.tsx` | The desktop mark after the call button, in the rail (`sidebar-rail.tsx`) and the single sidebar's footer (`single-sidebar.tsx`): spinner, then green with the session controls in a popover; **Disconnected** for six seconds after an end. The slot loads the button only once a session is wanted. |
| `mobile-island.tsx` | The phone island in the `call` float region (priority −1): pointer, notes, end. Its second line names the route in a few words (`shortRouteLabel`), whole on a 390px phone. |
| `pointer-layer.tsx` | Sends this device's pointer as fractions of `#root` (at most 15 per second) and draws the peer's cursor, which fades after two seconds. |
| `mount.tsx` | Connects the bridge and renders the dialog, island and pointer layer; loaded by `demo/ui/mount.tsx` once `liveTogetherWanted()`. |
| `panel.tsx` | The demo controls' section (order 650). |

The page that never asks loads none of this: no request reaches
`/__macro_live`, `<html data-demo-live-together>` stays unset, and without
the demo tools neither the More row nor Alt+Shift+L offers it
(`scripts/demo-pages/live-e2e.mjs` checks the page and the hotkey).

## Links

| Link | Opens |
| --- | --- |
| `?demo-connect=1` | S0 start |
| `?demo-connect=host#pair=<host>.<guest>` | S5, the host's invite with the guest link as a QR code |
| `?demo-connect=join#pair=<guest>` | Connects to the host at once |
| `?demo-connect=join#offer=ML2.…` | S3a; connects only after **Join** |

`client.js` reads and removes them before the app routes; tokens and codes
never reach the app's URL, spans or logs.

## Spans

`demo.live.invite`, `demo.live.join`, `demo.live.accept` and
`demo.live.session` record `route`, `network`, `role`, `reason`, `code_len`,
`notes_sent` and `points_sent`. Never a token, a code or a note's text.

## Checks

```sh
cd apps/web && bunx vitest run --project demo src/demo/live-together
node --test scripts/demo-pages/live-*.test.mjs   # repository root
node scripts/demo-pages/live-e2e.mjs --site=<site> # two browsers in parallel
```
