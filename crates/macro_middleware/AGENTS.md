# macro_middleware

## What it is

Belongs to shared infrastructure: a small grab bag of Axum middleware shared
by several services, each piece gated behind its own Cargo feature.

## Start here

- `src/lib.rs`: `connection_drop_prevention_handler` — wraps
  POST/PUT/PATCH/DELETE handlers in a spawned task so a dropped client
  connection doesn't cancel an in-flight mutation; the task `capture`s the
  request's `agent_correlation` attribution so its events stay stamped.
- `src/cloud_storage/mod.rs` (feature `cloud_storage`): middleware that uses
  `macro_db_client` and `share_permission_db_utils`.
- `src/tracking/mod.rs` (feature `tracking`): request tracking via
  `ip_extractor`.
- `src/usage.rs` (feature `usage`): `track_api_usage` counts each call with a
  verified Macro token as the Umami event `api` (route template from
  `MatchedPath`, group, method, status class, error code, duration bucket,
  client) plus `aktiv`; throttling lives in `analytics_client`. Add it with
  `Router::layer` on the routes so `MatchedPath` is set. Desktop apps cannot
  be told from web by user agent, so they count as `web`. Calls without a
  verified token, 1xx/3xx responses and routes whose template holds a digit
  are not counted. Wired in `document_storage_service` and
  `authentication_service`; other services are follow-ups.
- `src/error_handler.rs` (feature `cloud_storage`): shared error-response
  mapping.

## Scope

- Owns: cross-cutting Axum middleware too small to justify their own crate.
- Not here: anything specific enough to one service — keep that in the
  service.

## Boundaries

- Depends on: `agent_correlation` (to keep attribution across the spawned task).
- Depends on (feature `usage`): `analytics_client`, `macro_auth`.
- Depends on (feature-gated): `macro_db_client`, `share_permission_db_utils`,
  `ip_extractor`.
- Used by: `document_storage_service`, `notification_service`,
  `document_cognition_service`, `authentication_service`,
  `image_proxy_service`, `search_processing_service`, `convert_service`,
  `email_service`.

## Checks

- `cargo test -p macro_middleware` (`SQLX_OFFLINE` unset).

## Gotchas

- `connection_drop_prevention_handler` only wraps mutating methods
  (POST/PUT/PATCH/DELETE); GET/HEAD/etc. pass through unwrapped by design.
- Thread routes can read an existing sharing row without a write lock.
  If no row exists, initialization rechecks under the per-thread lock.
- `CS-23`/`CS-28`: this is exactly the kind of catch-all crate that must
  shrink, not grow — a new piece of middleware specific to one domain
  belongs in that domain's crate, not here.

## Related

- Rules: `.agents/rules/rust/architecture.md`
