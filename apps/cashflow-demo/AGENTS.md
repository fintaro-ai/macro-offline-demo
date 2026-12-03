# apps/cashflow-demo

Standalone, offline cash-flow dashboard demo: vanilla ES modules, hand-drawn SVG charts, no dependencies, no build step, no network. Not part of the root workspace.

## Map

| Path | Contents |
| --- | --- |
| `index.html`, `src/ui/` | Page, styles, charts and app wiring |
| `src/data/` | Pure data layer: model, seeded synthetic demo data, CSV/JSON import |
| `src/agent/` | Agent log, log panel and the live agent cursor tour |
| `tests/unit/`, `tests/e2e/` | `node --test` and a Playwright runner |
| `SPEC.md` | Binding contract: APIs, data model and `data-testid`s (the E2E runner reads it) |

## Checks

- `npm run test:unit` and `npm run test:e2e` from this directory (the E2E needs Playwright and Chromium installed globally).
- Demo data is synthetic. Real data goes only in `data/local.json`, which is gitignored.
