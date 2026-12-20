# Calendar time layer

## Scope

Logged time drawn on the calendar as a read-only all-day layer, for the people
whose sharing allows it. Pure `core/` only; `../calendar/hooks/use-team-ooo.ts`
is the existing overlay this one mirrors when it gains a query layer.

## Start here

| Entry | Responsibility |
| --- | --- |
| `core/model.ts` | Sharing grades, source ids, and the shared-time day shape. |
| `core/layer.ts` | The projection to read-only `CalendarEvent`s. |

## Boundaries

- All-day only. A time entry's date has no time of day, so a timed block would
  invent hours nobody recorded.
- Read-only: `NO_VIEWER_CAPABILITIES`, `isReadOnly: true`, and no provider
  action. Merge with `mergeCalendarOverlays` so the viewer's own events stay
  authoritative.
- The layer claims nothing about availability. Logged time is a record of the
  past; never set `contributesToAvailability` from it.
- Each person's own sharing decides what may be drawn: `total` carries no task
  names, `none` is absent rather than shown empty.
- Gate on `enableCalendarTimeLayer`
  (`lib/core/constant/featureFlags.ts`, `VITE_ENABLE_CALENDAR_TIME_LAYER`).

## Gotchas

- All-day ends are exclusive, as every provider's are: one day spans the next
  date.
- Hiding `TIME_LAYER_SOURCE_ID` hides the whole layer; each person also has
  their own source id, as the out-of-office overlay does.

## Checks

From `apps/web`: `bun run test src/features/calendar-time-layer`.
