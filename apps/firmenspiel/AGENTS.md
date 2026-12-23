# apps/firmenspiel

Standalone browser game (German) that teaches Macro through an invented company. Plain classic scripts, prebuilt Three.js, no framework. Not part of the root workspace and its checks.

## Start here

- `ENGINE.md`: architecture, global `V`, how a company is described
- `ANSICHTEN.md`: contract for a view (`js/sicht/<id>.js` + `css/sicht/<id>.css`)
- `index.tpl.html`: the page; `index.html` is generated from it by `tools/seite.py`

## Scope

- Owns: the game, its views, voices, click paths and its installable web edition
- Not here: the demo itself → `apps/web/src/demo`; `macro/` is a packed build of it, never edit it by hand

## Recipes

- Add a view: `js/sicht/<id>.js` → `css/sicht/<id>.css` → `python3 tools/seite.py`
- Add a company: `node tools/neue-firma.js`
- Publish: `sh tools/web.sh <folder>` → folder `firmenspiel/` on `gh-pages` (`WEB.md`)

## Checks

- `node --check` on every changed script, then `node tools/pruefen/ansehen.js mo <out> <view>` with a server on port 8125 (needs Playwright and Chromium)
- `python3 tools/web/pruefen.py <folder>` before publishing; `tools/web.sh` runs it

## Gotchas

- The embedded Macro resets its world on start. `data-eigen` on `kira/bruecke.js` keeps its storage in memory; without it the reset clears the storage of every page on the same origin, including the public demo.
- All people, companies and numbers are invented. Keep it that way.
- User-facing text is German, short, and free of technical terms (`NAMEN.md`).
