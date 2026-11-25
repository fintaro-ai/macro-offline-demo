# analytics_client

## What it is

Server-side analytics: Google Analytics, Meta Conversions, PostHog, and Umami
("Macro · Server" usage events).

## Start here

- `src/lib.rs`: configs, `AnalyticsClient`, `track_umami`, and `track` (fan-out
  to PostHog and Umami).
- `src/usage.rs`: `UsageEvent`, the Umami allowlist. Names and detail values are
  `&'static str`, keys a closed enum (`UsageKey`); never add a free-text field.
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
- `ConsentLookup` answers whether a user objected; an objection sends the event
  without `id` and `team`. The default is `NoObjections` until the consent store
  is wired.
- `UMAMI_INTERNAL_DOMAINS` (comma list) sets `intern`.

## Checks

- `cargo test -p analytics_client`
