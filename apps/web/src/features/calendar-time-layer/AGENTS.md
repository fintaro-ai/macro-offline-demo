# Calendar time layer

## Scope

Logged time drawn on the calendar as a read-only all-day layer, for the people
whose sharing allows it. `../calendar/hooks/use-team-ooo.ts` is the existing
overlay this one mirrors when it gains a query layer.

## Start here

| Entry | Responsibility |
| --- | --- |
| `core/model.ts` | Sharing grades, source ids, and the shared-time day shape. |
| `core/layer.ts` | Who may be drawn, and each readable day: pure, no calendar or wire type. |
| `calendar-events.ts` | Those days as read-only `CalendarEvent`s. |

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
- Keep `core/` free of `../calendar/types`, which carries FullCalendar and the
  generated wire schemas: the mapping belongs in `calendar-events.ts`, so a
  schema rename cannot churn the pure tests. Both core paths are registered in
  `rules/ast-grep/{ts,tsx}-feature-core-pure.yml`; register each further layer
  in its own rules as it appears.

## Gotchas

- All-day ends are exclusive, as every provider's are: one day spans the next
  date.
- Hiding `TIME_LAYER_SOURCE_ID` hides the whole layer; each person also has
  their own source id, as the out-of-office overlay does.
- `drawableMembers` is an allowlist on purpose: a sharing value this build does
  not know, or a setting nobody has written, must draw nothing rather than a
  person's day total. A record saying `none` wins over any other for that
  person, so a stale row cannot resurrect a withdrawn share.

## Checks

From `apps/web`: `bun run test src/features/calendar-time-layer`.
