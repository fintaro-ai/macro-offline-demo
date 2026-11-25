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
- `search_executed` buckets the number of results on the returned page into
  `0`, `1-9`, or `>=10`. `file_uploaded` accepts the original MIME type and byte
  length and emits only a file group and one of four decimal size buckets
  starting at 0, 100,000, 5,000,000, and 50,000,000 bytes. Missing sizes use
  `unbekannt`.
- `AnalyticsClient::umami_enabled()` lets hot paths (the `api` middleware in
  `macro_middleware::usage`) skip all work when Umami is off.
- `src/bin/analytics_ids.rs`: `analytics_ids user|team <id>` prints the
  pseudonym for deletion requests; reads `ANALYTICS_ID_SECRET` and
  `ANALYTICS_TEAM_SECRET` from the environment.
- `src/identity.rs`: keys around the `analytics_id` crate, which holds the one pseudonym function. User id = HMAC-SHA256(user id,
  `ANALYTICS_ID_SECRET`), lower hex, first 32 chars. Team hash =
  HMAC-SHA256(team id, `ANALYTICS_TEAM_SECRET`), lower hex, all 64 chars. The
  consent flow uses the same function; do not write a second one.
- `src/providers/umami.rs`: `POST {host}/api/send`, fixed browser-like
  User-Agent (Umami drops bots), 3 s timeout, no IP.

## Umami switches

- The deployment injects the Umami settings and analytics secrets as
  environment variables. Development and staging use their respective
  Kubernetes Secrets. Production loads `macro/macro-secrets` through `envFrom`.
- Umami sends events only when both `UMAMI_HOST` and `UMAMI_WEBSITE_ID` are set.
  While disabled, it emits no events or per-event logs.
- `UMAMI_SERVER_IDS=an` plus both secrets adds `id` and `team`. This defaults
  to off and stays off through live acceptance.
- `ConsentLookup` answers whether a user objected (settings objection switch or
  recorded email objection; declining the client consent banner does not count);
  an objection sends the event without `id` and `team`. `UmamiConfig::from_optional`
  requires one; services pass `user_consent::objection_lookup::pg_objection_lookup(pool)`
  (latest `widerspruch` row, cached 2 minutes, fails closed: an unreadable store
  counts as an objection). An implementation that ignores objections must not
  exist in source; a test searches for it.
- `UMAMI_INTERNAL_DOMAINS` (comma list) sets `intern`.

## Checks

- `cargo test -p analytics_client`
