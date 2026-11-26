# analytics_id

## What it is

The one HMAC for the pseudonymous usage ids: `user_id` (HMAC-SHA256, lower hex,
first 32 chars) and `team_hash` (all 64 chars).

## Start here

- `src/lib.rs`: both functions. `analytics_client::AnalyticsIdKeys` (server
  events) and `user_consent::...::AnalyticsIdKey` (browser id) call them; never
  write a second HMAC.
- `src/test.rs`: pinned vectors of the shipped values. The ids must not change;
  a change re-pseudonymises every user and team in the statistics.

## Checks

`cargo test -p analytics_id -p analytics_client -p user_consent --lib`
(the `postgres` repo tests need `DATABASE_URL`).
