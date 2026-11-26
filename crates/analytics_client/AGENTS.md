# analytics_client

## What it is

Server-side analytics: Google Analytics, Meta Conversions, PostHog, and Umami
("Macro · Server" usage events).

## Start here

- `src/lib.rs`: configs, `AnalyticsClient`, `track_umami`, and `track` (fan-out
  to PostHog and Umami).
- `src/usage.rs`: `UsageEvent`, the Umami allowlist. Event names must be in
  `ALLOWED_EVENTS` (others are dropped); every detail is a closed enum, except
  the validated `RouteTemplate` (no ids, no query) and `AppVersion` (digits and
  dots). Never add a free-text field. `api` is sent once per user, route and
  minute, `aktiv` once per user and day (in-memory `Throttle`). `UsageErrorClass`
  (`fehlerklasse`) is the fixed failure vocabulary of AI runs, agent runs and
  syncs; map reasons and HTTP statuses with its `from_*` functions, never pass
  an error message.
- `AnalyticsClient::umami_enabled()` lets hot paths (the `api` middleware in
  `macro_middleware::usage`) skip all work when Umami is off.
- `src/bin/analytics_ids.rs`: `analytics_ids user|team <id>` prints the
  pseudonym for deletion requests; reads `ANALYTICS_ID_SECRET` and
  `ANALYTICS_TEAM_SECRET` from the environment (e.g. via Doppler).
- `src/identity.rs`: the one pseudonym function. User id = HMAC-SHA256(user id,
  `ANALYTICS_ID_SECRET`), lower hex, first 32 chars. Team hash =
  HMAC-SHA256(team id, `ANALYTICS_TEAM_SECRET`), lower hex, all 64 chars. The
  consent flow uses the same function; do not write a second one.
- `src/providers/umami.rs`: `POST {host}/api/send`, fixed browser-like
  User-Agent (Umami drops bots), 3 s timeout, no IP.

## Umami switches

- Off unless `UMAMI_HOST` and `UMAMI_WEBSITE_ID` are set; then nothing is sent
  and nothing is logged per event.
- `UMAMI_SERVER_IDS=an` plus both secrets adds `id` and `team`. Default off.
- `ConsentLookup` answers whether a user objected (settings objection switch or
  recorded email objection; declining the client consent banner does not count);
  an objection sends the event
  without `id` and `team`. The default is `NoObjections` until the consent store
  is wired.
- `UMAMI_INTERNAL_DOMAINS` (comma list) sets `intern`.

## Checks

- `cargo test -p analytics_client`
