# Activity watch

## Scope

Reading a local activity recorder (ActivityWatch) beside logged time: merging
its events into blocks, comparing a day's recorded minutes with its logged
minutes, and offering entries a person confirms. Pure `core/` only; there is no
query, view or transport layer yet.

## Start here

| Entry | Responsibility |
| --- | --- |
| `core/model.ts` | Event, block, coverage and suggestion shapes, and the limits. |
| `core/blocks.ts` | Raw events to per-application blocks, cut at midnight. |
| `core/coverage.ts` | A day's recorded minutes beside its logged minutes. |
| `core/suggestions.ts` | Blocks to candidate time entries, task left unset. |

## Boundaries

- Nothing here writes. A suggestion is a candidate; only a person's own
  confirmation may become a `TimeEntry`.
- Never infer a task. `TimeEntry` requires `task_id`, so a block with no rule
  keeps `taskId: null` and stays unloggable.
- Never carry a window title anywhere a note, a title or a log could reach: a
  title names documents, people and sites.
- Gate every entry point on `enableActivityWatch`
  (`lib/core/constant/featureFlags.ts`, `VITE_ENABLE_ACTIVITY_WATCH`).

## Gotchas

- Recorded and logged minutes are independent readings of one day, so either
  can exceed the other. `DayCoverage` keeps both differences apart; never net
  them into one number.
- A block that crosses local midnight is cut, because a `TimeEntry` carries one
  date and could otherwise be logged against either day.
- Two watchers report the same seconds. An overlap extends a block; it never
  counts twice.

## Checks

From `apps/web`: `bun run test src/features/activity-watch`.
